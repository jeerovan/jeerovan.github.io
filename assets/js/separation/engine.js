import {modelCache} from '../shared/model-cache.js'
import {bytes} from '../shared/controls.js'
import {rate,frames} from '../audio/timeline.mjs'
import {files} from './files.mjs'
import {block,pad,span} from './spectrum.mjs'

const models=modelCache('jeerovan-spleeter-1')
export const inspectModels=()=>models.plan(files)
export const clearModels=models.clear

export function consentDialog() {
  return `<dialog class="sp-consent" aria-label="Download separation models">
    <form method="dialog">
      <h2>Download separation models?</h2>
      <p class="sp-size"></p>
      <p>The files come from Hugging Face and jsDelivr. Processing stays on this device. Vocal Remover and Dubbing Studio share these downloads.</p>
      <div class="row spread"><button value="cancel">Cancel</button><button class="primary" value="ok">Download</button></div>
    </form>
  </dialog>`
}

export async function authorize(dialog,signal) {
  const plan=await inspectModels()
  signal.throwIfAborted()
  if(plan.total) {
    dialog.querySelector('.sp-size').textContent=bytes(plan.total)+' for Deezer Spleeter and the processing engine.'
    await new Promise((resolve,reject)=>{
      const abort=()=>dialog.close('cancel')
      signal.addEventListener('abort',abort,{once:true})
      dialog.onclose=()=>{
        signal.removeEventListener('abort',abort)
        dialog.onclose=null
        if(dialog.returnValue==='ok') resolve()
        else reject(new DOMException('Download canceled','AbortError'))
      }
      dialog.returnValue=''
      dialog.showModal()
    })
    signal.throwIfAborted()
  }
  return plan
}

function request(worker,data,transfer,signal,progress) {
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const abort=()=>finish(signal.reason)
    const timer=setTimeout(()=>finish(Error('Separation timed out. Close other tabs or try a faster device.')),240000)
    function finish(error,output) {
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
      worker.onmessage=worker.onerror=worker.onmessageerror=null
      if(error) reject(error)
      else resolve(output)
    }
    signal.addEventListener('abort',abort,{once:true})
    worker.onerror=worker.onmessageerror=()=>finish(Error('Could not start the separator. Try a desktop browser.'))
    worker.onmessage=({data})=>{
      if(data.progress) progress(data.progress)
      else finish(data.error?Error(data.error):null,data.output)
    }
    try {worker.postMessage(data,transfer)} catch(e) {finish(e)}
  })
}

// Assemble packets on their native timeline before resampling. Resampling
// individual packets can double or drop a sample at each packet boundary.
// An integer-second origin keeps adjacent windows on the same sample grid.
async function windowSamples(media,start,end,signal) {
  const first=Math.floor(start/rate),offset=start-first*rate
  const context=new OfflineAudioContext(2,offset+span,rate)
  const last=Math.min(media.duration,end/rate)
  let source
  function schedule() {
    if(!source) return
    const node=context.createBufferSource()
    node.buffer=source
    node.connect(context.destination)
    node.start()
  }
  for await(const {buffer,timestamp} of media.parts(Math.max(0,first),last)) {
    signal.throwIfAborted()
    const {sampleRate,numberOfChannels}=buffer
    const position=Math.round((timestamp-media.origin-first)*sampleRate)
    if(position+buffer.length<=0) continue
    if(sampleRate!==source?.sampleRate || numberOfChannels!==source.numberOfChannels) {
      schedule()
      source=context.createBuffer(numberOfChannels,Math.ceil(context.length*sampleRate/rate),sampleRate)
    }
    if(position>=source.length) break
    for(let c=0;c<numberOfChannels;c++)
      source.copyToChannel(buffer.getChannelData(c).subarray(Math.max(0,-position)),c,Math.max(0,position))
  }
  schedule()
  const audio=await context.startRendering()
  signal.throwIfAborted()
  return [audio.getChannelData(0).slice(offset),audio.getChannelData(1).slice(offset)]
}

// Crossfade adjacent predictions. Both sides refer to the same source samples.
const overlap=8192
export async function* separate(media,plan,{start=0,end=frames(media.duration),four=false,scan=false,signal,report}) {
  const assets=await models.load(plan,signal,report)
  report('Preparing the separator…')
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  const total=end-start
  let previous
  try {
    await request(worker,{assets},Object.values(assets),signal)
    for(let pos=start;pos<end;) {
      const length=Math.min(block,end-pos)
      const step=length===end-pos?length:length-overlap
      const progress=f=>{
        const fraction=(pos-start+step*f)/total
        report('Separating audio · '+Math.floor(fraction*100)+'%',fraction)
      }
      progress(0)
      const input=await windowSamples(media,pos-pad,pos-pad+span,signal)
      const {channels,scores}=await request(worker,{input,length,four,scan:scan?step:0},input.map(c=>c.buffer),signal,progress)
      if(previous) for(const [i,stem] of channels.entries()) for(const [c,pcm] of stem.entries()) {
        const last=previous[i][c]
        for(let n=0;n<overlap;n++) pcm[n]=last[n]+(pcm[n]-last[n])*n/overlap
      }
      previous=channels.map(stem=>stem.map(pcm=>pcm.slice(step)))
      yield {offset:pos-start,length:step,scores,channels:channels.map(stem=>stem.map(pcm=>pcm.subarray(0,step)))}
      pos+=step
    }
  } finally {worker.terminate()}
}
