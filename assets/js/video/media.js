import {ALL_FORMATS,Input,BlobSource,CanvasSink,AudioBufferSink,Output,BufferTarget,Conversion,Mp4OutputFormat} from '../../vendor/mediabunny-1.66.8/mediabunny.min.mjs'
import {detect,decode} from '../image/codec.js'
import {round,clamp,maxDuration,minClip} from './model.mjs'
import {verify} from './export.js'

let serial=0
export const smallDevice=()=>navigator.deviceMemory<=4 || matchMedia('(pointer:coarse)').matches
export function canvas(width,height) {
  const c=document.createElement('canvas')
  c.width=width
  c.height=height
  return c
}
export function still(image,name) {
  const scale=Math.min(1,(smallDevice()?1100:1920)/Math.max(image.width,image.height))
  const frame=canvas(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)))
  const ctx=frame.getContext('2d',{alpha:false})
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,frame.width,frame.height)
  ctx.drawImage(image,0,0,frame.width,frame.height)
  return {id:++serial,name,width:image.width,height:image.height,frame,thumb:thumbnail(frame),bytes:frame.width*frame.height*4}
}
function thumbnail(frame) {
  const thumb=canvas(144,108)
  const scale=Math.max(144/frame.width,108/frame.height)
  thumb.getContext('2d').drawImage(frame,(144-frame.width*scale)/2,(108-frame.height*scale)/2,frame.width*scale,frame.height*scale)
  return thumb.toDataURL('image/jpeg',.8)
}
function contrast(frame) {
  const c=canvas(24,18),ctx=c.getContext('2d')
  ctx.drawImage(frame,0,0,24,18)
  const pixels=ctx.getImageData(0,0,24,18).data
  let sum=0,squares=0
  for(let i=0;i<pixels.length;i+=4) {
    const v=(pixels[i]+pixels[i+1]+pixels[i+2])/3
    sum+=v
    squares+=v*v
  }
  return squares/432-(sum/432)**2
}
async function soundtrack(track,origin,duration,signal) {
  if(!await track.canDecode()) throw Error('The browser cannot decode this audio track. Choose a clip with supported sound.')
  const rate=await track.getSampleRate(),channels=await track.getNumberOfChannels()
  if(channels>2 || rate>96000) throw Error('Use a video with mono or stereo audio up to 96 kHz.')
  const buffer=new AudioBuffer({length:Math.ceil(duration*rate),sampleRate:rate,numberOfChannels:channels})
  const sink=new AudioBufferSink(track)
  let copied=0
  for await(const part of sink.buffers(origin,origin+duration)) {
    signal.throwIfAborted()
    const offset=Math.round((part.timestamp-origin)*rate)
    if(offset>=buffer.length) break
    for(let ch=0;ch<channels;ch++) {
      const data=part.buffer.getChannelData(ch).subarray(Math.max(0,-offset))
      buffer.copyToChannel(data,ch,Math.max(0,offset))
      copied+=data.length
    }
  }
  if(!copied) throw Error('Unable to read sound from this video.')
  return buffer
}
export async function openAsset(file,signal,room) {
  if(!file.size) throw Error('Empty file.')
  if(file.type.startsWith('image/') || /\.(png|jpe?g|heic|heif|webp)$/i.test(file.name)) {
    await detect(file)
    const image=await decode(file,signal)
    try {return still(image,file.name)} finally {image.close?.()}
  }
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try {
    const track=await input.getPrimaryVideoTrack()
    if(!track || !await track.canDecode()) throw Error('Unsupported video. Try an H.264 MP4.')
    const width=await track.getDisplayWidth(),height=await track.getDisplayHeight()
    const origin=await track.getFirstTimestamp(),duration=round(await track.computeDuration()-origin)
    if(!Number.isFinite(duration) || duration<minClip || duration>maxDuration)
      throw Error('Use clips between 0.2 seconds and 2 minutes.')
    if(width*height>10000000) throw Error('Choose a clip up to 4K.')
    const audioTrack=await input.getPrimaryAudioTrack()
    const bytes=1048576+(audioTrack?duration*(await audioTrack.getSampleRate())*(await audioTrack.getNumberOfChannels())*4:0)
    if(bytes>room) throw Error('Too much media for this device. Start a shorter project.')
    const previews=new CanvasSink(track,{width:196,poolSize:1})
    const candidates=[]
    for(const f of [.18,.5,.79]) {
      signal.throwIfAborted()
      const sample=await previews.getCanvas(origin+duration*f)
      if(sample) candidates.push({f,score:contrast(sample.canvas),thumb:thumbnail(sample.canvas)})
    }
    candidates.sort((a,b)=>b.score-a.score)
    if(!candidates.length) throw Error('No readable frames in this video.')
    const sound=audioTrack?await soundtrack(audioTrack,origin,duration,signal):null
    return {id:++serial,input,track,audioTrack,origin,duration,width,height,name:file.name,file,sound,
      codec:await track.getCodec(),thumb:candidates[0].thumb,moments:candidates.map(x=>x.f),bytes}
  } catch(err) {input.dispose();throw err}
}

export function sinkFor(asset,size) {
  const scale=Math.min(1,size/Math.max(asset.width,asset.height))
  return new CanvasSink(asset.track,{width:Math.max(1,Math.round(asset.width*scale)),poolSize:2})
}
export function at(asset,t) {
  return asset.origin+clamp(t,0,asset.duration-.001)
}

// Never silently drop audio or snap cuts to neighboring keyframes. If an
// exact copy is unavailable, render the timeline through the normal encoder.
export async function copyMP4(asset,c,signal,progress) {
  const target=new BufferTarget()
  const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target})
  const conversion=await Conversion.init({input:asset.input,output,tracks:'primary',tags:{},
    audio:c.muted?{discard:true}:{},trim:{start:at(asset,c.start),end:asset.origin+c.start+c.duration},
    copy:{mode:'forced',boundaryTolerance:0},showWarnings:false})
  if(!conversion.isValid || !conversion.utilizedTracks.includes(asset.track) ||
    (asset.audioTrack && !c.muted && !conversion.utilizedTracks.includes(asset.audioTrack))) return null
  const abort=()=>conversion.cancel().catch(()=>{})
  signal.throwIfAborted()
  signal.addEventListener('abort',abort,{once:true})
  try {
    conversion.onProgress=progress
    await conversion.execute()
    const blob=new Blob([target.buffer],{type:'video/mp4'})
    await verify(blob,{...asset,duration:c.duration,audio:asset.sound && !c.muted},signal)
    return blob
  } finally {signal.removeEventListener('abort',abort)}
}
