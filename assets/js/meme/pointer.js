import {pickText} from '../image/text-renderer.js'
import {atFrame,makeLayer} from '../gif/art.js'
import {clamp} from './render.js'

export function pointerTools(m) {
  const {canvas,btn,on,active,change}=m
  let drag
  const point=e=>{
    const rect=canvas.getBoundingClientRect(),k=canvas.width/rect.width
    return {x:(e.clientX-rect.left)*k,y:(e.clientY-rect.top)*k,k}
  }
  for(const key of ['draw','pan','sample']) on(key,()=>{
    m.mode=m.mode===key?'':key
    m.refresh()
  })
  for(const [key,delta] of [['less',-.25],['more',.25],['zoom',0]]) on(key,()=>{
    m.zoom=delta?clamp(m.zoom+delta,.5,4):1
    btn('zoom').textContent=m.zoom===1?'Fit':Math.round(m.zoom*100)+'% · Fit'
    m.draw()
  })
  function stroke() {
    const points=drag.points
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
    const x=Math.min(...xs),y=Math.min(...ys)
    const w=Math.max(3,Math.max(...xs)-x),h=Math.max(3,Math.max(...ys)-y)
    return {x:(x+w/2)*100/canvas.width,y:(y+h/2)*100/canvas.height,
      size:Math.min(3,6*w/h,w/Math.min(canvas.width,canvas.height)),aspect:h/w,
      points:points.map(p=>[(p.x-x)/w-.5,(p.y-y)/h-.5])}
  }
  canvas.onpointerdown=e=>{
    if(drag || e.button!==0) return
    m.stop()
    const {x,y,k}=point(e),{boxes,panels}=m.hit
    if(m.mode==='sample') {
      const rgb=canvas.getContext('2d').getImageData(x,y,1,1).data
      const color='#'+Array.from(rgb.slice(0,3),c=>c.toString(16).padStart(2,'0')).join('')
      m.mode=''
      change(()=>active() && !active().locked?m.patch({color}):m.s.color=color)
      m.notice('Picked '+color)
      return
    }
    canvas.setPointerCapture(e.pointerId)
    if(m.mode==='draw') {
      drag={points:[{x,y}]}
      try {change(()=>m.insert(makeLayer('stroke',{...stroke(),color:'#db352f',thickness:3})),drag,true)}
      catch(err){drag=null;m.notice(err.message,'error')}
      return
    }
    const box=boxes[m.selected]
    const corner=box && !active().locked && Math.hypot(x-box.x-(box.w*Math.cos(box.angle)-box.h*Math.sin(box.angle))/2,
      y-box.y-(box.h*Math.cos(box.angle)+box.w*Math.sin(box.angle))/2)<18*k
    const i=m.mode==='pan'?-1:corner?m.selected:pickText(boxes,x,y,6*k)
    if(i<0) {
      const p=panels.findIndex(p=>x>=p.x*canvas.width && x<=(p.x+p.w)*canvas.width && y>=p.y*canvas.height && y<=(p.y+p.h)*canvas.height)
      if(p>=0) {
        m.pi=p
        if(m.mode==='pan') drag={x,y,p:panels[p],start:{...m.panel()}}
        m.refresh()
      }
      return
    }
    m.select(i)
    if(!active().locked) drag={x,y,corner,box,start:{...atFrame(active(),m.index+1)}}
  }
  canvas.onpointermove=e=>{
    if(!drag || !canvas.hasPointerCapture(e.pointerId)) return
    const {x,y}=point(e),{p,points,start,box}=drag
    const dx=(x-drag.x)*100/canvas.width,dy=(y-drag.y)*100/canvas.height
    change(()=>{
      if(points) {
        if(points.length>=2000) return
        points.push({x,y})
        Object.assign(active(),stroke())
      } else if(p) {
        m.panel().x=clamp(start.x+dx/p.w,-100,100)
        m.panel().y=clamp(start.y+dy/p.h,-100,100)
      } else if(drag.corner) {
        const scale=Math.hypot(x-box.x,y-box.y)/Math.max(1,Math.hypot(drag.x-box.x,drag.y-box.y))
        m.patch({size:clamp(start.size*scale,.005,Math.min(3,6/(start.aspect || 1)))})
        if(start.kind==='text') m.patch({width:clamp(start.width*scale,5,100),height:clamp(start.height*scale,5,100)})
      } else m.patch({x:clamp(start.x+dx,1,99),y:clamp(start.y+dy,1,99)})
    },drag)
  }
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onkeydown=e=>{
    if(e.key==='Escape') {m.mode='';m.refresh();return}
    if(!active() || active().locked) return
    if(e.key==='Delete') return btn('delete').click()
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!delta) return
    e.preventDefault()
    const a=atFrame(active(),m.index+1),n=e.shiftKey?1000:100
    change(()=>m.patch({x:clamp(a.x+delta[0]*n/m.s.width,1,99),y:clamp(a.y+delta[1]*n/m.s.height,1,99)}),'nudge')
  }
}
