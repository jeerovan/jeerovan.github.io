// Extended Edge scenarios. All fixtures, screenshots and downloads stay in the scratch folder.
const {chromium}=require('playwright-core')
const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const server=require('./server.cjs')
const dir=path.resolve(process.argv[2])
const sample=file=>path.join(dir,file)

async function test(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:360,height:780},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('request',r=>{
    // The QR preview decodes its SVG through a same-origin blob URL.
    const url = new URL(r.url())
    if (url.origin!==base || r.method()!=='GET') errors.push(r.method()+' '+url.protocol+' '+url.origin)
  })
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(12000)
  const click=s=>page.click(s)
  const wait=(s,text)=>page.locator(s).filter({hasText:text}).first().waitFor()
  const photos=await require('./fixtures.cjs')(page,dir)
  const {pages,tools}=await import('../assets/js/shared/pages.mjs')
  for (const key of tools) {
    const route=pages[key].path
    await page.goto(base+route.slice(0,-1))
    await page.waitForURL(base+route)
    await wait('h1',pages[key].heading || pages[key].label)
    await click('.back')
    await wait('h1','Utilities')
  }
  for (const retired of [
    '/tictactoe/','/tictactoe/index.html','/collage-maker/legacy.html','/collage-maker/script.js',
    '/pdf-and-image-converter/','/image/','/pdf/','/favicon/','/qr-scanner/','/qr-generator/',
    '/ocr/','/translator/','/css-animations.html','/css-animation-generator/','/css-animation-generator/index.html'
  ]) {
    assert.equal(await page.evaluate(async path=>(await fetch(path)).status,retired),404)
  }
  console.log('Direct routes and retired files passed')
  const checked=n=>page.waitForFunction(n=>!document.querySelector('fieldset').disabled && document.querySelector('#page-count').offsetHeight && document.querySelector('#analysis-progress').textContent==='Checked '+n+' of '+n+' pages.',n)
  const finished=()=>page.waitForFunction(()=>!document.querySelector('fieldset').disabled)
  const view=async name=>{
    for (const [width,height,scale] of [[320,700,1],[320,700,2],[640,320,1],[1440,900,1],[360,780,1]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(n=>document.documentElement.style.fontSize=n*100+'%',scale)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow '+width+' × '+scale)
    }
    await page.screenshot({path:sample(name+'.png'),fullPage:true})
  }
  const open=async list=>{
    await page.setInputFiles('#pdf-file',list)
    await finished()
    await page.waitForSelector('#page-count')
  }
  const verify=async count=>{
    await click('#generate')
    await page.waitForFunction(()=>document.querySelector('#abort-output').hidden)
    const summary=await page.textContent('#documents [role=status]')
    if (!summary.startsWith(count+' of ')) {
      console.log(summary,await page.textContent('#outputs'),await page.textContent('#advice'),await page.textContent('[role=alert]'))
      throw new Error('Unexpected verification result')
    }
  }
  const dismiss=async()=>{
    for (let i=0;i<40;i++) {
      await finished()
      if (await page.isDisabled('#issue')) return
      if (await page.isVisible('#keep')) await click('#keep')
      else await click('#issue')
    }
    throw new Error('Review did not finish')
  }
  await page.goto(base+'/pdf-editor/')
  await open(sample('review.pdf'))
  await checked(12)
  await click('#pages-pane summary')
  await page.waitForSelector('#thumbnails canvas')
  await click('#thumbnails button:nth-child(3)')
  await click('#exclude')
  await click('#thumbnails button:nth-child(5)')
  await click('#turn-left')
  await wait('#page-state','90° → 0°')
  await click('#thumbnails button:nth-child(9)')
  await click('#compare')
  await page.waitForSelector('#pair canvas')
  assert.equal(await page.locator('#pair canvas').count(),2)
  await click('#keep')
  await click('summary:text-is("Groups")')
  await page.fill('#ranges','1-3, 4-6, 7-10, 11-12')
  await click('#apply-ranges')
  await finished()
  await dismiss()
  await click('#documents summary:text-is("Naming and limits")')
  await page.fill('#prefix','Bills')
  await page.fill('#doc-limit','2')
  await verify(4)
  assert.equal(await page.locator('#outputs button.primary').count(),4)
  await view('groups-verified')
  for (let i=0;i<4;i++) {
    const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#outputs button.primary').nth(i).click()])
    const file=sample('group-'+i+'.pdf')
    await d.saveAs(file)
    assert(fs.statSync(file).size<2000000)
    const count=await page.evaluate(async encoded=>{
      const {PDFDocument}=await import('/assets/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
      return (await PDFDocument.load(encoded)).getPageCount()
    },fs.readFileSync(file).toString('base64'))
    assert.equal(count,[2,3,4,2][i])
  }
  await page.fill('#doc-limit','0.00001')
  assert.equal(await page.locator('#outputs button').count(),0)
  await verify(0)
  await page.fill('#doc-limit','2')
  await page.fill('#ranges','1, 2-3, 4-6, 7-10, 11-12')
  await click('#apply-ranges')
  await finished()
  await verify(4)
  await wait('#outputs','links outside')
  await click('#scan-check')
  await wait('#documents [role=status]','Cannot prove')
  console.log('Verified 12-page groups, lost target, stale download, impossible limit and scan refusal')
  await open([sample('group-0.pdf'),sample('group-3.pdf')])
  await checked(4)
  await dismiss()
  await verify(2)
  await page.fill('#ranges','1-4')
  await click('#apply-ranges')
  await finished()
  await dismiss()
  await verify(1)
  console.log('Multiple PDF sources merged with link retained')
  await page.goto(base+'/image-editor/')
  await page.setInputFiles('.editor input[type=file]',photos[0])
  await wait('#metadata','1200')
  await page.selectOption('[name=aspect]','1:1')
  await click('summary:text-is("Position and zoom")')
  await page.locator('#image-view canvas').press('ArrowRight')
  assert.equal(await page.inputValue('[name=offsetX]'),'1')
  await click('#pixels')
  await click('#original')
  await click('#result')
  await click('#pixels')
  await click('summary:text-is("File size limit")')
  await page.fill('[name=limit]','5')
  await page.check('[name=smaller]')
  await click('#fit')
  await wait('#verified','Verified')
  await click('#image-pdf')
  await checked(1)
  await page.check('#order')
  await verify(1)
  await click('.back')
  await click('.choice[href="/collage-maker/"]')
  await page.setInputFiles('#image-upload',photos.slice(0,3))
  await wait('#collage-info','3 layers')
  await click('#crop-layer summary')
  await click('#zoom-in')
  await click('#swap')
  await click('#filters summary')
  await page.fill('[data-layer=sepia]','50')
  await page.keyboard.press('Tab')
  await click('summary:text-is("Canvas and spacing")')
  for (const k of ['gap','margin','border','radius']) {
    await page.fill('[data-grid='+k+'],[data-style='+k+']','12')
    await page.keyboard.press('Tab')
  }
  await page.selectOption('#collage-format','image/jpeg')
  await click('.editor:visible summary:text-is("File size limit")')
  await page.fill('#collage-limit','100')
  await click('#check-collage')
  await wait('#export-status','Verified')
  await view('layer-edits')
  await click('#collage-pdf')
  await wait('#document-name','collage-fit')
  await checked(1)
  await page.check('#order')
  await verify(1)
  console.log('Image framing, optional reduction, collage crop, spacing and both PDF handoffs passed')
  await page.goto(base+'/pdf-editor/')
  // Incompressible PNG low bits produce a large input while retaining readable highlights.
  const inputBytes=await page.evaluate(async()=>{
    const files=new DataTransfer()
    let seed=17,total=0
    for (let i=0;i<3;i++) {
      const c=document.createElement('canvas')
      c.width=2100;c.height=1500
      const ctx=c.getContext('2d')
      const pixels=ctx.createImageData(c.width,c.height)
      for (let j=0;j<pixels.data.length;j++) {
        seed=(Math.imul(1664525,seed)+1013904223)>>>0
        pixels.data[j]=j%4===3 ? 255 : 235+(seed>>>28)
      }
      ctx.putImageData(pixels,0,0)
      ctx.fillStyle=['#245C85','#205448','#963B31'][i]
      ctx.fillRect(i*500,0,500,1000)
      ctx.font='100px Arial'
      ctx.fillText('Receipt '+(i+1),200,1250)
      const blob=await new Promise(resolve=>c.toBlob(resolve))
      total+=blob.size
      files.items.add(new File([blob],'page'+i+'.png',{type:blob.type}))
    }
    const input=document.querySelector('#photo-files')
    input.files=files.files
    input.dispatchEvent(new Event('change'))
    return total
  })
  assert(inputBytes>10000000)
  await checked(3)
  await click('#later')
  await finished()
  await dismiss()
  await page.check('#order')
  await click('#documents summary:text-is("Naming and limits")')
  await page.fill('#doc-limit','2')
  await verify(1)
  const [file]=await Promise.all([page.waitForEvent('download'),click('#outputs button.primary')])
  await file.saveAs(sample('photo-set.pdf'))
  assert(fs.statSync(sample('photo-set.pdf')).size<2000000)
  await click('#outputs button:text-is("Review")')
  await page.waitForSelector('#proof-view canvas')
  await click('#proof-zoom')
  await page.waitForFunction(()=>document.querySelector('#proof-view canvas').width===2100)
  await click('#proof-next')
  await wait('#proof-label','2 / 3')
  await click('#proof-close')
  await open(sample('photo-set.pdf'))
  await checked(3)
  await click('#scan-check')
  await page.waitForSelector('#scan-label')
  await page.check('#scan')
  await dismiss()
  await verify(1)
  assert(await page.isDisabled('#outputs .primary'))
  await click('#outputs button:text-is("Review")')
  for (let n=1;n<=3;n++) {
    if (n>1) await click('#proof-next')
    await wait('#proof-label',n+' / 3')
  }
  await click('#outputs button:text-is("Approve quality")')
  assert(await page.isEnabled('#outputs .primary'))
  console.log('Photo PDF',inputBytes,fs.statSync(sample('photo-set.pdf')).size,'bytes. Scan approval passed.')
  await page.goto(base+'/image-editor/')
  await click('#batch summary')
  await page.setInputFiles('#batch-picker',[photos[0],photos[0],photos[1],sample('broken.pdf')])
  await wait('#batch-count','4 imported')
  await wait('#batch-list','Identical bytes')
  const item=page.locator('#batch-list section')
  await item.nth(1).locator('[data-action=exclude]').click()
  await wait('#batch-count','3 included')
  await click('#batch-undo')
  await wait('#batch-count','4 included')
  await item.first().locator('[data-action=rotate]').click()
  await item.first().locator('[data-action=after]').click()
  await page.selectOption('#batch-type','image/png')
  await page.fill('#batch-prefix','Receipt')
  await page.fill('#batch-edge','600')
  await click('#batch-fit')
  await wait('#batch-list','Failed.')
  await click('.batch-result button:text-is("Retry")')
  await wait('#batch-list','Failed.')
  assert.equal(await page.locator('.batch-result button:text("Download")').count(),3)
  await view('batch-review')
  await item.last().locator('[data-action=exclude]').click()
  await click('#batch-pdf')
  await checked(3)
  await dismiss()
  await page.check('#order')
  await verify(1)
  console.log('Batch duplicate, partial failure, undo and selected photos passed')
  await page.route('**/vendor/**',route=>route.abort())
  await page.goto(base+'/pdf-editor/')
  await page.setInputFiles('#photo-files',photos.slice(0,2))
  await checked(2)
  await dismiss()
  await page.check('#order')
  await page.evaluate(()=>{window.print=()=>{
    const pages=document.querySelector('#print-pages')
    window.printCount=pages.children.length
    // Retain the print DOM until Edge has produced its print-to-PDF bytes.
    pages.remove=()=>{}
  }})
  await click('#print-photos')
  await page.waitForFunction(()=>window.printCount===2)
  const printed=await page.pdf({format:'A4',printBackground:true})
  const printCheck=await browser.newPage()
  await printCheck.goto(base+'/')
  const printedPages=await printCheck.evaluate(async data=>{
    const {PDFDocument}=await import('/assets/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
    return (await PDFDocument.load(data)).getPageCount()
  },printed.toString('base64'))
  assert.equal(printedPages,2)
  await printCheck.close()
  await page.evaluate(()=>document.body.removeChild(document.querySelector('#print-pages')))
  await click('#generate')
  await wait('#documents [role=status]','Cannot load')
  console.log('Library-independent print layout and blocked writer passed')
  assert.deepEqual(errors,[])
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try {await test(browser)} finally {await browser.close();server.close()}
})
