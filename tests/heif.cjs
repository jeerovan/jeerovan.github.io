// Explicit local sample only. Do not write photos, thumbnails or their metadata to disk.
const {chromium} = require('playwright-core')
const {readFileSync} = require('node:fs')
const {createHash} = require('node:crypto')
const assert = require('node:assert/strict')
const server = require('./server.cjs')
const file = process.argv[2]
const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex')

async function run(browser) {
  const before = hash()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const requests = [],errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>requests.push(r))
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(45000)
  // Exercise both the native element route and the real worker without WebCodecs.
  await page.addInitScript(()=>Object.defineProperty(window,'ImageDecoder',{value:undefined}))
  await page.goto(base+'/image-editor/')
  assert(!requests.some(r=>r.url().includes('libheif-js')))
  const pick = input=>page.setInputFiles(input,file)
  const input='.editor input[type=file]'
  await pick(input)
  await page.waitForSelector('#metadata:visible')
  const dimensions=await page.evaluate(()=>[...document.querySelectorAll('input[name=width],input[name=height]')].map(el=>el.valueAsNumber))
  if (process.argv[3]) assert.equal(dimensions.join('x'),process.argv[3])
  await page.selectOption('[name=mode]','edge')
  await page.fill('[name=edge]','600')
  await page.click('#fit')
  await page.waitForSelector('#download:visible')
  assert.equal(await page.inputValue('[name=format]'),'image/jpeg')
  assert.match(await page.textContent('#verified'),/600/)
  console.log('Still image and verified JPEG passed.')
  const data=readFileSync(file)
  const sequence=Buffer.concat([data,Buffer.from([0,0,0,8,109,111,111,118])])
  for (const buffer of [data.subarray(0,100),sequence]) {
    await page.setInputFiles(input,{name:'invalid.heic',mimeType:'image/heic',buffer})
    await page.waitForSelector('.editor [role=status][data-kind=error]')
    assert(await page.isVisible('#metadata'))
  }
  await page.click('#batch summary')
  await pick('#batch-picker')
  await page.waitForSelector('.comparison canvas')
  await page.goto(base+'/collage-maker/')
  await pick('#image-upload')
  await page.waitForSelector('#selection:visible')
  await page.goto(base+'/pdf-editor/')
  await pick('#photo-files')
  await page.waitForSelector('#page-view canvas')
  await page.waitForFunction(()=>document.querySelector('#analysis-progress').textContent.includes('1 of 1'))
  console.log('Malformed and sequence rejection, batch, collage and PDF intake passed.')

  // Simulate native image-element support independent of createImageBitmap.
  await page.goto(base+'/image-editor/')
  await page.evaluate(()=>{
    const native=HTMLImageElement.prototype.decode
    const sample=document.createElement('canvas')
    sample.width=64
    sample.height=48
    sample.getContext('2d').fillRect(0,0,64,48)
    HTMLImageElement.prototype.decode=async function(){
      const blob=await (await fetch(this.src)).blob()
      if (!['image/heic','image/heif'].includes(blob.type)) throw new Error('Unexpected MIME type')
      this.src=sample.toDataURL()
      return native.call(this)
    }
    window.createImageBitmap=undefined
  })
  const initial=requests.length
  await pick(input)
  await page.waitForSelector('#metadata:visible')
  assert.match(await page.textContent('#metadata'),/64 × 48/)
  assert(!requests.slice(initial).some(r=>r.url().includes('heif-worker.js')))
  assert(!requests.some(r=>r.method()!=='GET' || (new URL(r.url()).origin!==base && !r.url().startsWith('data:'))))
  assert.deepEqual(errors,[])
  assert.equal(hash(),before)
  console.log('Simulated native path, local requests and original hash passed.')
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try {await run(browser)} finally {await browser.close();server.close()}
})
