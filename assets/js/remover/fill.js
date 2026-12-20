import {canvas} from '../shared/photo-tool.js'
import {withWorker} from '../shared/local.js'
import {ort} from '../shared/ort-files.mjs'
import {cropFor} from './model.mjs'

export const files=[...ort,['model',62074990,'cab19978adc306622fe37ef60d4a52103b99c98141d499c2a2366a7ed1255dbe',
  'https://huggingface.co/g-ronimo/lama/resolve/7be723c92809c3b52f1bc11c1c403081b5243656/lama_512_int8.onnx']]

export function bounds(mask) {
  const {width,height}=mask
  const ctx=mask.getContext('2d')
  let minX=width,minY=height,maxX=-1,maxY=-1
  for(let y=0;y<height;y+=256) {
    const pixels=ctx.getImageData(0,y,width,Math.min(256,height-y)).data
    for(let i=3;i<pixels.length;i+=4) if(pixels[i]) {
      const x=(i>>2)%width,row=y+Math.floor((i>>2)/width)
      minX=Math.min(minX,x)
      minY=Math.min(minY,row)
      maxX=Math.max(maxX,x)
      maxY=Math.max(maxY,row)
    }
  }
  if(maxX<0) throw Error('Paint over an object first.')
  return {x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1}
}

// Mirror edges in the model input when a wide or tall selection extends
// past one side of the picture. Never stretch the scene to a square.
function patch(source,{x,y,size},opaque) {
  const {width,height}=source
  const ctx=canvas(512,512).getContext('2d')
  if(opaque) {
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,512,512)
  }
  ctx.imageSmoothingQuality='high'
  ctx.scale(512/size,512/size)
  ctx.translate(-x,-y)
  for(let j=Math.floor(y/height);j<Math.ceil((y+size)/height);j++) {
    for(let i=Math.floor(x/width);i<Math.ceil((x+size)/width);i++) {
      ctx.save()
      ctx.translate((i+(i&1))*width,(j+(j&1))*height)
      ctx.scale(i&1?-1:1,j&1?-1:1)
      ctx.drawImage(source,0,0)
      ctx.restore()
    }
  }
  return ctx.getImageData(0,0,512,512).data
}

export async function fill(surface,mask,tool,signal) {
  const area=bounds(mask)
  const crop=cropFor(surface.width,surface.height,area)
  const assets=await tool.load(signal)
  tool.report('Rebuilding the selected area…')
  const rgb=patch(surface,crop,true),alpha=patch(mask,crop,false)
  const {pixels}=await withWorker(new URL('./worker.js',import.meta.url),signal,
    send=>send({assets,rgb,mask:alpha},[...Object.values(assets),rgb.buffer,alpha.buffer]))
  signal.throwIfAborted()
  const generated=canvas(512,512)
  generated.getContext('2d').putImageData(new ImageData(pixels,512,512),0,0)
  const {x,y,width,height}=area
  const output=canvas(width,height),ctx=output.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(generated,crop.x-x,crop.y-y,crop.size,crop.size)
  ctx.globalCompositeOperation='destination-in'
  ctx.drawImage(mask,-x,-y)
  const target=surface.getContext('2d')
  const before=target.getImageData(x,y,width,height)
  target.drawImage(output,x,y)
  return {x,y,before}
}
