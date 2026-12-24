import {panel,status} from '../data/view.js'
import {downloadFile} from './controls.js'

export function studio(root,key,content){
  root.classList.add('studio',key)
  const get=panel(root,key,`<link rel="stylesheet" href="/assets/css/studio.css">${content}
    <input type="file" data-open hidden><p role="status"></p>`)
  const note=get('[role=status]')
  const say=(text='',kind='')=>status(note,text,kind)
  const error=e=>say(e.message||'Could not complete this action.','error')
  const save=(name,data,type)=>downloadFile({name,blob:data instanceof Blob?data:new Blob([data],{type})},note)
  function open(accept,maxMB,read){
    const input=get('[data-open]')
    input.accept=accept
    get('[data-browse]').onclick=()=>input.click()
    input.onchange=async()=>{
      const file=input.files[0]
      if(!file) return
      input.value=''
      try{
        if(file.size>maxMB*1024*1024) throw Error('Choose a text file up to '+maxMB+' MB.')
        const text=await file.text()
        if(text.includes('\0')) throw Error('Choose a UTF-8 text file.')
        read(text.replace(/^\uFEFF/,''),file.name.replace(/\.[^.]+$/,''))
      }catch(e){error(e)}
    }
  }
  return {get,say,error,open,save}
}

export async function saveImage(save,name,format,svg){
  const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'})
  if(format==='svg') return save(name+'.svg',blob)
  const url=URL.createObjectURL(blob)
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    const canvas=document.createElement('canvas')
    const w=image.naturalWidth,h=image.naturalHeight
    if(!w||!h) throw Error('Could not determine image size. Try SVG.')
    const scale=Math.min(2,4096/Math.max(w,h))
    canvas.width=Math.max(1,Math.round(w*scale))
    canvas.height=Math.max(1,Math.round(h*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    const png=await new Promise(resolve=>canvas.toBlob(resolve))
    if(!png) throw Error('Could not create a PNG. Try SVG.')
    save(name+'.png',png)
  }finally{URL.revokeObjectURL(url)}
}
