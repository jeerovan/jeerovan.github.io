// Opt-in integration test. Use a local short clip with clear English speech.
const assert=require('node:assert/strict')
const path=require('node:path')
const {chromium}=require('playwright-core')
const server=require('./server.cjs')

async function test(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const site='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage()
  const errors=[],external=[]
  page.on('pageerror',e=>errors.push(e.message))
  let downloading=false
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin===site) return route.continue()
    if(!downloading || req.method()!=='GET' || req.postData() ||
      !/^(cdn\.jsdelivr\.net|huggingface\.co|[\w.-]+\.hf\.co)$/.test(url.hostname)) {
      errors.push('Unexpected request '+req.method()+' '+url.hostname)
      return route.abort()
    }
    external.push(url.hostname)
    return route.continue()
  })
  const vm=id=>page.locator('#vm-'+id)
  const ready=()=>page.waitForFunction(()=>document.querySelector('#vm-cancel').hidden,null,{timeout:200000})
  const info=()=>page.locator('.vm-feedback span').textContent()
  await page.goto(site+'/video-maker/')
  await page.waitForSelector('#vm-quick:enabled')
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),vm('quick').click()])
  await picker.setFiles(path.resolve(process.argv[2]))
  await ready()
  await page.click('[data-panel=captions]')
  await vm('new-caption').click()
  await vm('cue-text').fill('Previous draft')
  await page.click('#vm-speech summary')
  await vm('language').selectOption('en')
  assert.match(await vm('model-status').textContent(),/66\.1/)
  assert.equal(external.length,0)
  downloading=true
  await vm('transcribe').click()
  await ready()
  downloading=false
  assert.match(await info(),/Generated/,await info())
  assert(external.length>=9)
  const text=await vm('cue-text').inputValue()
  assert(text && text!=='Previous draft')
  if(process.argv[3]!=='--download') assert(text.toLowerCase().includes(process.argv[3].toLowerCase()),'Unexpected transcription')
  await vm('clear-model').waitFor()
  assert.equal(await vm('transcribe').textContent(),'Generate captions')
  await vm('undo').click()
  assert.equal(await vm('cue-text').inputValue(),'Previous draft')
  await vm('transcribe').click()
  await vm('cancel').click()
  await ready()
  assert.equal(await vm('cue-text').inputValue(),'Previous draft')
  await vm('transcribe').click()
  await ready()
  assert.match(await info(),/Generated/,await info())
  assert.equal(await vm('cue-text').inputValue(),text)
  await vm('clear-model').click()
  await ready()
  assert(await vm('clear-model').isHidden())
  assert.equal(await vm('cue-text').inputValue(),text)
  assert.deepEqual(errors,[])
  console.log('Edge speech recognition, explicit download, correction, undo, cancellation, cached inference and removal passed')
}
;(async()=>{
  if(!process.argv[2] || !process.argv.includes('--download')) throw Error('Pass a short speaking video, an expected word and --download to fetch the 66.1 MB runtime and model.')
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  try {await test(browser)} finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
