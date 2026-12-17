import {drawText} from '../image/text-renderer.js'
import {textDefaults} from '../image/text-style.js'

// All geometry is relative to the output. Timing uses the final sequence,
// after trimming, skipping, changing direction and applying speed.
const tau = Math.PI*2
const base = {x:50,y:50,angle:0,opacity:100,first:1,last:0,hidden:false,locked:false,
  speed:1,amount:65,effect:'none',color:'#ffce54',accent:'#f45b84',fade:0,keys:[],ease:'smooth'}
export function makeLayer(kind,props={}) {
  const defaults = kind==='text' ? {...textDefaults,size:.1} :
    {size:.32,aspect:1,shadow:false,gray:false,crop:0,thickness:6}
  return {...base,...defaults,kind,...props,keys:[]}
}
export const templates = [
  ['Neon glow','text',{text:'Hello!',effect:'glow',shadowColor:'#ff38c5',size:.17,shadowX:0,shadowY:0}],
  ['Typewriter','text',{text:'Hello world!',effect:'type',font:'"Courier New", monospace',size:.115,background:true}],
  ['Pop title','text',{text:'WOW!',effect:'pop',size:.18,weight:900,color:'#ffe44e',outline:true,outlineWidth:6,angle:-8}],
  ['Thank you','text',{text:'Thank you!',effect:'bounce',size:.115,background:true,bg:'#9f295a',radius:48}],
  ['Birthday','text',{text:'Happy birthday!',effect:'party',size:.083,outline:true,outlineColor:'#732987',outlineWidth:6}],
  ['Twinkling star','star',{color:'#ffdf72'}],
  ['Sparkles','sparkles',{size:.76,color:'#fff6bc'}],
  ['Heartbeat','heart',{color:'#ff385e',shadow:true}],
  ['Confetti','confetti',{size:1}],
  ['Point here','arrow',{effect:'bounce',angle:-25,aspect:.55}]
]
export function range(layer,count) {
  return [Math.min(layer.first,count),Math.min(layer.last || count,count)]
}
export const pose = ({x,y,size,angle,opacity})=>({x,y,size,angle,opacity})
export function atFrame(layer,n) {
  if (!layer.keys.length) return layer
  const a = layer.keys.findLast(k=>k.frame<=n) || layer.keys[0]
  const b = layer.keys.find(k=>k.frame>=n) || layer.keys.at(-1)
  let t = a===b ? 0 : (n-a.frame)/(b.frame-a.frame)
  if (layer.ease==='smooth') t=t*t*(3-2*t)
  const output = {...layer}
  for (const key of Object.keys(pose(a))) output[key]=a[key]+t*(b[key]-a[key])
  return output
}
function star(ctx,x,y,r) {
  ctx.beginPath()
  for (let i=0;i<8;i++) {
    const a = i*tau/8, d = i%2 ? r*.29 : r
    ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)
  }
  ctx.closePath()
  ctx.fill()
}
function confetti(ctx,layer,w,h,phase) {
  const colors=[layer.color,layer.accent,'#50e4bc','#a679ff','#fff8eb']
  for (let i=0;i<12+layer.amount*.65;i++) {
    const f=(phase+((i*73+i*i*19)%157)/157)%1
    ctx.save()
    ctx.translate(((i*.618034)%1-.5)*w,(f-.5)*h)
    ctx.rotate(i+f*tau)
    ctx.fillStyle=colors[i%colors.length]
    ctx.fillRect(-w*.006,-h*.016,w*.012,h*.032*Math.cos(tau*f+i))
    ctx.restore()
  }
}
export function assetFrame(image,time) {
  if (!image?.frames) return image
  let remaining=time%image.duration
  for (const frame of image.frames) {
    remaining-=frame.delay
    if (remaining<0) return frame.canvas
  }
  return image.frames[0].canvas
}
function graphic(ctx,l,w,h,phase,image) {
  const pulse = (.5-.5*Math.cos(phase*tau))*l.amount/100
  ctx.fillStyle=ctx.strokeStyle=l.color
  ctx.lineWidth=Math.max(1,w*l.thickness/100)
  ctx.lineCap=ctx.lineJoin='round'
  if (l.shadow) {
    ctx.shadowColor='#0009'
    ctx.shadowBlur=w*.05
    ctx.shadowOffsetY=w*.025
  }
  switch(l.kind) {
    case 'image': {
      const c=l.crop/100, k=1-2*c
      if (l.gray) ctx.filter='grayscale(1)'
      ctx.drawImage(image,c*image.width,c*image.height,k*image.width,k*image.height,-w/2,-h/2,w,h)
      break
    }
    case 'heart':
      ctx.scale(w*(.85+.36*pulse),h*(.85+.36*pulse))
      ctx.beginPath()
      ctx.moveTo(0,.44)
      ctx.bezierCurveTo(-1,-.18,-.24,-.72,0,-.27)
      ctx.bezierCurveTo(.24,-.72,1,-.18,0,.44)
      ctx.fill()
      break
    case 'star':
      ctx.rotate(phase*tau/4)
      ctx.shadowColor=l.color
      ctx.shadowBlur=w*.12
      star(ctx,0,0,w*(.21+.42*pulse))
      break
    case 'sparkles':
      for(let i=0;i<3+l.amount/5;i++) star(ctx,((i*.619)%1-.5)*w,((i*.413)%1-.5)*h,w*(.048+.036*Math.sin(i*4+phase*tau)))
      break
    case 'confetti': confetti(ctx,l,w,h,phase); break
    case 'arrow':
      ctx.beginPath()
      ctx.moveTo(-w*.45,0)
      ctx.lineTo(w*.45,0)
      ctx.lineTo(w*.17,-h*.4)
      ctx.moveTo(w*.45,0)
      ctx.lineTo(w*.17,h*.4)
      ctx.stroke()
      break
    case 'circle':
      ctx.beginPath()
      ctx.ellipse(0,0,w*.46,h*.46,0,0,tau)
      ctx.stroke()
      break
    case 'box': ctx.strokeRect(-w*.46,-h*.46,w*.92,h*.92); break
    case 'stroke':
      ctx.beginPath()
      for (const [x,y] of l.points) ctx.lineTo(x*w,y*h)
      ctx.stroke()
      break
    case 'mask': ctx.fillRect(-w/2,-h/2,w,h); break
    case 'pixelate':
    case 'blur': {
      const tile=document.createElement('canvas')
      const step=3+l.amount/4
      tile.width=Math.max(1,Math.round(w/step))
      tile.height=Math.max(1,Math.round(h/step))
      const tx=tile.getContext('2d')
      tx.scale(tile.width/w,tile.height/h)
      tx.translate(w/2,h/2)
      tx.transform(...matrix(ctx.getTransform().inverse()))
      tx.drawImage(ctx.canvas,0,0)
      ctx.imageSmoothingEnabled=l.kind==='blur'
      ctx.drawImage(tile,-w/2,-h/2,w,h)
      break
    }
  }
}
const matrix = m=>[m.a,m.b,m.c,m.d,m.e,m.f]
const segmenter = Intl.Segmenter && new Intl.Segmenter(undefined,{granularity:'grapheme'})
export function renderLayers(canvas,layers,assets,frames,index) {
  const ctx=canvas.getContext('2d')
  const {width,height}=canvas, edge=Math.min(width,height)
  return layers.map(layer=>{
    const [first,last]=range(layer,frames.length)
    const n=index+1
    if (layer.hidden || n<first || n>last) return null
    const l={...atFrame(layer,n)}
    const elapsed=frames[index].start-frames[first-1].start
    const duration=frames[last-1].start+frames[last-1].delay-frames[first-1].start
    const phase=elapsed*l.speed/1000
    const wave=Math.cos(tau*phase), strength=l.amount/100
    if (l.fade) l.opacity*=Math.min(1,(n-first+1)/l.fade,(last-n+1)/l.fade)
    if (l.effect==='bounce') l.y-=wave*strength*8
    if (l.effect==='pop') l.size*=1+strength*.28*wave
    if (l.kind==='text') {
      if (l.effect==='type') {
        const letters=segmenter ? Array.from(segmenter.segment(l.text),v=>v.segment) : Array.from(l.text)
        const progress=(elapsed+frames[index].delay)*l.speed/duration
        l.text=letters.slice(0,Math.max(1,Math.ceil(letters.length*progress))).join('')
      }
      if (l.effect==='glow') {
        l.shadow=true
        l.blur=6+(1+wave)*strength*36
        drawText(canvas,[l])
      }
      if (l.effect==='party') {
        ctx.save()
        ctx.translate(width*l.x/100,height*l.y/100)
        confetti(ctx,{...l,color:'#ffd550'},width,height,phase)
        ctx.restore()
      }
      return drawText(canvas,[l])[0]
    }
    const x=width*l.x/100,y=height*l.y/100,w=edge*l.size,h=w*l.aspect
    const angle=l.angle*Math.PI/180
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.globalAlpha=l.opacity/100
    graphic(ctx,l,w,h,phase,l.kind==='image' ? assetFrame(assets.get(l.asset),elapsed*l.speed) : null)
    ctx.restore()
    return {x,y,w,h,angle}
  })
}
