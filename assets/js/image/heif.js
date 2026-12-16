// Inspect the container without decoding its Exif, pixels or auxiliary metadata.
// One photo can have many image items (tiles, a preview and a gain map).
const invalid = () => { throw new Error('Choose a complete, single still HEIC or HEIF photo.') }

export function inspectHeif(buffer) {
  const view = new DataView(buffer)
  const code = pos => String.fromCharCode(...new Uint8Array(buffer,pos,4))
  function boxes(start,end) {
    const result = []
    while (start<end) {
      if (end-start<8 || result.length>=8192) invalid()
      let size = view.getUint32(start)
      const type = code(start+4)
      let body = start+8
      if (size===1) {
        if (end-body<8) invalid()
        size = Number(view.getBigUint64(body))
        body+=8
      } else if (!size) size=end-start
      if (size<body-start || size>end-start) invalid()
      result.push({type,body,end:start+size})
      start+=size
    }
    return result
  }
  const top=boxes(0,buffer.byteLength)
  const ftyp=top[0]
  if (ftyp?.type!=='ftyp' || ftyp.end-ftyp.body<8 || (ftyp.end-ftyp.body)%4 || ftyp.end>4096) invalid()
  const brands=[code(ftyp.body)]
  for (let p=ftyp.body+8;p<ftyp.end;p+=4) brands.push(code(p))
  if (top.some(b=>['moov','moof'].includes(b.type)) ||
      brands.some(b=>['msf1','hevc','hevx','hevm','hevs','avis','avif'].includes(b))) invalid()
  const heic=brands.some(b=>['heic','heix','heim','heis'].includes(b))
  if (!heic && !brands.includes('mif1')) invalid()

  function one(list,type,min) {
    const matches=list.filter(b=>b.type===type)
    if (matches.length!==1 || matches[0].end-matches[0].body<min) invalid()
    return matches[0]
  }
  const meta=one(top,'meta',4)
  const children=boxes(meta.body+4,meta.end)
  const primary=one(children,'pitm',6)
  const info=one(children,'iinf',6)
  const number=(pos,wide)=>wide?view.getUint32(pos):view.getUint16(pos)
  function wide(box) {
    const version=view.getUint8(box.body)
    if (version>1 || (version===1 && box.end-box.body<8)) invalid()
    return version===1
  }
  const id=number(primary.body+4,wide(primary))
  const count=number(info.body+4,wide(info))
  const items=boxes(info.body+(wide(info)?8:6),info.end)
  if (!count || items.length!==count) invalid()
  const pictures=new Set()
  for (const item of items) {
    if (item.end===item.body) invalid()
    const v=view.getUint8(item.body)
    if (item.type!=='infe' || (v!==2 && v!==3) || item.end-item.body<(v===2?12:14)) invalid()
    const type=code(item.body+(v===2?8:10))
    if (['Exif','mime','uri '].includes(type)) continue
    if (!['hvc1','grid','iden','iovl','jpeg','unci','tmap'].includes(type)) invalid()
    const itemId=number(item.body+4,v===3)
    if (pictures.has(itemId)) invalid()
    pictures.add(itemId)
  }
  if (!pictures.has(id)) invalid()

  // Follow dependencies from the primary image only. Unrelated photos are never discarded.
  const links=new Map()
  function add(parent,child) {
    if (!links.has(parent)) links.set(parent,[])
    links.get(parent).push(child)
  }
  for (const refs of children.filter(b=>b.type==='iref')) {
    if (refs.end-refs.body<4) invalid()
    const long=wide(refs)
    const step=long?4:2
    for (const ref of boxes(refs.body+4,refs.end)) {
      if (!['dimg','thmb','auxl'].includes(ref.type)) continue
      const from=number(ref.body,long)
      const n=view.getUint16(ref.body+step)
      if (ref.body+step+2+n*step!==ref.end) invalid()
      for (let p=ref.body+step+2;p<ref.end;p+=step) {
        const to=number(p,long)
        if (ref.type==='dimg') add(from,to)
        else add(to,from)
      }
    }
  }
  const pending=[id]
  while (pending.length) {
    const next=pending.pop()
    if (pictures.delete(next)) pending.push(...(links.get(next)||[]))
  }
  if (pictures.size) invalid()
  return heic?'image/heic':'image/heif'
}

export async function decodeHeif(blob,signal) {
  signal?.throwIfAborted()
  const buffer=await blob.arrayBuffer()
  signal?.throwIfAborted()
  const worker=new Worker(new URL('./heif-worker.js',import.meta.url),{type:'module'})
  let timer,abort
  try {
    const pixels=await new Promise((resolve,reject)=>{
      const failed=()=>reject(new Error('The local HEIC decoder could not load. Reload or choose a JPEG or PNG copy.'))
      abort=()=>reject(signal.reason)
      signal?.addEventListener('abort',abort,{once:true})
      worker.onerror=failed
      worker.onmessageerror=failed
      worker.onmessage=({data})=>data.error ? reject(new Error(data.error)) : resolve(data.pixels)
      timer=setTimeout(failed,45000)
      worker.postMessage(buffer,[buffer])
    })
    if (globalThis.createImageBitmap) {
      try { return await createImageBitmap(pixels) } catch { /* Fall back to a canvas. */ }
    }
    const canvas=document.createElement('canvas')
    canvas.width=pixels.width
    canvas.height=pixels.height
    canvas.getContext('2d').putImageData(pixels,0,0)
    canvas.close=()=>{ canvas.width=0 }
    return canvas
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
    worker.terminate()
  }
}
