import {zip} from '../favicon/zip.js'
import {length,fades,rate} from './timeline.mjs'
import {budget} from './recording.js'
import {mixBlock} from './mix.js'

export const safeName=name=>name.replace(/[\x00-\x1f<>:"/\\|?*]/g,'_').trim().slice(0,80) || 'Audio'
export async function exportAudio({buffer,clips,settings,name,separate,mix,read},signal,progress) {
  const {format,kbps}=settings,channels=mix?.channels ?? buffer.numberOfChannels
  const total=mix?.total ?? length(clips)
  const sampleRate=settings.sampleRate??rate
  const size=total*(format==='wav'?2*channels:kbps*1000/8/sampleRate)
  if(size>budget()/(separate?3:2)) throw Error('This export needs too much memory. Try a shorter selection or MP3.')
  const worker=new Worker(new URL('./encoder.js',import.meta.url),{type:'module'})
  let completed=0
  function send(data) {
    signal.throwIfAborted()
    return new Promise((resolve,reject)=>{
      const abort=()=>reject(signal.reason)
      signal.addEventListener('abort',abort,{once:true})
      worker.onerror=()=>{
        signal.removeEventListener('abort',abort)
        reject(Error('The audio encoder could not start. Reload this page and try again.'))
      }
      worker.onmessage=e=>{
        signal.removeEventListener('abort',abort)
        if(e.data?.error) reject(Error(e.data.error))
        else resolve(e.data)
      }
      worker.postMessage(data,data.samples?.map(v=>v.buffer) || [])
    })
  }
  async function encode(parts) {
    const chunks=[]
    const first=await send({init:true,channels,total:length(parts),format,kbps,sampleRate})
    if(first) chunks.push(first)
    for(const part of parts) {
      const size=part.end-part.start
      const envelope=mix?[0,0]:fades(size,settings)
      for(let offset=0;offset<size;offset+=65536) {
        const count=Math.min(size-offset,65536)
        const samples=read?await read(part.start+offset,count):mix?mixBlock(mix,offset,count):Array.from({length:channels},(_,ch)=>{
          const chunk=new Float32Array(count)
          buffer.copyFromChannel(chunk,ch,part.start+offset)
          return chunk
        })
        chunks.push(await send({samples,size,offset,envelope,scale:mix?.scale ?? 1}))
        completed+=count
        progress(Math.round(100*completed/total))
      }
    }
    const last=await send({finish:true})
    if(last) chunks.push(last)
    return new Blob(chunks,{type:format==='wav'?'audio/wav':'audio/mpeg'})
  }
  try {
    if(!separate) return {name:safeName(name)+'.'+format,blob:await encode(mix?[{start:0,end:total}]:clips)}
    const files={}
    for(const [index,clip] of clips.entries()) {
      const file=String(index+1).padStart(2,'0')+'-'+safeName(clip.name)+'.'+format
      files[file]=new Uint8Array(await (await encode([clip])).arrayBuffer())
    }
    signal.throwIfAborted()
    return {name:safeName(name)+'-clips.zip',blob:zip(files)}
  } finally {worker.terminate()}
}
