// Edge integration test. Optional local fixtures serve the real pinned bytes
// instead of requesting models from the network. See tests/README.md.
const assert=require('node:assert/strict')
const server=require('./server.cjs')
const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright-core')
const dir=process.argv[2]
const files=new Map(),urls={}
const fixtures=http.createServer((req,res)=>{
  const file=files.get(req.url.slice(1))
  if(!file || !fs.existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200,{'Access-Control-Allow-Origin':'*','Content-Length':fs.statSync(file).size})
  fs.createReadStream(file).pipe(res)
})
async function catalog() {
  const {languages,modelIds,required,international,micPack,basicPack,mithi}=await import('../assets/js/translator/languages.mjs')
  const {greeting}=await import('../assets/js/translator/previews.mjs')
  const {sources,piper}=await import('../assets/js/translator/catalog-data.mjs')
  const {packs}=await import('../assets/js/translator/files.mjs')
  const {neural}=await import('../assets/js/translator/hindi-files.mjs')
  const known=new Set(['en','neural','voice','ort',...Object.keys(sources),...Object.keys(packs)])
  assert.equal(new Set(languages).size,61)
  assert.equal(mithi.length,11)
  const check=id=>required(id).forEach(key=>assert(known.has(key),key))
  for(const a of languages) {
    assert(greeting[a],a)
    for(const b of languages) if(a!==b) {
      const ids=modelIds(a,b)
      assert.equal(ids.length,a==='en'||b==='en'?1:2)
      ids.forEach(check)
    }
    for(const id of [micPack(a),basicPack(a),...international(a)]) if(id) check(id)
  }
  for(const [pack,rows] of Object.entries({...sources,neural})) {
    for(const [id,n,hash,url,gzip] of rows) {
      assert(n>0 && /^[a-f0-9]{64}$/.test(hash),id)
      if(!url || !dir) continue
      let file=gzip?id+'.gz':id,root=dir
      if(pack==='neural') root=path.resolve(dir,'../neural-hi')
      if(['fromEnglish','toEnglish','indic'].includes(pack)) root=path.join(dir,'mini')
      if(pack.startsWith('stt-')) file=id.startsWith('tokens-')?'asr-'+id.slice(7)+'-vocab.txt':id.slice(4)+'.int8.onnx'
      if(piper[pack]) {
        root=path.join(dir,'piper')
        file=path.basename(url).replace('.onnx.json','.json')
      }
      assert(!urls[url],'Untracked shared file '+url)
      files.set(id,path.join(root,file))
      urls[url]=id
    }
  }
  if(dir) files.set('clip',path.join(dir,'or.wav'))
  console.log('Language catalog, previews and all directed routes passed')
}
const listen=s=>new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+s.address().port+'/')))
async function test(browser) {
  const origin=await listen(server),local=await listen(fixtures)
  const p=await browser.newPage({viewport:{width:320,height:720}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(30000)
  await p.context().route(/^https:/,r=>r.abort())
  await p.addInitScript(({urls,local})=>{
    window.downloads=[]
    window.audio=[]
    Object.defineProperty(window,'Translator',{value:undefined})
    speechSynthesis.getVoices=()=>[]
    const real=window.fetch
    window.fetch=(url,opts)=>{
      if(urls[url]) {
        window.downloads.push(urls[url])
        return real(local+urls[url],opts)
      }
      return real(url,opts)
    }
    const play=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer.getChannelData(0).some(x=>Math.abs(x)>.02)) window.audio.push([this.buffer.duration,this.buffer.sampleRate])
      return play.apply(this,args)
    }
  },{urls,local})
  await p.goto(origin+'voice-and-text-translator/')
  const select=(label,lang)=>p.getByLabel(label+' panel language').selectOption(lang)
  const field=label=>p.getByLabel(label+' text',{exact:true})
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const approve=()=>click('Download')
  const downloads=()=>p.evaluate(()=>window.downloads)
  const message=p.locator('.tr-feedback [role=status]')
  const translate=async(from,to,input,pattern,consent=true)=>{
    await field(from).fill(input)
    await click('Translate '+from)
    if(consent) await approve()
    await p.waitForFunction(()=>document.querySelector('[data-action=cancel]').hidden)
    const result=await field(to).inputValue()
    assert.match(result,pattern,await message.innerText()+' '+result)
    console.log(from+' → '+to,result.slice(0,55))
  }
  await select('Hindi','es')
  await select('English','fr')
  assert.equal(await p.locator('.tr-panel select').first().locator('option').count(),61)
  await field('Spanish').fill('¿Dónde está la estación de tren?')
  await click('Translate Spanish')
  const prompt=await p.locator('.tr-download[open] ul').innerText()
  assert.match(prompt,/Spanish → English/)
  assert.match(prompt,/English → French/)
  assert.doesNotMatch(prompt,/microphone|voices|French → English/i)
  await p.locator('.tr-download [data-action=decline]').click()
  assert.deepEqual(await downloads(),[])
  await select('French','zh-Hant')
  assert.match(await field('Spanish').inputValue(),/estación/)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  await select('Chinese (Traditional)','fr')
  await p.reload()
  await field('Spanish').waitFor()
  assert.equal(await field('Spanish').inputValue(),'')
  if(dir) {
    await translate('Spanish','French','¿Dónde está la estación de tren?',/gare|station/i)
    assert.equal((await downloads()).length,6)
    await select('French','en')
    await translate('English','Spanish','Where is the nearest train station?',/estación/i)
    await click('Play Spanish')
    await approve()
    await p.waitForFunction(()=>window.audio.length || document.querySelector('.tr-feedback [data-kind=error]'))
    const sample=await p.evaluate(()=>window.audio[0])
    assert(sample && sample[0]>1 && sample[1]===22050,await message.innerText())
    await select('Spanish','bn')
    await translate('English','Bengali','Where is the nearest train station?',/[\u0980-\u09ff]/)
    await select('Bengali','zh-Hans')
    await translate('English','Chinese (Simplified)','How are you?',/[\u4e00-\u9fff]/)
    await select('Chinese (Simplified)','pa')
    await translate('English','Punjabi','How are you?',/ਕਿਵੇਂ/)
    await translate('Punjabi','English','ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?',/how are you/i)
    await select('Punjabi','or')
    const count=(await downloads()).length
    await translate('English','Odia','How are you?',/କେମିତି/,false)
    await translate('Odia','English','ତୁମେ କେମିତି ଅଛ?',/how are you/i,false)
    assert.equal((await downloads()).length,count)
    const speech=await p.evaluate(async local=>{
      const {download}=await import('/assets/js/translator/packs.js')
      const {engines}=await import('/assets/js/translator/engines.js')
      const {signal}=new AbortController()
      const engine=engines()
      const clip=await (await fetch(local+'clip')).arrayBuffer()
      const samples=(await new OfflineAudioContext(1,1,16000).decodeAudioData(clip)).getChannelData(0).slice(0,75000)
      try {
        await download(['stt-or'],signal,()=>{})
        await engine.prepare('stt-or',signal)
        return await engine.recognize('or',samples,signal)
      } finally {engine.close()}
    },local)
    assert.match(speech,/ଘଟଣା/)
    console.log('Odia speech, Piper playback, split vocabularies and shared translation files passed')
    await click('Settings')
    await p.evaluate(()=>{window.audio=[]})
    await click('Preview Odia')
    await approve()
    await p.waitForFunction(()=>window.audio.length || document.querySelector('.tr-voice-note[data-kind=error]'))
    assert.equal(await p.evaluate(()=>window.audio[0]?.[1]),24000,await p.locator('.tr-voice-note').innerText())
    await click('Done')
    const samples=await p.evaluate(async()=>{
      const {mithi,required}=await import('/assets/js/translator/languages.mjs')
      const {loadAssets}=await import('/assets/js/translator/packs.js')
      const {greeting}=await import('/assets/js/translator/previews.mjs')
      const {exchange}=await import('/assets/js/translator/engines.js')
      const worker=new Worker('/assets/js/translator/voices.js',{type:'module'})
      const {signal}=new AbortController()
      const assets=await loadAssets(required('neural'),signal)
      const output=[]
      try {
        await exchange(worker,signal,()=>worker.postMessage({assets,pack:'neural'},Object.values(assets)),d=>d.ready)
        for(const lang of mithi) {
          const data={lang,voice:'charvi',speed:1,text:greeting[lang]}
          await exchange(worker,signal,()=>worker.postMessage(data),d=>{
            if(d.audio?.length>12000 && d.rate===24000 && d.audio.some(x=>Math.abs(x)>.02)) output.push(lang)
            return d.done
          })
        }
      } finally {worker.terminate()}
      return [...new Set(output)]
    })
    assert.equal(samples.length,11,samples.join(' '))
    console.log('All 11 Mithi languages produced speech')
  }
  assert.deepEqual(errors,[])
  console.log('Pair selection, cancel, narrow layout and preferences passed')
}
;(async()=>{
  await catalog()
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  try {await test(browser)}
  finally {await browser.close();fixtures.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
