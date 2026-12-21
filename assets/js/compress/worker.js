const progress=text=>postMessage({progress:text})
const mime='application/pdf'

// Only change simple 8-bit images. Keep masks, palette data, colour profiles,
// custom decode arrays and unsupported filters exactly as supplied.
function eligible(stream,key) {
  const {dict,contents}=stream
  const value=k=>dict.lookup(key(k))?.toString()
  if(value('Subtype')!=='/Image'||value('BitsPerComponent')!=='8'||contents.length<1024) return
  if(['SMask','Mask','ImageMask','Decode','DecodeParms','SMaskInData','Alternates','F'].some(k=>dict.has(key(k)))) return
  const filter=value('Filter'),color=value('ColorSpace')
  if(color!=='/DeviceRGB'&&color!=='/DeviceGray') return
  if(filter && !['/FlateDecode','/DCTDecode'].includes(filter)) return
  const w=Number(value('Width')),h=Number(value('Height'))
  if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<1||Math.max(w,h)>16384||w*h>32000000) return
  return {w,h,color,filter}
}

async function decode(image,lib) {
  const {stream,w,h,filter,color}=image
  if(filter==='/DCTDecode') {
    const bitmap=await createImageBitmap(new Blob([stream.contents],{type:'image/jpeg'}),{imageOrientation:'none'})
    if(bitmap.width===w&&bitmap.height===h) return bitmap
    bitmap.close()
    return
  }
  const stride=color==='/DeviceRGB'?3:1
  const data=filter?lib.decodePDFRawStream(stream).decode():stream.contents
  if(data.length!==w*h*stride) return
  const canvas=new OffscreenCanvas(w,h)
  const ctx=canvas.getContext('2d')
  for(let y=0;y<h;y+=80) {
    const line=ctx.createImageData(w,Math.min(80,h-y))
    const rgba=line.data
    for(let i=0,j=y*w*stride;i<rgba.length;i+=4,j+=stride) {
      rgba[i]=data[j];rgba[i+1]=data[stride===1?j:j+1];rgba[i+2]=data[j+stride-1];rgba[i+3]=255
    }
    ctx.putImageData(line,0,y)
  }
  return canvas
}

async function recompress(image,lib,quality,ratio,gray) {
  const {w,h,stream}=image
  const scale=Math.min(ratio,Math.sqrt(16000000/(w*h)))
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
  const bitmap=await decode(image,lib)
  if(!bitmap) return
  const canvas=new OffscreenCanvas(width,height)
  try {
    const ctx=canvas.getContext('2d',{alpha:false})
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(bitmap,0,0,width,height)
    if(gray) {
      for(let y=0;y<height;y+=100) {
        const line=ctx.getImageData(0,y,width,Math.min(100,height-y))
        const pixels=line.data
        for(let i=0;i<pixels.length;i+=4) {
          const v=.299*pixels[i]+.587*pixels[i+1]+.114*pixels[i+2]
          pixels[i]=pixels[i+1]=pixels[i+2]=v
        }
        ctx.putImageData(line,0,y)
      }
    }
    const blob=await canvas.convertToBlob({type:'image/jpeg',quality})
    if(blob.type!=='image/jpeg'||blob.size>=stream.contents.length) return
    const dict=stream.dict.clone()
    const name=lib.PDFName.of
    dict.set(name('Filter'),name('DCTDecode'))
    dict.set(name('ColorSpace'),name('DeviceRGB'))
    dict.set(name('Width'),lib.PDFNumber.of(width))
    dict.set(name('Height'),lib.PDFNumber.of(height))
    return lib.PDFRawStream.of(dict,new Uint8Array(await blob.arrayBuffer()))
  } finally {
    canvas.width=0
    if(bitmap.close) bitmap.close()
    else bitmap.width=0
  }
}

async function compress(file,{mode,limit,gray}) {
  const lib=await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  const pdf=await lib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false})
  const save=async()=>new Blob([await pdf.save({useObjectStreams:true,updateFieldAppearances:false})],{type:mime})
  let best={blob:file,label:'',images:0}
  if(limit && file.size<=limit) return best
  const initial=await save()
  if(initial.size<file.size) best={blob:initial,label:'Lossless optimization.',images:0}
  if(mode==='lossless'||limit&&best.blob.size<=limit) return best
  const objects=pdf.context.enumerateIndirectObjects()
  // A separate mask stream can look like an ordinary grayscale photo.
  const masks=new Set()
  for(const [,stream] of objects) {
    if(!(stream instanceof lib.PDFRawStream)) continue
    for(const key of ['SMask','Mask']) {
      const mask=stream.dict.lookup(lib.PDFName.of(key))
      if(mask instanceof lib.PDFRawStream) masks.add(mask)
    }
  }
  const images=[]
  for(const [ref,stream] of objects) {
    if(!(stream instanceof lib.PDFRawStream)||masks.has(stream)) continue
    const info=eligible(stream,lib.PDFName.of)
    if(info) images.push({ref,stream,...info})
  }
  if(!images.length) return best
  const plans=[[.91,1],[.78,1],[.68,.85],[.56,.69],[.46,.53],[.40,.38],[.34,.26]]
  const from={high:0,balanced:1,small:4}[mode]
  for(const [q,ratio] of plans.slice(from,limit?undefined:from+1)) {
    let changed=0
    for(const [i,image] of images.entries()) {
      progress('Image '+(i+1)+' of '+images.length+' · quality '+Math.round(q*100)+'%')
      let output
      try {output=await recompress(image,lib,q,ratio,gray)}
      catch { /* Keep the original object if the browser cannot decode this image. */ }
      pdf.context.assign(image.ref,output||image.stream)
      if(output) changed++
    }
    if(!changed) continue
    const blob=await save()
    if(blob.size<best.blob.size) best={blob,images:changed,label:'JPEG quality '+Math.round(q*100)+'%.'}
    if(limit&&best.blob.size<=limit) break
  }
  return best
}

self.onmessage=async({data})=>{
  try {postMessage({result:await compress(data.file,data.config)})}
  catch(e) {postMessage({error:e.message||'PDF compression failed.'})}
}
