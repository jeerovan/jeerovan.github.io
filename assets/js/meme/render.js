import {textLayout} from '../image/text-renderer.js'
import {renderLayers,atFrame} from '../gif/art.js'
import {grid} from './catalog.js'
import {scene} from './scenes.js'

const meter=document.createElement('canvas').getContext('2d')
const splitter=globalThis.Intl?.Segmenter && new Intl.Segmenter(undefined,{granularity:'grapheme'})
export const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
export const filters={None:'none',Mono:'grayscale(1)',Vintage:'sepia(.8)',Vivid:'saturate(2)',Fried:'contrast(2.4) saturate(4)',Invert:'invert(1)'}
const cache=new Map()

function wrap(text,available) {
  const lines=[]
  for(const row of text.split('\n')) {
    let line=''
    for(const word of row.split(/(\s+)/u)) {
      if (meter.measureText(line+word).width<=available) {line+=word;continue}
      if (line.trim()) lines.push(line.trimEnd())
      line=''
      if (!word.trim()) continue
      if (meter.measureText(word).width<=available) {line=word;continue}
      const chars=splitter ? Array.from(splitter.segment(word),p=>p.segment) : Array.from(word)
      for(const char of chars) {
        if (line && meter.measureText(line+char).width>available) {lines.push(line);line=''}
        line+=char
      }
    }
    lines.push(line.trimEnd())
  }
  return lines.join('\n')
}

export function resetMetrics(){cache.clear()}
export function fitted(l,w,h) {
  if (!l.text.trim()) return l
  const text=l.upper?l.text.toUpperCase():l.text
  if (!l.fit) return {...l,text}
  const key=JSON.stringify([w,h,text,l.x,l.y,l.width,l.height,l.angle,l.font,l.weight,l.italic,l.size,l.tracking,l.leading,
    l.curve,l.arcRadius,l.background,l.padding,l.outline,l.outlineWidth,l.shadow,l.blur,l.shadowX,l.shadowY,l.effect,l.amount])
  if (cache.has(key)) return {...l,...cache.get(key)}
  const width=Math.max(1,w*Math.min(l.width,2*l.x,200-2*l.x)/100)
  const height=Math.max(1,h*Math.min(l.height,2*l.y,200-2*l.y)/100)
  const edge=Math.min(w,h)
  const angle=l.angle*Math.PI/180
  const sin=Math.abs(Math.sin(angle)),cos=Math.abs(Math.cos(angle))
  const extra=6+(l.outline?l.outlineWidth:0)+(l.shadow?l.blur+Math.max(Math.abs(l.shadowX),Math.abs(l.shadowY)):0)
  const zoom=l.effect==='pop'?1+l.amount*.0028:1
  let low=0,high=l.size*edge,wrapped=text
  meter.save()
  meter.font=`${l.italic?'italic ':''}${l.weight} 100px ${l.font}`
  if ('letterSpacing' in meter) meter.letterSpacing=(l.tracking || 0)+'px'
  const sizes=new Map()
  for(let i=0;i<13;i++) {
    const size=(low+high)/2, ratio=size/100*zoom
    const span=Math.max(1,Math.min(width/(cos || .00001),height/(sin || .00001))/ratio-2*(extra+(l.background?l.padding:0)))
    const str=l.curve==='straight'?wrap(text,span):text
    let box=sizes.get(str)
    if (!box) {
      box=textLayout(meter,{...l,text:str},100)
      sizes.set(str,box)
    }
    const a=(box.w+extra*2)*ratio,b=(box.h+extra*2)*ratio
    if (a*cos+b*sin<=width && b*cos+a*sin<=height) {low=size;wrapped=str}
    else high=size
  }
  meter.restore()
  const result={text:wrapped,size:Math.max(1,low)/edge,tiny:low<Math.min(12,edge*.018)}
  if(cache.size>250) cache.clear()
  cache.set(key,result)
  return {...l,...result}
}

export function framesFor(s) {
  const count=s.animated?clamp(Math.round(s.duration*s.fps),2,240):1
  return Array.from({length:count},(_,i)=>({start:i*s.duration*1000/count,delay:s.duration*1000/count}))
}
export function frameAt(asset,p,ms) {
  if(!asset.frames) return asset
  const from=Math.min(p.start*1000,asset.duration-1)
  const to=p.end>p.start ? Math.min(p.end*1000,asset.duration):asset.duration
  const length=Math.max(1,to-from)
  let time=Math.max(0,ms-p.offset*1000)*p.speed
  const cycle=p.direction==='Boomerang'?2*length:length
  time=p.loop?time%cycle:Math.min(time,cycle-.01)
  if(p.direction==='Reverse' || time>=length) time=cycle-time-.01
  time=from+Math.max(0,time)
  for(const {canvas,delay} of asset.frames) {
    if(time<delay) return canvas
    time-=delay
  }
  return asset.frames.at(-1).canvas
}
function panelImage(ctx,p,asset,x,y,w,h,time) {
  if (p.id==='blank') return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x,y,w,h)
  ctx.clip()
  ctx.translate(x+w/2+p.x*w/100,y+h/2+p.y*h/100)
  ctx.rotate(p.rotate*Math.PI/180)
  if(p.flip) ctx.scale(-1,1)
  if(p.rotate%180) [w,h]=[h,w]
  ctx.filter=filters[p.filter]
  const zoom=p.zoom/100
  if (asset) {
    const img=frameAt(asset,p,time)
    const scale=(p.fit==='Fill'?Math.max:Math.min)(w/img.width,h/img.height)*zoom
    const draw=source=>ctx.drawImage(source,-img.width*scale/2,-img.height*scale/2,img.width*scale,img.height*scale)
    draw(img)
    if(asset.frames && p.transition==='Dissolve') {
      const span=Math.min(200,asset.duration/asset.frames.length/p.speed*.8)
      const next=frameAt(asset,p,time+span)
      if(next!==img) {
        let blend=0
        for(let i=1;i<=8;i++) if(frameAt(asset,p,time+span*i/8)===next) blend+=1/8
        ctx.globalAlpha=blend
        draw(next)
      }
    }
  } else scene(ctx,p.id,-w*zoom/2,-h*zoom/2,w*zoom,h*zoom)
  ctx.restore()
}
export function paint(canvas,s,assets,frames,index=0,matte='') {
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  ctx.clearRect(0,0,w,h)
  if (!s.transparent || matte) {
    ctx.fillStyle=s.transparent ? matte : s.color
    ctx.fillRect(0,0,w,h)
  }
  const panels=grid(s)
  panels.forEach((rect,i)=>{
    const p=s.panels[i]
    panelImage(ctx,p,assets.get(p.id),rect.x*w,rect.y*h,rect.w*w,rect.h*h,frames[index].start)
  })
  let tiny=false
  const boxes=s.layers.map(layer=>{
    if (s.animated && layer.first>index+1) return null
    let l=layer
    if (layer.kind==='text') {
      const current=atFrame(layer,index+1)
      l=fitted(current,s.width,s.height)
      l={...l,keys:[]}
      if (l.tiny) tiny=true
    }
    const box=renderLayers(canvas,[l],assets,frames,index)[0]
    if (box && l.bubble && l.background) {
      ctx.save()
      ctx.translate(box.x,box.y)
      ctx.rotate(box.angle)
      ctx.fillStyle=l.bg
      ctx.globalAlpha=l.bgOpacity*l.opacity/10000
      ctx.beginPath()
      const r=Math.min(box.h*.34,box.w*.14)
      ctx.moveTo(-box.w*.15,box.h*.5-1)
      ctx.lineTo(-box.w*.27,box.h*.5+r)
      ctx.lineTo(0,box.h*.5-1)
      ctx.fill()
      ctx.restore()
    }
    return box
  })
  return {boxes,panels,tiny}
}
