// Optional Edge model audit. The supplied directory contains downloaded
// .traineddata files, outside the site. No public requests leave the test.
const {chromium}=require('playwright-core')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const server=require('./server.cjs')

async function audit(browser) {
  const dir=path.resolve(process.argv[2])
  const {languages}=await import('../assets/js/ocr/languages.mjs')
  const {revision}=await import('../assets/js/ocr/packs.mjs')
  const prefix=`https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/${revision}/`
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage()
  page.setDefaultTimeout(15000)
  const fetched=new Set()
  const unexpected=[]
  let corrupt=false
  await page.context().route('**/*',route=>{
    const url=route.request().url()
    if(url.startsWith(base+'/')) return route.continue()
    const lang=languages.find(l=>l.remote && url===prefix+l.code+'.traineddata')
    if(!lang || route.request().method()!=='GET' || route.request().headers().referer) {
      unexpected.push(url)
      return route.abort()
    }
    const file=path.join(dir,lang.code+'.traineddata')
    if(!fs.existsSync(file)) return route.abort()
    fetched.add(lang.code)
    const headers={'access-control-allow-origin':'*'}
    if(corrupt) return route.fulfill({body:Buffer.alloc(lang.size),headers})
    return route.fulfill({path:file,headers})
  })
  await page.goto(base+'/word-counter/')
  await page.click('#text-ocr')
  const picker=page.locator('.ocr-chooser')
  await picker.locator('.check input').check()
  await picker.locator('[type=search]').fill('Français')
  await picker.locator('[value=fra]').check()
  await picker.locator('[data-apply]').click()
  assert.equal(fetched.size,0)
  const photo=await page.evaluate(()=>{
    const canvas=Object.assign(document.createElement('canvas'),{width:1380,height:250})
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,1380,250)
    ctx.fillStyle='black'
    ctx.font='45px Arial'
    ctx.fillText('Bonjour à tous. Les élèves étudient le français.',40,90)
    ctx.fillText('Every morning the library opens at nine.',40,170)
    return canvas.toDataURL().split(',')[1]
  })
  const open=async()=>{
    await page.setInputFiles('.counter [type=file]',{name:'sample.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
    await page.locator('#text-stop').waitFor({state:'hidden'})
  }
  const text=()=>page.inputValue('.counter textarea')
  await open()
  const mixed=await text()
  assert.match(mixed,/élèves étudient le français/)
  assert.match(mixed,/the library opens at nine/)
  assert.deepEqual([...fetched],['fra'])
  corrupt=true
  await open()
  assert.match(await page.textContent('.counter [role=status]'),/verified French/)
  assert.equal(await text(),mixed)
  corrupt=false
  console.log('Mixed English/French import, on-demand download and rejection of invalid model bytes passed.')
  await page.goto(base+'/ocr-text-extractor/')
  const roundTrips=await page.evaluate(async()=>{
    const {recognizer,layout}=await import('/assets/js/ocr/engine.js')
    const {searchable}=await import('/assets/js/ocr/searchable.js')
    const {pdfText}=await import('/assets/js/pdf/reader.js')
    const results=[]
    for(const [code,value] of [['ara','مرحبا بكم في المكتبة العامة'],['chi_sim','欢迎来到图书馆'],['jpn','日本語の図書館']]) {
      const canvas=Object.assign(document.createElement('canvas'),{width:1170,height:230})
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,1170,230)
      ctx.fillStyle='black'
      ctx.font='68px Arial'
      ctx.fillText(value,60,120)
      const signal=new AbortController().signal
      const worker=recognizer(code,signal)
      try {
        await worker.start()
        const data=await worker.read(canvas)
        const result=layout(data)
        const blob=await new Promise(resolve=>canvas.toBlob(resolve))
        const pdf=await searchable([{blob,turns:0,result}],signal,()=>{})
        results.push([code,value,result.text,(await pdfText(pdf,signal)).text])
      } finally {worker.close()}
    }
    return results
  })
  for(const [code,expected,text,exported] of roundTrips) {
    assert.equal(text,expected,code)
    assert.equal(exported,text,code)
  }
  console.log('Arabic, Chinese and Japanese text and searchable PDF round trips passed.')
  const failed=await page.evaluate(async()=>{
    const {recognizer,layout}=await import('/assets/js/ocr/engine.js')
    const {languages}=await import('/assets/js/ocr/languages.mjs')
    const failed=[]
    const canvas=Object.assign(document.createElement('canvas'),{width:640,height:140})
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,640,140)
    ctx.fillStyle='black'
    ctx.font='40px Arial'
    ctx.fillText('12345',30,80)
    for(const {code} of languages) {
      const worker=recognizer(code,new AbortController().signal)
      try {
        await worker.start()
        const result=layout(await worker.read(canvas))
        if(typeof result.text!=='string') throw Error('Missing result')
      } catch(error) {failed.push(code+' '+error.message)}
      finally {worker.close()}
    }
    return failed
  })
  assert.deepEqual(failed,[])
  assert.deepEqual(unexpected,[])
  assert.equal(fetched.size,languages.filter(l=>l.remote).length)
  console.log(languages.length+' model initialization and recognition checks passed, including '+fetched.size+' integrity-checked external models.')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  try {await audit(browser)} finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
