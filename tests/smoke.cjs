const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
const sample = name => path.join(dir,name)

// An MPF index can link an auxiliary HDR gain map or a second independent photo.
function pairedJpeg(primary, secondary, gainMap) {
  if (gainMap) {
    const xmp = Buffer.from('http://ns.adobe.com/xap/1.0/\0<rdf:Description ' +
      'xmlns:apdi="http://ns.apple.com/pixeldatainfo/1.0/" ' +
      'apdi:AuxiliaryImageType="urn:com:apple:photo:2020:aux:hdrgainmap"/>')
    secondary = Buffer.concat([secondary.subarray(0,2),Buffer.from([255,225,0,xmp.length+2]),xmp,secondary.subarray(2)])
  }
  const index = Buffer.from(
    'ffe200584d504600' + '4d4d002a000000080003' +
    'b00000070000000430313030' + 'b00100040000000100000002' +
    'b00200070000002000000032' + '00000000' +
    '20030000000000000000000000000000' + '00000000000000000000000000000000','hex')
  const length = primary.length + index.length
  index.writeUInt32BE(length,62)
  index.writeUInt32BE(secondary.length,78)
  index.writeUInt32BE(length-10,82) // Offset relative to the MPF TIFF header.
  return Buffer.concat([primary.subarray(0,2),index,primary.subarray(2),secondary])
}

async function test(browser) {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  const context = await browser.newContext({viewport:{width:360,height:800},hasTouch:true,colorScheme:'dark'})
  const page = await context.newPage()
  const errors = [], requests = []
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message) })
  page.on('console', m => { if (/error|warning/i.test(m.type()) && !m.text().startsWith('Canvas2D:')) console.log(m.text().slice(0,200)) })
  page.on('request', r => requests.push(r))
  page.on('dialog', d => d.accept())
  page.setDefaultTimeout(6000)
  const photos = await require('./fixtures.cjs')(page,dir)
  const hash = file => require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  const before = photos.map(hash)
  const mupdf = await import(require('node:url').pathToFileURL(require.resolve('mupdf')).href)
  const original = mupdf.Document.openDocument(fs.readFileSync(sample('review.pdf')),'application/pdf')
  const protectedFile = original.asPDF().saveToBuffer('encrypt=aes-256,owner-password=demo,user-password=demo')
  fs.writeFileSync(sample('encrypted.pdf'),protectedFile.asUint8Array())
  const visible = selector => page.locator(selector+':visible')
  const click = selector => visible(selector).click()
  const check = async (selector,text) => {
    await page.locator(selector+':visible').filter({hasText:text}).first().waitFor()
  }
  const pick = async (file,mode='image') => page.setInputFiles(mode==='image' ? '.editor input[type=file]' : '#pdf-file',file)
  const pixel = (x,y) => visible('canvas').evaluate((canvas,[x,y])=>
    [...canvas.getContext('2d').getImageData(x,y,1,1).data],[x,y])
  async function layout(name) {
    for (const [width,height,scale] of [[320,700,1],[360,800,1],[390,850,1],[640,320,1],[768,900,1],[1024,800,1],[1440,900,1],[320,700,2]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(scale=>document.documentElement.style.fontSize = scale*100+'%',scale)
      const overflow = await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth)
      assert.equal(overflow,0,name+' '+width+' × '+scale+' overflow '+overflow)
      const small = await page.evaluate(()=>[...document.querySelectorAll('a,button,summary,select,input:not([type=checkbox]),.check')]
        .filter(el=>el.getClientRects().length && (el.offsetHeight < 44 || el.offsetWidth < 44))
        .map(el=>el.textContent))
      assert.deepEqual(small,[],name+' '+width+' target sizes '+small)
      if (width===360 || width===1440) await page.screenshot({path:sample(name+'-'+width+'.png'),fullPage:true})
    }
    await page.evaluate(()=>document.documentElement.style.fontSize='')
    await page.setViewportSize({width:360,height:800})
  }
  await page.goto(base+'/')
  assert.deepEqual(await page.locator('.choice strong').allTextContents(),[
    'Private Video Call','Remote Camera','Screen Sharing','Shared Whiteboard','Shared Clipboard','File Transfer','World Podcasts','Sound Library','Wildlife Explorer','Free Audiobooks','Food Scanner','World Radio','Gold & Silver Prices','Currency Converter','Weather Forecast',
    'Image','PDF','Collage Maker','Favicon','QR Scanner','QR Generator','Word Counter','Color Picker',
    'GIF Maker','Signature Maker','Invoice & Estimate Maker','Meme Generator','Barcode Generator & Label Printer',
    'Audio Cutter & Splitter','Voice Recorder','Résumé Builder','Video Maker & Editor','Text Compare','OCR','Translator','Live Speech Translator','Transcription',
    'Subtitle Editor & Translator','Text-to-Speech Studio','Video Translator & Dubbing Studio','Vocal Remover & Audio Separator',
    'Noise Remover & Voice Enhancer',
    'Image Upscaler & Photo Enhancer',
    'Object Remover',
    'PDF Fill & Sign',
    'Smart Document Scanner',
    'PDF to Word',
    'CSV Editor & Table Converter',
    'Markdown Editor','Mermaid Diagram Editor','Chart Maker',
    'PDF Compressor',
    'Word to PDF'
  ])
  await layout('candidate')
  await page.click('.choice[href="/image-editor/"]')
  assert.equal(await page.getByRole('link',{name:'Back to home'}).innerText(),'←')
  await layout('picker')
  await pick(photos[0])
  await check('#metadata','1200 × 800')
  await check('#metadata',/ KB/)
  await layout('loaded')
  await page.uncheck('[name=lock]')
  await page.fill('[name=width]','350')
  await page.fill('[name=height]','350')
  await page.click('summary:text("File size limit")')
  await page.fill('[name=limit]','50')
  await check('#maximum','49,999')
  await check('#frame','Under 50 KB')
  await click('#fit')
  await check('#verified','350 × 350')
  await check('#verified',/ KB/)
  await layout('verified')
  const [download] = await Promise.all([page.waitForEvent('download'),click('#download')])
  await download.saveAs(sample('verified.jpg'))
  const jpeg = fs.readFileSync(sample('verified.jpg'))
  assert(jpeg.length < 50000 && jpeg.readUInt16BE(0)===0xffd8)
  console.log('Verified JPEG',jpeg.length)
  await page.fill('[name=limit]','0.001')
  assert(!await page.isVisible('#download'))
  await click('#fit')
  await check('[role=status]','Smallest')
  const primary = fs.readFileSync(photos[0])
  const phone = pairedJpeg(primary,jpeg,true)
  await pick({name:'phone.jpg',mimeType:'image/jpeg',buffer:phone})
  await check('#filename','phone.jpg')
  await check('#metadata','1200 × 800')
  await page.fill('[name=width]','600')
  await click('#fit')
  await check('#verified','600 × 400')
  await pick({name:'pair.jpg',mimeType:'image/jpeg',buffer:pairedJpeg(primary,jpeg,false)})
  await check('.editor [role=status][data-kind=error]','multiple images')
  await check('#filename','phone.jpg')
  await pick({name:'truncated.jpg',mimeType:'image/jpeg',buffer:phone.subarray(0,-20)})
  await check('.editor [role=status][data-kind=error]','unreadable photo index')
  await check('#filename','phone.jpg')
  await pick(sample('portrait.jpg'))
  await check('#metadata','800 × 1200')
  for (let i=0;i<4;i++) await click('#rotate')
  await check('#frame','800 × 1200')
  await pick(photos[1])
  await check('#metadata','Transparent')
  assert.equal((await pixel(0,0))[3],0)
  assert.deepEqual(await pixel(760,260),[255,255,255,255])
  await page.uncheck('[name=lock]')
  await page.fill('[name=width]','1100')
  await click('#fit')
  await check('#verified','1100 × 800')
  assert.equal((await pixel(0,0))[3],0)
  await click('#reset')
  await page.click('summary:text("Format and quality")')
  await page.selectOption('[name=format]','image/jpeg')
  assert(await page.isDisabled('#fit'))
  await page.check('[name=flatten]')
  await click('#fit')
  await check('#verified','1200 × 800')
  assert.deepEqual(await pixel(0,0),[255,255,255,255])
  await pick(sample('broken.pdf'))
  await check('[role=status]','Choose a still')
  await check('#metadata','Transparent')
  assert(!requests.some(r=>r.url().includes('/vendor/')))
  await pick(photos[3])
  await check('#metadata','5000 × 3200')
  await page.selectOption('[name=mode]','edge')
  await page.fill('[name=edge]','600')
  await check('#frame','600 × 384')
  await page.evaluate(()=>{
    document.querySelector('#fit').click()
    document.querySelector('#cancel').click()
  })
  await check('[role=status]','Canceled')
  await click('#fit')
  await check('#verified','600 × 384')
  await click('.back')
  await check('h1','Utilities')
  await click('.choice[href="/image-editor/"]')
  await check('#verified','600 × 384')
  await page.click('.back')
  await page.click('.choice[href="/pdf-editor/"]')
  await layout('pdf-empty')
  await pick(sample('review.pdf'),'application/pdf')
  await check('#page-count','Page 1 of 12')
  await check('#document-name',/ KB/)
  assert.deepEqual(await pixel(0,0),[255,255,255,255])
  await click('#next')
  await check('#page-count','Page 2 of 12')
  await click('#split')
  await check('#group','Group 2 of 2')
  await layout('review')
  await click('#send')
  await page.locator('#filename:visible').filter({hasText:'page-2.png'}).waitFor({timeout:15000}).catch(async error=>{
    console.error('Handoff',page.url(),await page.locator('[role=alert],[role=status]').allTextContents())
    throw error
  })
  const fresh = await page.context().newPage()
  for (const [route,heading] of [['image-editor','Choose a photo'],['pdf-editor','Review a document']]) {
    await fresh.goto(base+'/'+route+'/')
    await fresh.getByRole('heading',{name:heading}).waitFor({timeout:4000})
  }
  await fresh.close()
  await page.goBack()
  await check('#page-count','Page 2 of 12')
  await check('#group','Group 2 of 2')
  await page.goForward()
  await check('#filename','page-2.png')
  await page.goBack()
  await click('#undo')
  await check('#group','Group 1 of 1')
  for (let n=3;n<=12;n++) {
    await click('#next')
    await check('#page-count','Page '+n+' of 12')
    if (n===3) await click('#exclude')
    if (n===5) await click('#turn')
    if ([4,7,11].includes(n)) await click('#split')
  }
  await check('#group','Group 4 of 4 · 11 included · 1 excluded')
  assert.deepEqual(await page.locator('ol li').allTextContents(),
    ['Pages 1, 2','Pages 4, 5, 6','Pages 7, 8, 9, 10','Pages 11, 12'])
  await pick(sample('form.pdf'),'application/pdf')
  await check('[role=alert]','interactive')
  await pick(sample('signature-flag.pdf'),'application/pdf')
  await check('[role=alert]','digital signature')
  await pick(sample('encrypted.pdf'),'application/pdf')
  await check('[role=alert]','Password-protected')
  await pick(sample('broken.pdf'),'application/pdf')
  await check('[role=alert]',/Invalid PDF|Invalid document/i)
  assert(await visible('[role=alert]').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  await check('#page-count','Page 12 of 12')
  await click('.back')
  await click('.choice[href="/collage-maker/"]')
  await check('h1','Collage Maker')
  await page.setInputFiles('#image-upload',photos.slice(0,3))
  await check('#collage-info','3 layers')
  await click('#add-text-btn')
  await page.fill('#text-input','Album')
  await page.keyboard.press('Tab')
  await layout('collage')
  await click('#remove-layer')
  await check('#collage-info','3 layers')
  await click('#undo-btn')
  await check('#collage-info','4 layers')
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'write',{value:async()=>{throw new Error('Clipboard denied')}}))
  await click('#copy-btn')
  await check('#export-status','Unable to copy')
  await check('#collage-info','4 layers')
  await click('.back')
  await check('h1','Utilities')
  await click('.choice[href="/collage-maker/"]')
  assert.equal(await page.inputValue('#text-input'),'Album')
  const [collage] = await Promise.all([page.waitForEvent('download'),click('#save-collage')])
  await collage.saveAs(sample('downloaded-collage.png'))
  const png = fs.readFileSync(sample('downloaded-collage.png'))
  assert.equal(png.readUInt32BE(16),1200)
  assert.equal(png.readUInt32BE(20),1200)
  const hasSelection = await page.evaluate(async base64=>{
    const image = new Image()
    image.src = 'data:image/png;base64,' + base64
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1200
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image,0,0)
    const pixels = ctx.getImageData(0,0,1200,1200).data
    for (let i=0;i<pixels.length;i+=4) {
      if (pixels[i]===36 && pixels[i+1]===92 && pixels[i+2]===133) return true
    }
    return false
  },png.toString('base64'))
  assert(!hasSelection,'Selection handles leaked into collage')
  await click('.back')
  await click('.choice[href="/pdf-editor/"]')
  await check('#page-count','Page 12 of 12')
  await click('#close')
  await check('.empty','Review a document')
  await pick(sample('review.pdf'),'application/pdf')
  await check('#page-count','Page 1 of 12')
  await page.reload()
  await check('.empty','Review a document')
  await page.goto(base+'/image-editor/')
  await check('.empty','Choose a photo')
  for (const path of ['/collage-maker/','/collage-maker/index.html']) {
    await page.goto(base+path)
    await check('h1','Collage Maker')
    await click('.back')
    await check('h1','Utilities')
  }
  assert(!requests.some(r=>r.method()!=='GET' || !r.url().startsWith(base+'/')))
  assert.deepEqual(errors,[])
  console.log('Layouts, image fitting, PDF review, history and local requests passed.')
  await page.goto(base+'/tests/')
  await page.waitForFunction(()=>document.querySelector('[role=status]').textContent!=='Running…')
  assert.equal(await page.textContent('[role=status]'),'Passed')
  const [copy] = await Promise.all([page.waitForEvent('download'),click('[download]')])
  await copy.saveAs(sample('preservation.pdf'))
  const pdf = mupdf.Document.openDocument(fs.readFileSync(sample('preservation.pdf')),'application/pdf')
  assert.equal(pdf.countPages(),3)
  for (const [i,expected] of ['Scan 5','Electricity bill / 1','Electricity bill / 2'].entries()) {
    const p = pdf.loadPage(i)
    assert.equal(p.toStructuredText().asText().trim(),expected)
    assert.deepEqual(p.getBounds(),[0,0,400,600])
  }
  assert.equal(pdf.resolveLink(pdf.loadPage(1).getLinks()[0]),2)
  assert.equal(pdf.loadPage(2).getLinks()[0].getURI(),'https://example.org/')
  console.log('Browser checks and independent PDF inspection passed.')
  await page.route('**/vendor/**',route=>route.abort())
  await page.goto(base+'/pdf-editor/')
  await pick(sample('review.pdf'),'application/pdf')
  await check('[role=alert]','PDF.js could not load')
  await click('#reader-fallback summary')
  await page.fill('#offline-count','12')
  await page.fill('#offline-ranges','1-3,4-12')
  await click('#offline-check')
  await check('#offline-result','2 groups cover 12 pages')
  await page.click('.back')
  await page.click('.choice[href="/image-editor/"]')
  await pick(photos[0])
  await check('#metadata','1200 × 800')
  await click('#fit')
  await check('#verified','Unchanged')
  assert.deepEqual(photos.map(hash),before)
  assert.deepEqual(errors,[])
  console.log('Image works with all PDF assets blocked.')
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async b=>{
  console.log('Edge',b.version())
  try {await test(b)} finally {await b.close();server.close()}
})
