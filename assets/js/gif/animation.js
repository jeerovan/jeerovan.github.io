import {crc32} from '../favicon/zip.js'
import {decode} from '../image/codec.js'
import {openVideo,release,seek,maxFrames} from './media.js'

const invalid=()=>new Error('The animation is incomplete or has unsupported frames.')
const tag=(a,i)=>String.fromCharCode(...a.subarray(i,i+4))
const u24=(a,i)=>a[i]+256*a[i+1]+65536*a[i+2]
const view=a=>new DataView(a.buffer,a.byteOffset,a.length)
const four=(n,little=false)=>{
  const bytes=new Uint8Array(4)
  view(bytes).setUint32(0,n,little)
  return bytes
}
function pngChunk(type,bytes) {
  const data=new Uint8Array(bytes.length+4)
  data.set(new TextEncoder().encode(type))
  data.set(bytes,4)
  return [four(bytes.length),data,four(crc32(data))]
}

// Reconstruct each subframe as a still image for the native decoder. This
// also works on LAN previews where WebCodecs is unavailable.
function parsePng(a) {
  const v=view(a),width=v.getUint32(16),height=v.getUint32(20)
  const frames=[],prefix=[]
  let frame,count
  for (let i=8;i+12<=a.length;) {
    const len=v.getUint32(i),type=tag(a,i+4),end=i+12+len
    if (end>a.length) throw invalid()
    const p=i+8+(type==='fcTL' ? 4 : 0)
    if (type==='acTL') count=v.getUint32(p)
    if (type==='fcTL') {
      const w=v.getUint32(p),h=v.getUint32(p+4)
      const ihdr=a.slice(16,29)
      view(ihdr).setUint32(0,w)
      view(ihdr).setUint32(4,h)
      frame={w,h,x:v.getUint32(p+8),y:v.getUint32(p+12),dispose:a[p+20],over:a[p+21],
        delay:Math.max(20,Math.round(1000*v.getUint16(p+16)/(v.getUint16(p+18)||100))),
        chunks:[a.slice(0,8),...pngChunk('IHDR',ihdr),...prefix]}
      frames.push(frame)
    }
    if (type==='PLTE' || type==='tRNS') {
      prefix.push(a.subarray(i,end))
      frame?.chunks.push(a.subarray(i,end))
    }
    if (frame && type==='IDAT') frame.chunks.push(a.subarray(i,end))
    if (frame && type==='fdAT') frame.chunks.push(...pngChunk('IDAT',a.subarray(p+4,p+len)))
    if (frames.length>maxFrames) throw invalid()
    i=end
  }
  if (!count || count!==frames.length) throw invalid()
  for (const f of frames) f.blob=new Blob([...f.chunks,...pngChunk('IEND',new Uint8Array())],{type:'image/png'})
  return {width,height,frames}
}

function parseWebp(a) {
  const width=1+u24(a,24),height=1+u24(a,27),frames=[]
  for (let i=12;i+8<=a.length;) {
    const len=view(a).getUint32(i+4,true),end=i+8+len
    if (end>a.length) throw invalid()
    if (tag(a,i)==='ANMF') {
      const p=i+8,flags=a[p+15],w=u24(a,p+6)+1,h=u24(a,p+9)+1
      const payload=a.subarray(p+16,end)
      const extended=tag(payload,0)==='ALPH' ? new Blob(['VP8X',four(10,true),four(16,true),a.subarray(p+6,p+12)]) : new Blob()
      const blob=new Blob(['RIFF',four(4+extended.size+payload.length,true),'WEBP',extended,payload],{type:'image/webp'})
      frames.push({x:2*u24(a,p),y:2*u24(a,p+3),w,h,dispose:flags&1,over:!(flags&2),delay:Math.max(20,u24(a,p+12)),blob})
    }
    if (frames.length>maxFrames) throw invalid()
    i=end+(len%2)
  }
  return {width,height,frames}
}

export function fitOverlay(width,height,count) {
  if (!count || count>maxFrames || !width || !height || width*height>16000000) throw invalid()
  const scale=Math.min(1,640/Math.max(width,height),Math.sqrt(12000000/(count*width*height)))
  return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))}
}
export function snapshot(source,size,delay) {
  const canvas=Object.assign(document.createElement('canvas'),size)
  canvas.getContext('2d').drawImage(source,0,0,size.width,size.height)
  return {canvas,delay}
}
export async function animatedImage(file,png,signal) {
  const bytes=new Uint8Array(await file.arrayBuffer())
  const {width,height,frames}=(png ? parsePng : parseWebp)(bytes)
  const size=fitOverlay(width,height,frames.length)
  const surface=Object.assign(document.createElement('canvas'),{width,height})
  const ctx=surface.getContext('2d')
  const result=[]
  for (const {x,y,w,h,delay,blob,over,dispose} of frames) {
    signal.throwIfAborted()
    if (x+w>width || y+h>height || !w || !h) throw invalid()
    const previous=dispose===2 ? ctx.getImageData(x,y,w,h) : null
    const frame=await decode(blob,signal)
    try {
      if ((frame.naturalWidth || frame.width)!==w || (frame.naturalHeight || frame.height)!==h) throw invalid()
      if (!over) ctx.clearRect(x,y,w,h)
      ctx.drawImage(frame,x,y)
      result.push(snapshot(surface,size,delay))
    } finally {frame.close?.()}
    if (dispose===1) ctx.clearRect(x,y,w,h)
    if (previous) ctx.putImageData(previous,x,y)
  }
  return result
}

export async function videoFrames(file,signal,progress) {
  const video=await openVideo(file,signal)
  try {
    if (video.duration>30) throw new Error('Trim the overlay video to 30 seconds or less and try again.')
    const count=Math.min(maxFrames,Math.ceil(video.duration*10))
    const size=fitOverlay(video.videoWidth,video.videoHeight,count)
    const frames=[]
    for (let i=0;i<count;i++) {
      progress(i+1,count,'Reading video overlay')
      await seek(video,i*video.duration/count,signal)
      frames.push(snapshot(video,size,video.duration*1000/count))
    }
    return frames
  } finally {release(video)}
}
