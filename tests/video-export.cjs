const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const path=require('node:path')
const fs=require('node:fs')
const server=require('./server.cjs')

async function benchmark(page) {
  const out=path.resolve(process.argv[2])
  fs.mkdirSync(out,{recursive:true})
  await page.goto('http://127.0.0.1:'+server.address().port+'/')
  const result=await page.evaluate(async()=>{
    const {encode}=await import('/assets/js/video/export.js')
    const width=720,height=1280,duration=15
    const audio=new AudioBuffer({numberOfChannels:2,length:48000*duration,sampleRate:48000})
    const pulses=[.5,7.5,14.5]
    for(const t of pulses) for(let i=0;i<4800;i++) {
      for(let c=0;c<2;c++) audio.getChannelData(c)[t*48000+i]=.55*Math.sin(2*Math.PI*440*i/48000)
    }
    const heap=()=>performance.memory?.usedJSHeapSize || 0
    const baseline=heap(),start=performance.now()
    let peak=baseline
    const blob=await encode({width,height,duration,audio,draw(ctx,t) {
      const g=ctx.createLinearGradient(0,0,width,height)
      g.addColorStop(0,'#173e36')
      g.addColorStop(1,'#d48c4c')
      ctx.fillStyle=g
      ctx.fillRect(0,0,width,height)
      ctx.fillStyle=pulses.some(start=>t>=start && t<start+.1)?'white':'black'
      ctx.fillRect(0,0,width,120)
      ctx.fillStyle='#fff'
      ctx.font='bold 62px Arial'
      ctx.fillText('Video check',110,570)
      ctx.fillText(t.toFixed(2)+' s',110,690)
      ctx.fillRect(0,1000,width*t/duration,40)
    }},new AbortController().signal,()=>peak=Math.max(peak,heap()))
    const seconds=(performance.now()-start)/1000
    const url=URL.createObjectURL(blob)
    const a=document.createElement('a')
    a.href=url
    a.download='benchmark.mp4'
    a.click()
    const movie=document.createElement('video')
    movie.muted=true
    await new Promise((ok,fail)=>{movie.onloadeddata=ok;movie.onerror=()=>fail(Error('Native player rejected output'));movie.src=url})
    const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
    const levels=[]
    for(const t of pulses) for(const pos of [t-.06,t+.05,t+.16]) {
      await new Promise(ok=>{movie.onseeked=ok;movie.currentTime=pos})
      ctx.drawImage(movie,0,0)
      levels.push(ctx.getImageData(30,30,1,1).data[0])
    }
    const decoded=await new OfflineAudioContext(2,1,48000).decodeAudioData(await blob.arrayBuffer())
    const pcm=decoded.getChannelData(0)
    const offsets=pulses.map(t=>{
      const first=pcm.subarray((t-.2)*48000,(t+.2)*48000).findIndex(s=>Math.abs(s)>.1)
      return Math.round((first/48000-.2)*1000)
    })
    return {seconds,heapGrowthMB:(peak-baseline)/1e6,size:blob.size,levels,offsets,
      width:movie.videoWidth,height:movie.videoHeight,duration:movie.duration,audio:decoded.duration}
  })
  console.log('MP4 benchmark',JSON.stringify(result))
  assert.equal(result.width,720)
  assert.equal(result.height,1280)
  assert(Math.abs(result.duration-15)<.1 && Math.abs(result.audio-15)<.1)
  assert(result.levels.every((n,i)=>i%3===1?n>220:n<25))
  assert(result.offsets.every(ms=>Math.abs(ms)<50))
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server','--enable-precise-memory-info']})
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    const page=await browser.newPage()
    page.on('download',d=>d.saveAs(path.resolve(process.argv[2],d.suggestedFilename())))
    await benchmark(page)
  } finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
