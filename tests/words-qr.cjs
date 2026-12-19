// Use only synthetic or public fixtures for round-trip and layout checks.
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const {PDFDocument} = require('pdf-lib')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('request',r=>{
    if (new URL(r.url()).origin!==base || r.method()!=='GET') errors.push(r.method()+' '+r.url().slice(0,100))
  })
  page.on('pageerror',e=>errors.push(e.message))
  const click = selector=>page.click(selector)
  async function layout(label) {
    for (const width of [320,390,680,1200]) {
      await page.setViewportSize({width,height:844})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' '+width)
      if (width!==680) await page.screenshot({path:path.join(dir,label+'-'+width+'.png'),fullPage:true})
    }
    await page.setViewportSize({width:390,height:844})
  }
  async function save(selector,name) {
    const [file] = await Promise.all([page.waitForEvent('download'),click(selector)])
    await file.saveAs(path.join(dir,name))
    return fs.readFileSync(path.join(dir,name))
  }
  await page.goto(base+'/')
  await layout('home')
  await click('.choice[href="/word-counter/"]')
  const field = '.counter textarea'
  const set = text => page.fill(field,text)
  const value = () => page.inputValue(field)
  const stats = async expected=>{
    for (const [key,count] of Object.entries(expected)) {
      await page.waitForFunction(([key,count])=>document.querySelector('[data-count='+key+']').textContent===String(count),[key,count])
    }
  }
  const original = 'Hello world!\n\nOne two.'
  await set(original)
  await stats({words:4,characters:22,compact:18,lines:3,paragraphs:2,sentences:2,reading:'2 sec',speaking:'2 sec'})
  await page.fill('.count-limit [type=number]','20')
  assert.equal(await page.textContent('.count-limit output'),'2 over the limit')
  await page.check('.count-limit [type=checkbox]')
  assert.equal(await page.textContent('.count-limit output'),'2 remaining')
  await layout('words')
  await set('Café e\u0301 👩‍💻')
  await stats({words:2,characters:8,compact:6})
  await set('   alpha  beta  \nalpHa\nalpHa')
  await click('button:text-is("Remove duplicate lines")')
  assert.equal(await value(),'   alpha  beta  \nalpHa')
  await click('button:text-is("Clean up spaces")')
  assert.equal(await value(),'alpha beta\nalpHa')
  await click('button:text-is("Title case")')
  assert.equal(await value(),'Alpha Beta\nAlpha')
  await click('button:text-is("Uppercase")')
  await click('button:text-is("Sentence case")')
  assert.equal(await value(),'Alpha beta\nAlpha')
  await click('button:text-is("Lowercase")')
  await click('#text-undo')
  assert.equal(await value(),'Alpha beta\nAlpha')
  await click('#text-clear')
  await stats({characters:0})
  const pick = (name,buffer)=>page.setInputFiles('.counter [type=file]',{name,buffer,mimeType:name.endsWith('.pdf')?'application/pdf':'text/plain'})
  await pick('note.txt',Buffer.from(original))
  await stats({characters:22})
  assert.equal((await save('#text-save','note.txt')).toString(),original)
  const pdf = await PDFDocument.create()
  pdf.addPage().drawText('An imported PDF.')
  pdf.addPage()
  await pick('doc.pdf',Buffer.from(await pdf.save()))
  await stats({words:3})
  assert.equal(await value(),'An imported PDF.')
  assert.match(await page.innerText('.counter [role=status]'),/Skipped/)
  await pick('broken.pdf',Buffer.from('bad'))
  await page.waitForSelector('.counter [data-kind=error][role=status]')
  assert.equal(await value(),'An imported PDF.')
  console.log('Counts, Unicode, limits, cleanup, TXT and PDF import, failed replacement and TXT export passed.')

  await click('.back')
  await click('.choice[href="/qr-code-generator/"]')
  const text = 'https://example.org/photos?item=7&tag=one'
  const payload = '.generator textarea'
  const verified = async ()=>{
    await page.waitForSelector('.generator [role=status]:is([data-kind=success],[data-kind=error])')
    assert(await page.isVisible('#qr-files'),await page.innerText('.generator [role=status]'))
  }
  const roundTrip = async (shape,expected)=>{
    await verified()
    for (const ext of ['png','svg']) {
      const data = await save('#qr-files [download$=".'+ext+'"]',shape+'.'+ext)
      if (ext==='svg') assert(!data.toString().includes(expected))
      const actual = await page.evaluate(async ([src,ext])=>{
        const {scan} = await import('/assets/js/qr/reader.js')
        const image = new Image()
        image.src = 'data:image/'+(ext==='svg'?'svg+xml':'png')+';base64,'+src
        await image.decode()
        return scan(image,new AbortController().signal)
      },[data.toString('base64'),ext])
      assert.equal(actual,expected)
    }
  }
  await page.fill(payload,text)
  await roundTrip('circles',text)
  await click('[data-shape=triangle]')
  await roundTrip('triangles',text)
  await page.setInputFiles('[data-art=photo] input','tests/baseline/converted.jpg')
  await roundTrip('photo-triangle',text)
  await click('[data-shape=circle]')
  await roundTrip('photo-circle',text)
  assert(await page.evaluate(()=>{
    const c = document.querySelector('#qr-art canvas')
    const p = c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let tones = new Set()
    for (let i=0;i<p.length;i+=4) {
      if (p[i]!==p[i+1] || p[i+1]!==p[i+2]) return false
      tones.add(p[i])
    }
    return tones.size>32
  }))
  await layout('photo')
  await click('#qr-remove')
  await click('[data-shape=square]')
  const unicode = 'नमस्ते · Hello 👋'
  await page.fill(payload,unicode)
  await roundTrip('unicode',unicode)
  await page.fill(payload,'x'.repeat(1274))
  assert(await page.isHidden('#qr-files'))
  await page.waitForSelector('.generator [role=status][data-kind=error]')
  await page.fill(payload,'changed once')
  await page.fill(payload,'final edit')
  await roundTrip('latest','final edit')
  await click('#qr-reset')
  assert(await page.isHidden('#qr-files'))
  await click('.back')
  await click('.choice[href="/qr-code-scanner/"]')
  for (const [name,expected] of [['photo-circle.svg',text],['unicode.png',unicode]]) {
    await page.setInputFiles('#qr-gallery',path.join(dir,name))
    await page.waitForFunction(value=>document.querySelector('.qr textarea').value===value,expected)
  }
  await click('.back')
  await click('.choice[href="/word-counter/"]')
  assert.equal(await value(),'An imported PDF.')
  assert.deepEqual(errors,[])
  console.log('PNG and SVG round trips, shapes, grayscale photo, Unicode, size limit, stale downloads and local requests passed.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
