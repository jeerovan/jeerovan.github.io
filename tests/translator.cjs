// Real translation models, isolated Edge profile and loopback-only page.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const server=require('./server.cjs')
const fs=require('node:fs')
const path=require('node:path')
const [fixtures,englishClip,hindiClip,neuralDir]=process.argv.slice(2)

async function microphone(page) {
  // Feed real Web Audio streams to the page without opening a physical microphone.
  const clips=[englishClip,hindiClip,hindiClip,hindiClip].map(file=>fs.readFileSync(file,'base64'))
  await page.addInitScript(clips=>{
    window.micTracks=[]
    window.spoken=[]
    navigator.mediaDevices.getUserMedia=async()=>{
      if(!clips.length) throw new DOMException('Denied','NotAllowedError')
      const ctx=new AudioContext()
      const source=ctx.createBufferSource()
      const output=ctx.createMediaStreamDestination()
      source.buffer=await ctx.decodeAudioData(Uint8Array.from(atob(clips.shift()),c=>c.charCodeAt(0)).buffer)
      source.connect(output)
      window.micTracks.push(output.stream.getAudioTracks()[0])
      source.start(ctx.currentTime+.25)
      return output.stream
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.context instanceof AudioContext && (!args.length || [22050,24000].includes(this.buffer?.sampleRate) && args[0]<=this.context.currentTime) &&
         this.buffer?.getChannelData(0).some(v=>Math.abs(v)>.02))
        window.spoken.push({duration:this.buffer.duration,rate:this.buffer.sampleRate})
      return start.apply(this,args)
    }
    // Always exercise both local model fallbacks, including on hosts with installed voices.
    Object.defineProperty(window,'Translator',{value:undefined})
    Object.defineProperty(window,'SpeechRecognition',{value:undefined})
    Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined})
    speechSynthesis.getVoices=()=>[]
  },clips)
  const {neural}=await import('../assets/js/translator/hindi-files.mjs')
  const models=new Set(neural.map(f=>f[3]).filter(Boolean))
  await page.context().route(/^https:\/\//,route=>{
    const url=new URL(route.request().url()),file=path.basename(url.pathname)
    const local=neuralDir && models.has(url.href)?path.join(neuralDir,file):
      file.startsWith('espeak-ng.')?path.join(fixtures,file):
      path.join(fixtures,'captions',file.endsWith('.onnx')?'onnx':'',file)
    return fs.existsSync(local)?route.fulfill({path:local,headers:{'Access-Control-Allow-Origin':'*'}}):route.abort()
  })
}

async function deviceRecognition(browser,origin) {
  const page=await browser.newPage()
  try {
    await page.addInitScript(()=>{
      class LocalMic {
        static async available({processLocally}) {return processLocally?'available':'unavailable'}
        start() {
          if(!this.processLocally) throw Error('Local mode required')
          this.onstart()
          this.onresult({results:[[{transcript:'hello'}]]})
        }
        abort() {}
      }
      LocalMic.prototype.processLocally=false
      Object.defineProperty(window,'SpeechRecognition',{value:LocalMic})
      Object.defineProperty(window,'Translator',{value:{
        availability:async()=>'available',
        create:async()=>({
          translate:()=>new Promise(resolve=>{window.finishTranslation=resolve}),
          destroy() {}
        })
      }})
    })
    await page.goto(origin+'/voice-and-text-translator/')
    const button=name=>page.getByRole('button',{name,exact:true})
    await button('Settings').click()
    await page.getByLabel('Speak translations automatically').uncheck()
    await button('Done').click()
    await button('Speak English').click()
    await page.waitForFunction(()=>!!window.finishTranslation,null,{timeout:5000})
    assert.equal(await button('Stop recording English').count(),0,'Recording indicator stayed active during translation')
    await page.evaluate(()=>window.finishTranslation('नमस्ते'))
    await page.getByText('Translated to Hindi.').waitFor()
    assert.equal(await page.getByLabel('Hindi text').inputValue(),'नमस्ते')
    console.log('Installed recognition releases the microphone control before translation')
  } finally {await page.close()}
}

async function slowDownload(browser,origin) {
  const page=await browser.newPage()
  try {
    await page.clock.install()
    await page.goto(origin+'/voice-and-text-translator/')
    await page.evaluate(async()=>{
      const {download}=await import('/assets/js/translator/packs.js')
      const fetchFile=window.fetch
      const data=new Uint8Array(await (await fetchFile('/assets/vendor/translator/bergamot.bin')).arrayBuffer())
      // Use the page clock for browser timeouts and deliver a real file in two parts.
      AbortSignal.timeout=ms=>{
        const owner=new AbortController()
        setTimeout(()=>owner.abort(new DOMException('Timeout','TimeoutError')),ms)
        return owner.signal
      }
      window.fetch=(url,options)=>url.endsWith('bergamot.bin')?new Response(new ReadableStream({
        start(stream) {
          options.signal.addEventListener('abort',()=>stream.error(options.signal.reason))
          window.deliver=()=>stream.enqueue(data.slice(0,100))
          window.finish=()=>{stream.enqueue(data.slice(100));stream.close()}
        }
      })):fetchFile(url,options)
      window.startTransfer=()=>{
        window.deliver=null
        window.transfer=download(['core'],new AbortController().signal,()=>{window.received=true})
          .then(()=>'complete',error=>error.message)
      }
      window.startTransfer()
    })
    await page.waitForFunction(()=>!!window.deliver)
    await page.clock.fastForward(151000)
    assert.match(await page.evaluate(()=>window.transfer),/stalled/i)
    await page.evaluate(()=>window.startTransfer())
    await page.waitForFunction(()=>!!window.deliver)
    await page.clock.fastForward(90000)
    await page.evaluate(()=>window.deliver())
    await page.waitForFunction(()=>window.received)
    await page.clock.fastForward(90000)
    await page.evaluate(()=>window.finish())
    assert.equal(await page.evaluate(()=>window.transfer),'complete')
    console.log('Stalled transfers time out and active transfers continue beyond 150 seconds')
  } finally {await page.close()}
}

async function test(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  await deviceRecognition(browser,origin)
  await slowDownload(browser,origin)
  const page=await browser.newPage({viewport:{width:360,height:760},hasTouch:true})
  if(fixtures) await microphone(page)
  else await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined}))
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>requests.push(r.url()))
  page.setDefaultTimeout(12000)
  await page.goto(origin+'/')
  const link=page.locator('.choice[href="/voice-and-text-translator/"]')
  assert.equal(await link.count(),1)
  await link.click()
  await page.getByRole('heading',{name:'Translator',exact:true}).waitFor()
  const field=name=>page.getByRole('textbox',{name:name+' text'})
  const button=name=>page.getByRole('button',{name,exact:true})
  await field('English').fill('Where is the nearest train station?')
  assert(!requests.some(url=>url.includes('/vendor/translator/')))
  await button('Translate English').click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('button',{name:'Download'}).click()
  await page.waitForFunction(()=>[...document.querySelectorAll('textarea')].some(el=>el.value.includes('स्टेशन')))
  assert.match(await field('Hindi').inputValue(),/स्टेशन/)
  console.log('Translator navigation, explicit download and English to Hindi passed')
  const approve=()=>dialog.getByRole('button',{name:'Download'}).click()
  const waitFor=async (language,word)=>{
    await page.waitForFunction(([label,text])=>document.querySelector('textarea[aria-label="'+label+' text"]').value.includes(text) ||
      document.querySelector('.tr-feedback [data-kind=error]'),
      [language,word],{timeout:45000})
    assert((await field(language).inputValue()).includes(word),await page.locator('.tr-feedback').innerText())
  }
  await field('Hindi').fill('मुझे पानी चाहिए।')
  await button('Translate Hindi').click()
  await dialog.getByRole('button',{name:'Cancel'}).click()
  assert.equal(await field('Hindi').inputValue(),'मुझे पानी चाहिए।')
  await button('Translate Hindi').click()
  await approve()
  await waitFor('English','water')
  await button('Face to face').click()
  assert.equal(await button('Face to face').getAttribute('aria-pressed'),'true')
  const top=async()=>page.getByRole('textbox').first().getAttribute('aria-label')
  assert.equal(await top(),'Hindi text')
  await page.getByLabel('Hindi panel language').selectOption('en')
  assert.equal(await top(),'English text')
  assert.match(await field('English').inputValue(),/water/)
  await button('Face to face').click()
  await button('Clear conversation').click()
  assert.equal(await field('Hindi').inputValue(),'')
  await page.reload()
  const before=requests.filter(u=>u.includes('/vendor/translator/')).length
  await field('English').fill('Where is the nearest train station?')
  await button('Translate English').click()
  await waitFor('Hindi','स्टेशन')
  assert.equal(requests.filter(u=>u.includes('/vendor/translator/')).length,before)
  assert(!requests.some(url=>url.startsWith('https:')))
  for(const [width,height,scale] of [[320,640,1],[320,700,2],[390,844,1],[812,375,1],[1280,800,1]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(scale=>document.documentElement.style.fontSize=100*scale+'%',scale)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'overflow '+width+' at '+scale)
  }
  await page.setViewportSize({width:375,height:720})
  console.log('Both directions, cancellation, swap, replay cache and layouts passed')
  if(fixtures) {
    await button('Settings').click()
    const voice=page.getByLabel('Hindi voice',{exact:true})
    assert.equal(await voice.inputValue(),'charvi')
    await button('Preview Hindi').click()
    await page.locator('.tr-download[open]').waitFor()
    assert.match(await page.locator('.tr-download').innerText(),/Mithi neural voices · [0-9.]+ MB/)
    await page.locator('.tr-download button').first().click()
    if(neuralDir) {
      await button('Preview Hindi').click()
      await approve()
      await page.waitForFunction(()=>window.spoken.length>0,null,{timeout:30000})
      const sample=await page.evaluate(()=>window.spoken[0])
      assert.equal(sample.rate,24000)
      assert(sample.duration>1 && sample.duration<6)
      await button('Stop preview Hindi').click()
      await voice.selectOption('satvik')
      const downloads=requests.length
      await button('Preview Hindi').click()
      await page.waitForFunction(()=>window.spoken.length>1,null,{timeout:30000})
      await button('Preview Hindi').waitFor()
      assert(!requests.slice(downloads).some(u=>u.startsWith('https:')))
      await page.evaluate(()=>{window.spoken=[]})
      await button('Done').click()
      await page.reload()
      await button('Settings').click()
      assert.equal(await voice.inputValue(),'satvik')
      console.log('Neural voice preview, stop, change, saved pack reuse and preference passed')
    } else {
      await voice.selectOption('voice')
      await page.getByLabel('English voice',{exact:true}).selectOption('voice')
    }
    await button('Done').click()
    await button('Clear conversation').click()
    await button('Speak English').click()
    await approve()
    await waitFor('English','train station')
    await waitFor('Hindi','स्टेशन')
    await page.waitForFunction(()=>window.spoken.length>0)
    assert.equal(await page.evaluate(()=>window.spoken[0].rate),neuralDir?24000:22050)
    assert(await page.evaluate(()=>window.micTracks.every(t=>t.readyState==='ended')))
    await button('Stop Hindi').click()
    await button('Settings').click()
    await page.getByLabel('Review speech before translating').check()
    await button('Done').click()
    await button('Speak Hindi').click()
    await approve()
    await waitFor('Hindi','रिपोर्ट')
    assert.equal(await field('English').inputValue(),'')
    assert(await page.evaluate(()=>window.micTracks.length===2 && window.micTracks.every(t=>t.readyState==='ended')))
    await field('Hindi').fill('मुझे पानी चाहिए।')
    await button('Translate Hindi').click()
    await waitFor('English','water')
    await page.waitForFunction(()=>window.spoken.length>1)
    await button('Settings').click()
    if(neuralDir) {
      assert.equal(await button('Remove Basic voices').count(),0)
      await button('Remove Mithi neural voices').click()
      await button('Get Mithi neural voices').waitFor()
    }
    await button('Remove Basic voices').click()
    await button('Get Basic voices').waitFor()
    await page.getByLabel('Review speech before translating').uncheck()
    await button('Done').click()
    await page.route('**/espeak-ng.data',route=>route.abort())
    await button('Clear conversation').click()
    await button('Speak Hindi').click()
    await approve()
    await waitFor('Hindi','रिपोर्ट')
    await page.getByText('Tap the speaker to download English speech.').waitFor()
    assert((await field('English').inputValue()).length>5)
    await button('Speak Hindi').click()
    await approve()
    await button('Stop recording Hindi').waitFor()
    await button('Cancel').click()
    await page.waitForFunction(()=>window.micTracks.length===4 && window.micTracks.every(t=>t.readyState==='ended'))
    await field('Hindi').fill('मुझे पानी चाहिए।')
    await button('Speak Hindi').click()
    await approve()
    await page.getByText(/Allow microphone access/).waitFor()
    assert.equal(await field('Hindi').inputValue(),'मुझे पानी चाहिए।')
    console.log('Speech recognition, silence detection, playback, review, denial and track release passed')
  }
  await button('Settings').click()
  await button('Remove English → Hindi').click()
  await button('Get English → Hindi').waitFor()
  await button('Done').click()
  await field('English').fill('Where is the nearest train station?')
  const model='**/en-hi-model.bin'
  await page.route(model,r=>r.fulfill({status:200,body:'incomplete'}),{times:1})
  await button('Translate English').click()
  await approve()
  await page.getByText(/could not be verified/).waitFor()
  assert.match(await field('English').inputValue(),/train station/)
  let release
  const block=new Promise(resolve=>{release=resolve})
  await page.route(model,async route=>{await block;await route.abort().catch(()=>{})},{times:1})
  const fetching=page.waitForRequest(model)
  await button('Translate English').click()
  await approve()
  await fetching
  await button('Cancel').click()
  release()
  await button('Translate English').click()
  await approve()
  await waitFor('Hindi','स्टेशन')
  console.log('Interrupted download, corrupt data rejection and retry passed')
  await page.locator('.back').click()
  await link.click()
  assert.equal(await field('English').inputValue(),'')
  assert.equal(await field('Hindi').inputValue(),'')
  assert.deepEqual(errors,[])
  console.log('Removal and navigation cleanup passed')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  try {await test(browser)}
  finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
