const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright-core')
const server=require('./server.cjs')
const [dir,models]=process.argv.slice(2)
const file=name=>path.join(dir,name)
const ff=(...args)=>execFileSync('ffmpeg',['-loglevel','error','-y',...args],{maxBuffer:8*1024*1024})
const pcm=name=>ff('-i',file(name),'-f','s16le','-ac','2','-ar','44100','-')

function fixtures() {
  ff('-f','lavfi','-i','sine=frequency=997:sample_rate=48000:duration=14',file('mono.wav'))
  ff('-stream_loop','1','-i',file('example.mp3'),'-t','15','-ar','44100','-ac','2','-af','volume=0.6',file('song.wav'))
  ff('-f','lavfi','-i','color=0x225449:s=320x180:r=12:d=8','-i',file('song.wav'),'-i',path.join(models,'utterance.wav'),
    '-filter_complex','[1:a][2:a]amix=inputs=2:weights=0.5 1[mix]','-map','0:v','-map','[mix]',
    '-c:v','libx264','-c:a','aac','-ar','48000','-t','8',file('speech.mp4'))
}

function verify(data) {
  const files=[]
  for(let pos=0;data.readUInt32LE(pos)===0x04034b50;) {
    const start=pos+30+data.readUInt16LE(pos+26),length=data.readUInt32LE(pos+18)
    const wav=data.subarray(start,start+length)
    assert.equal(wav.toString('ascii',0,4),'RIFF')
    assert.equal(wav.readUInt32LE(24),44100)
    assert.equal(wav.readUInt16LE(22),2)
    files.push(wav.subarray(44))
    pos=start+length
  }
  assert.equal(files.length,4)
  const input=pcm('song.wav').subarray(44100*4,14*44100*4)
  assert(files.every(track=>track.length===input.length))
  const energy=[0,0,0,0]
  let max=0,at=0
  for(let n=0;n<input.length;n+=2) {
    let sum=0
    for(let i=0;i<files.length;i++) {
      const sample=files[i].readInt16LE(n)
      energy[i]+=sample*sample
      sum+=sample
    }
    const error=Math.abs(sum-input.readInt16LE(n))
    if(error>max) {max=error;at=n/4/44100}
  }
  console.log('Four-track reconstruction, peak sample error',max,'at',at,'seconds')
  assert(energy.every(n=>n>1e7))
  assert(max<=5)
}

async function run(page) {
  const {files}=await import('../assets/js/separation/files.mjs')
  const {neural}=await import('../assets/js/translator/hindi-files.mjs')
  const assets=new Map([...neural.filter(([key])=>key.startsWith('espeak-ng.')),...files].map(([,,,url])=>{
    const key=path.basename(new URL(url).pathname)
    return [url,key.endsWith('.fp16.onnx')?file(key):path.join(models,'neural-hi',key)]
  }))
  const origin='http://127.0.0.1:'+server.address().port
  const errors=[],requests=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('dialog',d=>d.accept())
  page.on('request',r=>{if(r.method()!=='GET' || r.postData()) errors.push(r.url())})
  await page.context().route(/^https:/,route=>{
    const url=route.request().url()
    if(!assets.has(url)) {errors.push(url);return route.abort()}
    requests.push(url)
    return route.fulfill({path:assets.get(url),headers:{'Access-Control-Allow-Origin':'*'}})
  })
  page.setDefaultTimeout(12000)
  const root=page.locator('.separator'),get=id=>root.locator('[data-sp="'+id+'"]')
  const status=root.locator('[role=status]'),tracks=root.locator('.sp-track')
  const upload=name=>root.locator('input[type=file]').setInputFiles(file(name))
  const click=id=>get(id).click()
  async function idle(allowError=false) {
    await get('cancel').waitFor({state:'hidden',timeout:90000})
    if(!allowError) assert.notEqual(await status.getAttribute('data-kind'),'error',await status.innerText())
    assert.deepEqual(errors,[])
  }
  async function layout(width,name) {
    await page.setViewportSize({width,height:860})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if(name) await root.screenshot({path:file(name+'.png')})
  }
  async function save(button,name) {
    const [d]=await Promise.all([page.waitForEvent('download'),button.click()])
    await d.saveAs(file(name))
    return fs.readFileSync(file(name))
  }
  const url=origin+'/vocal-remover-and-audio-splitter/'
  await page.goto(url)
  // Stop while the first sample block is loading, before the audio clock starts.
  const stopped=await page.evaluate(async()=>{
    const {playback}=await import('/assets/js/separation/audio.js')
    let position
    const player=playback(value=>{position=value})
    const channel=new Blob([new Float32Array(44100)])
    const interrupted={slice(...range) {
      queueMicrotask(player.stop)
      return channel.slice(...range)
    }}
    player.seek(11025)
    await player.play([{channels:[interrupted,channel]}],44100,[1])
    player.close()
    return position
  })
  assert.equal(stopped,11025)
  // When one stem exceeds full scale, independently normalizing each file
  // would change the level balance when the user rejoins the tracks.
  const loud=await page.evaluate(async()=>{
    const {encode}=await import('/assets/js/separation/audio.js')
    const tracks=[1.25,-.5].map(value=>{
      const data=new Blob([new Float32Array(4410).fill(value)])
      return {channels:[data,data],peak:Math.abs(value)}
    })
    const levels=[]
    for(const gains of [[1,0],[0,1],[1,1]]) {
      const file=await encode(tracks,4410,gains,'loud','wav',new AbortController().signal,()=>{})
      levels.push(new DataView(await file.blob.arrayBuffer()).getInt16(44,true))
    }
    return levels
  })
  assert(Math.abs(loud[0]+loud[1]-loud[2])<=2,loud.join(', '))
  await root.locator('input[type=file]').setInputFiles({name:'empty.wav',mimeType:'audio/wav',buffer:Buffer.alloc(0)})
  await idle(true)
  assert.match(await status.innerText(),/non-empty/)
  await upload('song.wav')
  await idle()
  await get('start').fill('20')
  assert(await get('split').isDisabled())
  await click('reset')
  await click('preview')
  const prompt=root.locator('.sp-consent')
  await prompt.locator('[value=cancel]').click()
  await idle()
  assert.equal(requests.length,0)
  await click('preview')
  await prompt.locator('[value=ok]').click()
  await idle()
  assert.equal(requests.length,7)
  assert.equal(await tracks.count(),2)
  assert.match(await get('clock').innerText(),/00:10.000/)
  await click('play')
  await page.waitForFunction(()=>document.querySelector('[data-sp=seek]').value>2000)
  await click('original')
  await click('mix')
  assert.equal(await get('mix').getAttribute('aria-pressed'),'true')
  await get('seek').fill('220500')
  await page.waitForFunction(()=>document.querySelector('[data-sp=seek]').value>222000)
  await tracks.first().locator('[data-solo]').click()
  assert.match(await get('note').innerText(),/Vocals only/)
  await click('play')
  await click('karaoke')
  const instrumental=await save(tracks.last().locator('[data-save]'),'instrumental.wav')
  assert.equal(instrumental.length,10*44100*4+44)
  assert((await save(get('download'),'karaoke.wav')).equals(instrumental))
  const before=await save(tracks.first().locator('[data-save]'),'voice.wav')
  await get('cleanup').locator('summary').first().click()
  await get('from').fill('1')
  await get('to').fill('3')
  await click('move')
  const after=await save(tracks.first().locator('[data-save]'),'voice-edited.wav')
  const backing=await save(get('download'),'karaoke-edited.wav')
  const sample=(file,n)=>file.readInt16LE(44+n*2)
  let removed=0
  for(let n=0;n<10*44100*2;n++) {
    const t=n/88200
    if(t<1 || t>=3) assert.equal(sample(before,n),sample(after,n))
    if(t>1.03 && t<2.97) {
      assert.equal(sample(after,n),0)
      removed+=Math.abs(sample(before,n))
    }
    assert(Math.abs(sample(before,n)+sample(instrumental,n)-sample(after,n)-sample(backing,n))<=3)
  }
  assert(removed>1e6)
  await get('passages').getByRole('button',{name:'Undo',exact:true}).first().click()
  assert((await save(get('download'),'karaoke-restored.wav')).equals(instrumental))
  console.log('Vocal transfer, smooth boundaries, summed audio and undo passed')
  await tracks.last().locator('[data-mute]').click()
  await click('download')
  await idle(true)
  assert.match(await status.innerText(),/Unmute/)
  await click('reset-mix')
  await tracks.first().locator('input').fill('65')
  await get('format').selectOption('mp3')
  await save(get('download'),'remix.mp3')
  assert(Math.abs(pcm('remix.mp3').length/44100/4-10)<.1)
  await click('move')
  await click('split')
  await idle()
  assert.equal(await tracks.first().locator('input').inputValue(),'65')
  assert.match(await get('found').innerText(),/1 moved/)
  console.log('Private opt-in, preview, playback, mute, solo, gain, karaoke, WAV and MP3 passed')
  await get('format').selectOption('wav')
  await click('four')
  await get('start').fill('1')
  await get('end').fill('14')
  await click('split')
  await click('cancel')
  await idle()
  assert(await get('results').isHidden())
  await click('split')
  await idle()
  assert.equal(await tracks.count(),4)
  await get('cleanup').locator('summary').click()
  await get('from').fill('2')
  await get('to').fill('4')
  await click('move')
  assert.match(await get('edit-note').innerText(),/Other instruments/)
  await layout(320)
  await layout(390,'phone')
  await layout(1200,'desktop')
  verify(await save(get('zip'),'tracks.zip'))
  await click('edit')
  await page.locator('#au-tracks > div').nth(3).waitFor()
  assert.equal(await page.locator('#au-tracks > div').count(),4)
  console.log('Cancellation, stereo selection across windows, four WAV tracks, narrow widths and Audio Cutter passed')
  await page.goto(url)
  await upload('mono.wav')
  await idle()
  await get('start').fill('0.123')
  await click('split')
  await idle()
  await click('reset-mix')
  await save(get('download'),'resampled.wav')
  const actual=pcm('resampled.wav')
  const reference=ff('-i',file('mono.wav'),'-f','s16le','-ar','44100','-').subarray(Math.round(.123*44100)*2)
  assert.equal(actual.length,reference.length*2)
  let worst=0,mean=0
  for(let n=0;n<actual.length-128;n+=4) {
    const value=actual.readInt16LE(n)
    assert(Math.abs(value-actual.readInt16LE(n+2))<=1)
    const error=Math.abs(value-reference.readInt16LE(n/2))
    mean+=error*4/actual.length
    worst=Math.max(worst,error)
  }
  console.log('48 kHz mono resampling error, peak',worst,'mean',mean)
  // Web Audio and FFmpeg use different interpolation filters. Keep the mean
  // below 0.1% of the 4096-unit tone and catch spikes at packet boundaries.
  assert(worst<16 && mean<4.096)
  await upload('speech.mp4')
  await idle()
  await click('two')
  await click('split')
  await idle()
  assert.equal(await tracks.count(),2)
  assert.equal(requests.length,7)
  await page.goto(origin+'/video-translator-and-dubbing/')
  const dub=page.locator('.dubbing'),d=id=>dub.locator('[data-d="'+id+'"]')
  await d('file').setInputFiles(file('speech.mp4'))
  await d('to').selectOption('en')
  await d('voice').selectOption('voice')
  await d('script').setInputFiles({name:'timed.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:01,000 --> 00:00:04,000\nStart here.')})
  assert(!await d('reduce').isChecked())
  await d('reduce').check()
  assert(+await d('level').inputValue()>0)
  await d('create').click()
  await dub.locator('.tr-download [value=ok]').click()
  await d('pause').waitFor({state:'hidden',timeout:90000})
  assert(await d('downloads').isVisible(),await dub.locator('[role=status]').innerText())
  assert.equal(requests.filter(url=>url.endsWith('.fp16.onnx')).length,4)
  await save(d('audio'),'speech.m4a')
  const reduced=pcm('speech.m4a')
  assert(Math.abs(reduced.length/44100/4-8)<.1)
  assert(reduced.subarray(5*44100*4).some(Boolean))
  await page.goto(url)
  await page.evaluate(async url=>{
    const cache=await caches.open('jeerovan-spleeter-1')
    await cache.put(url,new Response('damaged'))
  },files.at(-1)[3])
  await upload('example.mp3')
  await idle()
  await click('preview')
  await idle(true)
  assert.match(await status.innerText(),/damaged/)
  await click('preview')
  await prompt.waitFor()
  assert.match(await prompt.innerText(),/19.71 MB/)
  await prompt.locator('[value=ok]').click()
  await idle()
  assert.equal(requests.filter(url=>url.endsWith('.fp16.onnx')).length,5)
  await click('remove')
  await idle()
  await get('remove').waitFor({state:'hidden'})
  assert.match(await get('models').innerText(),/to download/)
  console.log('Video input, shared cache, experimental speech reduction, audio export, cache recovery and removal passed')
}

;(async()=>{
  fixtures()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  try {
    const page=await browser.newPage()
    try {await run(page)}
    catch(e) {
      console.error(await page.locator('[role=status]:visible,dialog:visible').allInnerTexts())
      throw e
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
