import {detect,decode} from '../image/codec.js'

const canvas=(w,h)=>{
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  return c
}

// Keep one downsized, metadata-free source for subsequent crops. Only rendered
// pixels within the selected shape are embedded in application documents.
export async function preparePhoto(file,signal) {
  await detect(file)
  signal.throwIfAborted()
  const image=await decode(file,signal)
  try {
    signal.throwIfAborted()
    for(const bound of [1000,720,512]) {
      const scale=Math.min(1,bound/Math.max(image.width,image.height))
      const c=canvas(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)))
      const ctx=c.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,c.width,c.height)
      ctx.drawImage(image,0,0,c.width,c.height)
      const data=c.toDataURL('image/jpeg',.86)
      if(data.length<=320000 && data.startsWith('data:image/jpeg;base64,')) {
        return {data,show:true,shape:'circle',side:'right',size:72,zoom:1,x:50,y:50}
      }
    }
    throw Error('Try a smaller portrait.')
  } finally {image.close?.()}
}

export async function loadPhoto(data,signal) {
  signal.throwIfAborted()
  const image=new Image()
  image.src=data
  try {await image.decode()} catch {throw Error('The saved portrait could not be opened.')}
  signal.throwIfAborted()
  if(!image.width || !image.height || Math.max(image.width,image.height)>1000)
    throw Error('Invalid saved portrait dimensions.')
  return image
}

export function cropBox(image,photo) {
  const edge=Math.min(image.width,image.height)/photo.zoom
  return {edge,dx:image.width-edge,dy:image.height-edge}
}

export function cropPhoto(image,photo,target=canvas(400,400)) {
  const {edge,dx,dy}=cropBox(image,photo)
  const size=target.width,ctx=target.getContext('2d')
  ctx.save()
  ctx.fillStyle='white'
  ctx.fillRect(0,0,size,size)
  ctx.beginPath()
  if(photo.shape==='circle') ctx.arc(size/2,size/2,size/2,0,Math.PI*2)
  else if(photo.shape==='rounded') ctx.roundRect(0,0,size,size,size*.15)
  else ctx.rect(0,0,size,size)
  ctx.clip()
  ctx.drawImage(image,dx*photo.x/100,dy*photo.y/100,edge,edge,0,0,size,size)
  ctx.restore()
  return target
}

export function jpegBytes(crop) {
  const data=atob(crop.toDataURL('image/jpeg',.90).split(',')[1])
  return Uint8Array.from(data,c=>c.charCodeAt(0))
}

export function photoControls(get,source,update) {
  const crop=get('crop')
  const fields=['show','shape','side','size','zoom','x','y']
  let drag=null
  function draw() {
    const {photo,image}=source()
    get('photo-tools').hidden=!photo
    get('photo-add').textContent=photo?'Replace photo':'Add photo'
    get('pdf-clean').hidden=!photo?.show
    if(!photo) {
      crop.getContext('2d').clearRect(0,0,crop.width,crop.height)
      return
    }
    const {dx,dy}=cropBox(image,photo)
    get('photo-x').disabled=dx===0
    get('photo-y').disabled=dy===0
    for(const key of fields) {
      const el=get('photo-'+key)
      if(key==='show') el.checked=photo.show
      else el.value=photo[key]
    }
    get('portrait-label').textContent=photo.size+' pt · '+Math.round(photo.zoom*100)+'% zoom'
    cropPhoto(image,photo,crop)
  }
  for(const key of fields) {
    const el=get('photo-'+key)
    el.oninput=()=>{
      const {photo}=source()
      const value=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value
      update({...photo,[key]:value},el.type==='range'?el:null)
    }
  }
  get('photo-remove').onclick=()=>update(null)
  get('photo-reset').onclick=()=>update({...source().photo,x:50,y:50,zoom:1})
  crop.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return
    const {photo,image}=source()
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,photo,...cropBox(image,photo)}
    crop.setPointerCapture(e.pointerId)
  }
  crop.onpointermove=e=>{
    if(drag?.id!==e.pointerId) return
    const scale=drag.edge*100/crop.getBoundingClientRect().width
    const clamp=n=>Math.round(Math.max(0,Math.min(100,n)))
    const {dx,dy,photo}=drag
    const x=dx?clamp(photo.x-(e.clientX-drag.x)*scale/dx):photo.x
    const y=dy?clamp(photo.y-(e.clientY-drag.y)*scale/dy):photo.y
    update({...photo,x,y},drag)
  }
  crop.onlostpointercapture=()=>{drag=null}
  return draw
}
