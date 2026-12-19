import {initialSize} from './codec.js'

export function surface({width,height}) {
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  if(!canvas.getContext('2d')) throw Error('Not enough memory to edit this image.')
  return canvas
}

// Keep masks in source coordinates so rotating or reframing never re-runs AI.
export function subjectMask(image,{alpha,width,height},turns) {
  if(!alpha.some(n=>n>100)) throw Error('No clear subject found. Try the other model or a different photo.')
  const small=surface({width,height})
  const ctx=small.getContext('2d')
  const pixels=ctx.createImageData(width,height)
  for(let i=0;i<alpha.length;i++) pixels.data[4*i+3]=alpha[i]
  ctx.putImageData(pixels,0,0)
  const ratio=Math.min(1,1400/Math.max(image.width,image.height))
  const w=Math.max(1,Math.round(image.width*ratio)),h=Math.max(1,Math.round(image.height*ratio))
  const mask=surface({width:w,height:h})
  const m=mask.getContext('2d')
  m.translate(w/2,h/2)
  m.rotate(-turns*Math.PI/2)
  const x=turns%2?h:w,y=turns%2?w:h
  m.drawImage(small,-x/2,-y/2,x,y)
  m.resetTransform()
  small.width=0
  return mask
}

// Two sliding sums keep the cost independent of the blur radius.
// This also works on Safari canvases without Canvas2D.filter.
export function smooth(values,w,h,radius,temp) {
  function pass(source,target,length,lines,step,stride) {
    const span=radius*2+1
    for(let line=0;line<lines;line++) {
      const start=line*stride
      let sum=0
      for(let i=-radius;i<=radius;i++) sum+=source[start+Math.max(0,Math.min(i,length-1))*step]
      for(let i=0;i<length;i++) {
        target[start+i*step]=sum/span
        sum+=source[start+Math.min(i+radius+1,length-1)*step]-source[start+Math.max(0,i-radius)*step]
      }
    }
  }
  pass(values,temp,w,h,1,w)
  pass(temp,values,h,w,w,1)
}

function blurred(image,amount,shadow=false) {
  const scale=Math.min(1,512/Math.max(image.width,image.height))
  const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale))
  const layer=surface({width,height})
  const ctx=layer.getContext('2d')
  ctx.drawImage(image,0,0,width,height)
  const pixels=ctx.getImageData(0,0,width,height)
  const values=new Float32Array(width*height),temp=new Float32Array(values.length)
  const r=Math.max(1,Math.round(Math.max(width,height)*amount/1000))
  for(let c=shadow?3:0;c<4;c++) {
    for(let i=0;i<values.length;i++) values[i]=pixels.data[i*4+c]
    for(let pass=0;pass<3;pass++) smooth(values,width,height,r,temp)
    for(let i=0;i<values.length;i++) pixels.data[i*4+c]=shadow?values[i]*.4:values[i]
  }
  ctx.putImageData(pixels,0,0)
  if(shadow) {
    ctx.globalCompositeOperation='source-in'
    ctx.fillStyle='#000'
    ctx.fillRect(0,0,width,height)
  }
  return layer
}

function backdrop(ctx,image,style) {
  const {width,height}=ctx.canvas
  if(style.shadow) {
    const layer=blurred(ctx.canvas,12,true)
    const shift=Math.max(width,height)*.018
    const angle=style.turns*Math.PI/2
    ctx.drawImage(layer,shift*Math.sin(angle),shift*Math.cos(angle),width,height)
    layer.width=0
  }
  if(style.type==='transparent') return
  if(style.type==='blur') {
    const layer=blurred(image,style.blur)
    ctx.drawImage(layer,0,0,width,height)
    layer.width=0
    return
  }
  const w=style.turns%2?height:width,h=style.turns%2?width:height
  ctx.translate(width/2,height/2)
  ctx.rotate(-style.turns*Math.PI/2)
  if(style.type==='photo') {
    const picture=style.picture
    if(!picture) return
    const scale=Math.max(w/picture.width,h/picture.height)
    const x=picture.width*scale,y=picture.height*scale
    ctx.drawImage(picture,-x/2,-y/2,x,y)
  } else {
    ctx.fillStyle=style.color
    if(style.type==='gradient') {
      const gradient=ctx.createLinearGradient(0,-h/2,0,h/2)
      gradient.addColorStop(0,style.color)
      gradient.addColorStop(1,style.end)
      ctx.fillStyle=gradient
    }
    ctx.fillRect(-w/2,-h/2,w,h)
  }
}

export function compose(image,mask,size=initialSize(image),style) {
  const canvas=surface(size)
  const ctx=canvas.getContext('2d')
  const {width,height}=canvas
  ctx.save()
  ctx.drawImage(image,0,0,width,height)
  ctx.globalCompositeOperation='destination-in'
  ctx.drawImage(mask,0,0,width,height)
  if(style) {
    ctx.globalCompositeOperation='destination-over'
    backdrop(ctx,image,style)
  }
  ctx.restore()
  return canvas
}
