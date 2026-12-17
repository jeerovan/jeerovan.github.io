import {decodeArtwork} from '../image/codec.js'
import {point} from './ink.js'

export function paperPhoto(root,change) {
  const source=root.querySelector('#sign-paper')
  const rect=root.querySelector('.sign-selection')
  const level=root.querySelector('#sign-level')
  const reset=root.querySelector('#sign-uncrop')
  const ctx=source.getContext('2d',{willReadFrequently:true})
  const clean=document.createElement('canvas')
  let loaded=false,area,drag
  function highlight(box) {
    rect.hidden=!box
    if (!box) return
    const percent=(v,n)=>100*v/n+'%'
    Object.assign(rect.style,{left:percent(box.x,source.width),top:percent(box.y,source.height),
      width:percent(box.w,source.width),height:percent(box.h,source.height)})
  }
  function select(box) {
    drag=null
    area=box
    reset.disabled=!box
    highlight(area)
    change()
  }
  source.onpointerdown=e=>{
    if (e.button!==0 || !e.isPrimary) return
    source.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,start:point(source,e)}
  }
  function selection(e) {
    const [x,y]=drag.start,[u,v]=point(source,e)
    return {x:Math.min(x,u),y:Math.min(y,v),w:Math.abs(u-x),h:Math.abs(v-y)}
  }
  source.onpointermove=e=>{ if (drag?.id===e.pointerId) highlight(selection(e)) }
  source.onpointerup=e=>{
    if (drag?.id!==e.pointerId) return
    const box=selection(e)
    select(box.w>=4 && box.h>=4 ? box : area)
  }
  function cancel() {
    drag=null
    highlight(area)
  }
  source.onpointercancel=source.onlostpointercapture=cancel
  reset.onclick=()=>select(null)
  level.oninput=change
  root.querySelector('#sign-rotate').onclick=()=>{
    const {width,height}=source
    const temp=document.createElement('canvas')
    temp.width=width
    temp.height=height
    temp.getContext('2d').drawImage(source,0,0)
    source.width=height
    source.height=width
    ctx.save()
    ctx.translate(height,0)
    ctx.rotate(Math.PI/2)
    ctx.drawImage(temp,0,0)
    ctx.restore()
    select(area && {x:height-area.y-area.h,y:area.x,w:area.h,h:area.w})
  }
  return {
    cancel,
    async load(file,signal) {
      const image=await decodeArtwork(file,signal)
      try {
        signal.throwIfAborted()
        const scale=Math.min(1,1800/Math.max(image.width,image.height))
        source.width=Math.max(1,Math.round(image.width*scale))
        source.height=Math.max(1,Math.round(image.height*scale))
        ctx.drawImage(image,0,0,source.width,source.height)
        loaded=true
        level.value=level.defaultValue
        select(null)
      } finally { image.close?.() }
    },
    clear(){
      source.width=clean.width=1
      loaded=false
      select(null)
    },
    render(ink) {
      if (!loaded) return null
      const {x,y,w,h}=area || {x:0,y:0,w:source.width,h:source.height}
      const pixels=ctx.getImageData(x,y,w,h)
      const data=pixels.data
      const color=parseInt(ink.slice(1),16)
      const threshold=255-Number(level.value)
      for(let i=0;i<data.length;i+=4) {
        const light=.299*data[i]+.587*data[i+1]+.114*data[i+2]
        // Feather the cutoff so thin strokes retain their anti-aliased edges.
        data[i+3]*=Math.min(1,Math.max(0,(threshold-light)/64))
        data[i]=color>>16
        data[i+1]=(color>>8)&255
        data[i+2]=color&255
      }
      clean.width=w
      clean.height=h
      clean.getContext('2d',{willReadFrequently:true}).putImageData(pixels,0,0)
      return clean
    }
  }
}
