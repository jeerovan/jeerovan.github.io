import {decodeArtwork,initialSize,encode} from '../image/codec.js'
import {sniff,svgFile,inspectTemplate} from '../gif/templates.js'
import {validateLayer} from '../gif/project.js'
import {fresh,panel,caption,builtin,grid} from './catalog.js'
import {filters} from './render.js'

export const pixels=a=>a.width*a.height*(a.frames?.length || 1)
export function checkSize(w,h) {
  if (![w,h].every(v=>Number.isInteger(v) && v>0 && v<=16384) || w*h>16777216) throw new Error('Choose dimensions up to 16 megapixels and 16,384 px per side.')
}
export function referenced(s) {
  return new Set([...s.panels.map(p=>p.id).filter(id=>!builtin(id)),...s.layers.filter(l=>l.kind==='image').map(l=>l.asset)])
}
export async function openMedia(file,signal,progress) {
  const format=await sniff(file)
  signal.throwIfAborted()
  if (['JPEG','PNG','WebP','HEIC','SVG'].includes(format)) {
    const typed=format==='SVG' ? await svgFile(file) : new File([file],'image.'+format,{type:'image/'+format.toLowerCase()})
    const img=await decodeArtwork(typed,signal)
    try {
      signal.throwIfAborted()
      const canvas=document.createElement('canvas')
      Object.assign(canvas,initialSize(img))
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
      return {asset:canvas,format,reduced:canvas.width!==img.width || canvas.height!==img.height}
    } finally { img.close?.() }
  }
  const data=await inspectTemplate(file,signal,progress)
  if (!data.media) return {data,format}
  const asset=data.assets.get(0)
  const video=['MP4','WebM','QuickTime'].includes(format)
  if(video) asset.clip=file
  return {asset,format,data:data.controls?.length?data:null,video}
}

// The project stores working bitmaps, never paths or executable markup.
export async function project(s,assets,template,signal) {
  const scene=structuredClone(s),chunks=[],images=[]
  if (template) {
    for(const p of scene.panels) if (!builtin(p.id)) p.id='blank'
    scene.layers=scene.layers.filter(l=>l.kind!=='image' && l.kind!=='stroke')
    for(const l of scene.layers) if (l.kind==='text') l.text=''
  }
  let bytes=0
  for(const id of referenced(scene)) {
    const a=assets.get(id)
    const entries=[]
    for(const {canvas,delay} of a.frames || [{canvas:a,delay:0}]) {
      signal.throwIfAborted()
      const blob=await encode(canvas,'image/png')
      bytes+=blob.size
      if (bytes>96000000) throw new Error('Project exceeds 96 MB. Remove some media or save a blank template.')
      chunks.push(blob)
      entries.push([blob.size,delay])
    }
    images.push({id,entries})
  }
  const body=new TextEncoder().encode(JSON.stringify({format:'Jeerovan meme 1',scene,images}))
  if (body.length>4000000) throw new Error('Too many edits in one project.')
  const header=new DataView(new ArrayBuffer(4))
  header.setUint32(0,body.length)
  return new Blob([header,body,...chunks],{type:'application/octet-stream'})
}
function requireValid(ok) { if (!ok) throw new Error('Invalid or unsupported Meme Generator project.') }
function fields(defaults,data) {
  const clean={}
  for (const [k,v] of Object.entries(defaults)) {
    if (Array.isArray(v) || k==='id') continue
    const next=data[k]
    requireValid(typeof next===typeof v && (typeof v!=='string' || next.length<=2000) &&
      (typeof v!=='number' || Number.isFinite(next) && Math.abs(next)<100000))
    clean[k]=next
  }
  return clean
}
export async function readProject(file,signal) {
  requireValid(file.size>=5 && file.size<=100000000)
  const size=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
  requireValid(size<=4000000 && size+4<=file.size)
  const {format,scene:s,images}=JSON.parse(await file.slice(4,4+size).text())
  requireValid(format==='Jeerovan meme 1' && Array.isArray(images) && images.length<=150 &&
    Array.isArray(s.layers) && s.layers.length<=120 && Array.isArray(s.panels) && s.panels.length>=1 && s.panels.length<=12)
  const next=fields(fresh(),s)
  checkSize(next.width,next.height)
  requireValid(next.duration>0 && next.duration<=30 && next.fps>=1 && next.fps<=30 &&
    next.columns>0 && next.columns<=12 && Number.isInteger(next.columns) && next.split>=5 && next.split<=95 &&
    [next.left,next.right,next.top,next.bottom,next.gap,next.margin].every(v=>v>=0 && v<=100))
  const assets=new Map()
  let offset=size+4,total=0
  for (const {id,entries} of images) {
    requireValid(Number.isSafeInteger(id) && id>=0 && id<1e9 && !assets.has(id) && Array.isArray(entries) && entries.length && entries.length<=240)
    const frames=[]
    let duration=0
    for(const [n,delay] of entries) {
      signal.throwIfAborted()
      requireValid(Number.isInteger(n) && n>=24 && n+offset<=file.size && Number.isFinite(delay) && delay>=0 && delay<=655350 && (entries.length===1 || delay>0))
      const blob=file.slice(offset,offset+n,'image/png')
      offset+=n
      const view=new DataView(await blob.slice(0,24).arrayBuffer())
      const width=view.getUint32(16),height=view.getUint32(20)
      checkSize(width,height)
      total+=width*height
      requireValid(view.getUint32(0)===0x89504e47 && total<=48000000)
      const bitmap=await createImageBitmap(blob)
      try {
        requireValid(bitmap.width===width && bitmap.height===height)
        const canvas=Object.assign(document.createElement('canvas'),{width,height})
        canvas.getContext('2d').drawImage(bitmap,0,0)
        frames.push({canvas,delay})
        duration+=delay
      } finally { bitmap.close() }
    }
    const {width,height}=frames[0].canvas
    requireValid(frames.every(f=>f.canvas.width===width && f.canvas.height===height))
    assets.set(id,duration?{frames,duration,width,height}:frames[0].canvas)
  }
  requireValid(offset===file.size)
  next.panels=s.panels.map(p=>{
    const copy=fields(panel(),p)
    requireValid((builtin(p.id) || assets.has(p.id)) && copy.zoom>=1 && copy.zoom<=600 && Object.hasOwn(filters,copy.filter) &&
      copy.speed>=.1 && copy.speed<=5 && ['Forward','Reverse','Boomerang'].includes(copy.direction))
    return {...copy,id:p.id}
  })
  grid(next)
  next.layers=s.layers.map(raw=>{
    const l=validateLayer(raw,assets)
    requireValid(l.size<=4 && l.keys.every(k=>k.size<=4 && Math.abs(k.x)<=200 && Math.abs(k.y)<=200) &&
      Math.abs(l.x)<=200 && Math.abs(l.y)<=200 && l.opacity>=0 && l.opacity<=100)
    if (l.kind==='text') {
      const extra=fields(caption(),raw)
      requireValid(extra.width>0 && extra.height>0 && extra.leading>=80 && extra.leading<=250 && Math.abs(extra.tracking)<=40 &&
        l.padding>=0 && l.padding<=150 && l.blur>=0 && l.blur<=150 && l.outlineWidth>=0 && l.outlineWidth<=100)
      for(const key of ['upper','width','height','fit','leading','tracking','bubble']) l[key]=extra[key]
    } else requireValid(l.aspect*l.size<=6 && l.keys.every(k=>k.size*l.aspect<=6))
    return l
  })
  return {scene:next,assets}
}

export function localFile(key,value) {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('jeerovan-memes',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('memes')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction('memes',value===undefined?'readonly':'readwrite')
      const store=tx.objectStore('memes')
      const op=value===undefined?store.get(key):value===null?store.delete(key):store.put(value,key)
      tx.oncomplete=()=>{db.close();resolve(op.result)}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  })
}
