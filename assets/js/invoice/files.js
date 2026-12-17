import {blank,item,kinds,prefixes,designs,taxes,currencies} from './model.mjs'
import {decodeArtwork,encode} from '../image/codec.js'
import {dominant} from '../colors/palette.js'

const key='jeerovan.billing.v1'
export const documentFormat='Jeerovan document 1',backupFormat='Jeerovan billing library 1'
export const limits={description:600,notes:2400,terms:1800,bank:800,sellerInfo:600,buyerInfo:600,
  ship:600,number:48,seller:120,buyer:120,footer:140,watermark:36,taxName:32,unit:16,link:500}
const enums={kind:Object.keys(kinds),template:designs,tax:Object.keys(taxes),currency:currencies,
  font:['Sans','Serif','Mono'],paper:['A4','Letter','80 mm'],words:['Yes','No'],qr:['None','UPI','Payment link'],
  pricing:['Exclusive','Inclusive'],round:['Exact','Whole'],discountMode:['%','fixed'],
  dateStyle:['DD MMM YYYY','DD/MM/YYYY','MM/DD/YYYY','YYYY-MM-DD']}
export const choices=k=>enums[k]
const invalid=()=>new Error('Invalid billing file. Open a document or backup saved by this tool.')
function clean(data,shape) {
  if (!data || typeof data!=='object' || Array.isArray(data)) throw invalid()
  for (const k of Object.keys(shape)) {
    const v=data[k]
    if (k==='items') {
      // Even the most compact layout fits fewer than 4,000 rows on 100 pages.
      if (!Array.isArray(v) || !v.length || v.length>4000) throw invalid()
      shape.items=v.map(line=>clean(line,item()))
    } else {
      if (typeof v!=='string') throw invalid()
      if ((k==='logo' || k==='signature') && v) {
        if (v.length>1500000 || !/^data:image\/png;base64,[\w+/]+=*$/.test(v)) throw invalid()
        const prefix=atob(v.split(',')[1].slice(0,32))
        const header=new DataView(Uint8Array.from(prefix,c=>c.charCodeAt(0)).buffer)
        if (header.byteLength<24 || header.getUint32(0)!==0x89504e47 || Math.max(header.getUint32(16),header.getUint32(20))>800) throw invalid()
      } else if (v.length>(limits[k] || 120) || enums[k] && !enums[k].includes(v) ||
        k==='accent' && !/^#[\da-f]{6}$/i.test(v) ||
        (k==='date' || k==='due') && v && (!/^\d{4}-\d\d-\d\d$/.test(v) || new Date(v).toISOString().slice(0,10)!==v)) throw invalid()
      shape[k]=v
    }
  }
  return shape
}

export function readLibrary() {
  const data=localStorage.getItem(key)
  return data ? parse(JSON.parse(data),true) : []
}
export function storeLibrary(records) {
  try {
    if (records.length) localStorage.setItem(key,JSON.stringify({format:backupFormat,records}))
    else localStorage.removeItem(key)
  } catch { throw new Error('Browser storage unavailable or full. Save an editable file instead.') }
}
export function parse(data,backup=false) {
  if (backup && data?.format===backupFormat && Array.isArray(data.records)) return data.records.map(d=>clean(d,blank()))
  if (!backup && data?.format===documentFormat) return clean(data.document,blank())
  throw invalid()
}
export function json(content,backup=false) {
  const data=backup ? {format:backupFormat,records:content} : {format:documentFormat,document:content}
  return new Blob([JSON.stringify(data)],{type:'application/json'})
}
export function nextNumber(kind,used) {
  const prefix=prefixes[kind]+'-'
  let n=0
  for(const entry of used) {
    const id=entry.number
    if (id.startsWith(prefix) && /^\d{1,10}$/.test(id.slice(prefix.length))) n=Math.max(n,Number(id.slice(prefix.length)))
  }
  return prefix+String(n+1).padStart(3,'0')
}
export async function artwork(file,signal) {
  const image=await decodeArtwork(file,signal)
  try {
    signal.throwIfAborted()
    const canvas=document.createElement('canvas')
    const factor=Math.min(1,800/image.width,500/image.height)
    canvas.width=Math.max(1,Math.round(image.width*factor))
    canvas.height=Math.max(1,Math.round(image.height*factor))
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    const url=canvas.toDataURL()
    if (url.length>1500000) throw new Error('Use a smaller image.')
    return url
  } finally { image.close?.() }
}
export async function imageFor(url) {
  const image=new Image()
  image.src=url
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=image.naturalWidth
  canvas.height=image.naturalHeight
  canvas.getContext('2d').drawImage(image,0,0)
  return canvas
}
export function swatches(logo) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=80
  const ctx=canvas.getContext('2d')
  ctx.drawImage(logo,0,0,80,80)
  const pixels=ctx.getImageData(0,0,80,80).data
  const opaque=[]
  for (let i=0;i<pixels.length;i+=4) if (pixels[i+3]>150) opaque.push(...pixels.subarray(i,i+4))
  return dominant(opaque)
}
export async function signatureFile(canvas) {
  const blob=await encode(canvas,'image/png')
  return new File([blob],'signature.png',{type:blob.type})
}
