import {encode} from '../image/codec.js'
import {photoFrame,maxFrames,maxSide} from './media.js'
import {makeLayer} from './art.js'

const controls=['start','end','fps','speed','direction','repeat','colors','side','transition','still','background','crop','limit','unit']
const invalid=()=>new Error('Invalid or unsupported GIF Maker project.')
const isNumber=n=>Number.isFinite(n) && Math.abs(n)<=1000000

// Length-prefixed JSON and binary media. URLs, undo history and unused
// overlays are deliberately excluded. Video projects keep the original clip.
export async function saveProject(field,settings,videoFile,editor,skipped,signal,selectedLayers) {
  const chunks=[]
  const meta={format:'Jeerovan GIF 1',layers:editor.state(),photos:[],images:[],skipped:[...skipped],
    count:settings.frames.length,width:settings.width,height:settings.height,
    duration:settings.frames.reduce((ms,frame)=>ms+frame.delay,0),
    transparent:settings.transparent,controls:Object.fromEntries(controls.map(k=>[k,field(k).value]))}
  if (selectedLayers) {
    meta.format='Jeerovan Template 1'
    meta.layers=selectedLayers
    meta.skipped=[]
    meta.controls={}
  } else if (videoFile) {
    meta.video={name:videoFile.name,type:videoFile.type || 'video/mp4',length:videoFile.size}
    chunks.push(videoFile)
  }
  async function png(canvas) {
    signal.throwIfAborted()
    const blob=await encode(canvas,'image/png')
    chunks.push(blob)
    return blob.size
  }
  if (!selectedLayers) for(const {name,delay,canvas,timing} of settings.photos) meta.photos.push({name,delay,timing,length:await png(canvas)})
  for(const asset of new Set(meta.layers.filter(l=>l.kind==='image').map(l=>l.asset))) {
    const image=editor.assets.get(asset)
    if (image.frames) {
      for (const {canvas,delay} of image.frames) meta.images.push({asset,delay,length:await png(canvas)})
    } else meta.images.push({asset,length:await png(image)})
  }
  const json=new TextEncoder().encode(JSON.stringify(meta))
  if (json.length>4000000) throw new Error('Too many edits for one project.')
  const header=new DataView(new ArrayBuffer(4))
  header.setUint32(0,json.length)
  return new Blob([header,json,...chunks],{type:'application/octet-stream'})
}

export function validateLayer(data,assets) {
  const {kind,keys,points}=data
  if (!['text','image','heart','star','sparkles','confetti','arrow','box','circle','mask','pixelate','blur','stroke'].includes(kind)) throw invalid()
  const layer=makeLayer(kind)
  for(const [k,initial] of Object.entries(layer)) {
    if (k==='keys') continue
    const v=data[k]
    if (typeof v!==typeof initial || (typeof v==='number' && !isNumber(v)) || (typeof v==='string' && v.length>2000)) throw invalid()
    layer[k]=v
  }
  if (layer.first<1 || (layer.last && layer.last<layer.first) || !Number.isInteger(layer.first) ||
    !Number.isInteger(layer.last) || layer.size<=0 || layer.size>100 || layer.amount>100 || layer.amount<0) throw invalid()
  if (kind!=='text' && (!(layer.aspect>0) || layer.aspect*layer.size>100)) throw invalid()
  if (kind==='image') {
    if (!assets.has(data.asset)) throw invalid()
    layer.asset=data.asset
  }
  if (typeof data.name==='string') layer.name=data.name
  if (kind==='text' && layer.font.startsWith('Local')) layer.font='system-ui, sans-serif'
  if (kind==='stroke') {
    if (!Array.isArray(points) || points.length>2000 || !points.every(p=>Array.isArray(p) && p.length===2 && p.every(isNumber))) throw invalid()
    layer.points=points
  }
  if (!Array.isArray(keys) || keys.length>maxFrames || keys.some(k=>!Number.isInteger(k.frame) ||
    k.frame<1 || k.frame>maxFrames || ![k.x,k.y,k.angle,k.opacity,k.size].every(isNumber) || k.size<=0 || k.size>100)) throw invalid()
  layer.keys=keys
  return layer
}

export async function readProject(file,signal,asTemplate=false) {
  const size=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
  if (!size || size>4000000 || 4+size>file.size) throw invalid()
  let offset=4+size
  const meta=JSON.parse(await file.slice(4,offset).text())
  const template=meta.format==='Jeerovan Template 1'
  if (template && !asTemplate) throw new Error('Use Import template to add these layers.')
  if ((!template && meta.format!=='Jeerovan GIF 1') || !Array.isArray(meta.photos) || meta.photos.length>maxFrames ||
      (!template && !!meta.photos.length===!!meta.video) || !Array.isArray(meta.images) || meta.images.length>2400 ||
      !Array.isArray(meta.layers) || meta.layers.length>300 || !Array.isArray(meta.skipped) || !meta.skipped.every(isNumber)) throw invalid()
  function take(length,type) {
    if (!Number.isSafeInteger(length) || length<=0 || offset+length>file.size) throw invalid()
    const blob=file.slice(offset,offset+length,type)
    offset+=length
    return blob
  }
  let videoFile
  if (meta.video) {
    const {name,type,length}=meta.video
    if (!/^video\/[\w.+-]+$/i.test(type)) throw invalid()
    videoFile=new File([take(length,type)],name,{type})
  }
  const photos=[],assets=new Map()
  let pixels=0
  for (const [index,item] of [...meta.photos,...meta.images].entries()) {
    signal.throwIfAborted()
    const blob=take(item.length,'image/png')
    const photo=index<meta.photos.length
    if (asTemplate && photo) continue
    const header=new DataView(await blob.slice(0,24).arrayBuffer())
    const w=header.getUint32(16),h=header.getUint32(20)
    pixels+=w*h
    if (header.getUint32(0)!==0x89504e47 || !w || !h || Math.max(w,h)>maxSide || pixels>48000000) throw invalid()
    const {canvas}=await photoFrame(new File([blob],'frame.png',{type:blob.type}),signal)
    if (photo) {
      if (typeof item.name!=='string' || !Number.isInteger(item.delay) || item.delay<20 || item.delay>655350) throw invalid()
      if (item.timing && (!Array.isArray(item.timing) || !item.timing.length || item.timing.length>maxFrames ||
          item.timing.some(t=>!isNumber(t) || t<=0))) throw invalid()
      photos.push({canvas,name:item.name,delay:item.delay,timing:item.timing})
    } else {
      if (!Number.isSafeInteger(item.asset) || item.asset<0) throw invalid()
      if (item.delay!==undefined) {
        if (!isNumber(item.delay) || item.delay<=0) throw invalid()
        const image=assets.get(item.asset) || {frames:[],duration:0,width:w,height:h}
        if (!image.frames || image.frames.length>=maxFrames || image.width!==w || image.height!==h) throw invalid()
        image.duration+=item.delay
        image.frames.push({canvas,delay:item.delay})
        assets.set(item.asset,image)
      } else {
        if (assets.has(item.asset)) throw invalid()
        assets.set(item.asset,canvas)
      }
    }
  }
  if (offset!==file.size) throw invalid()
  const layers=meta.layers.map(l=>validateLayer(l,assets))
  if (asTemplate) {
    if (!layers.length) throw new Error('No layers found. Use Open project to edit the source media.')
    const count=Number.isInteger(meta.count) && meta.count>0 && meta.count<=maxFrames ? meta.count :
      Math.min(maxFrames,Math.max(30,meta.photos.length,...layers.map(l=>Math.max(l.first,l.last,...l.keys.map(k=>k.frame)))))
    const duration=isNumber(meta.duration) && meta.duration>0 ? meta.duration : count*100
    const dimensions=[meta.width,meta.height].every(n=>Number.isInteger(n) && n>0 && n<=maxSide)
    return {layers,assets,count,duration,width:dimensions ? meta.width : 480,height:dimensions ? meta.height : 480,
      format:template ? 'Jeerovan template' : 'Jeerovan project'}
  }
  for(const k of controls) if (typeof meta.controls[k]!=='string') throw invalid()
  return {photos,videoFile,restore(field,editor,skipped) {
    for(const k of controls) field(k).value=meta.controls[k]
    field('transparent').checked=!!meta.transparent
    for(const time of meta.skipped) skipped.add(time)
    for(const [id,canvas] of assets) editor.assets.set(id,canvas)
    editor.load(layers)
  }}
}
