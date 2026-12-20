import {rate,gain,clamp} from './timeline.mjs'
import {waveHeader} from './wave.mjs'

let encoder
self.onmessage=async ({data})=>{
  try {
    if(data.init) {
      const {format,total,channels,kbps,sampleRate=rate}=data
      encoder=null
      if(format==='mp3') {
        const {Mp3Encoder}=await import('../../vendor/lamejs-1.2.7/lamejs.js')
        encoder=new Mp3Encoder(channels,sampleRate,kbps)
        self.postMessage(null)
      } else self.postMessage(waveHeader(total,channels,sampleRate))
      return
    }
    if(data.finish) {
      self.postMessage(encoder?.flush() || null)
      encoder=null
      return
    }
    const {samples,offset,size,envelope}=data
    const channels=samples.length,count=samples[0].length
    const pcm=encoder?samples.map(()=>new Int16Array(count)):null
    const wav=encoder?null:new DataView(new ArrayBuffer(count*channels*2))
    for(let i=0;i<count;i++) {
      const level=gain(offset+i,size,envelope)*data.scale
      for(let ch=0;ch<channels;ch++) {
        const s=clamp(samples[ch][i]*level,-1,1)
        const v=Math.round(s*(s<0?32768:32767))
        if(encoder) pcm[ch][i]=v
        else wav.setInt16((i*channels+ch)*2,v,true)
      }
    }
    if(encoder) self.postMessage(encoder.encodeBuffer(...pcm))
    else self.postMessage(wav.buffer,[wav.buffer])
  } catch(e) {self.postMessage({error:e.message || 'Could not encode this audio.'})}
}
