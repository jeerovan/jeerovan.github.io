// Store strokes in pad coordinates so resizing the page never moves the ink.
export function point(canvas,event) {
  const r=canvas.getBoundingClientRect()
  const scaled=(n,extent)=>Math.round(Math.max(0,Math.min(n,1))*extent)
  return [scaled((event.clientX-r.left)/r.width,canvas.width),scaled((event.clientY-r.top)/r.height,canvas.height)]
}

export function pathFor(points) {
  let d='M'+points[0]
  // Give taps a tiny round-capped segment so dots survive path simplification.
  if (points.length===1) return d+'h0.1'
  // Quadratic curves meet at the midpoints between sampled points.
  for (let i=1;i<points.length-1;i++) {
    const [x,y]=points[i], [u,v]=points[i+1]
    d+='Q'+x+','+y+' '+(x+u)/2+','+(y+v)/2
  }
  return d+'L'+points[points.length-1]
}

export function drawPad(canvas,change) {
  const strokes=[],redo=[]
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  let pointer,stroke
  function paint() {
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.lineCap=ctx.lineJoin='round'
    for (const line of strokes) ctx.stroke(new Path2D(pathFor(line)))
    if (stroke) ctx.stroke(new Path2D(pathFor(stroke)))
  }
  function append(e) {
    const p=point(canvas,e)
    const last=stroke[stroke.length-1]
    if (!last || Math.hypot(p[0]-last[0],p[1]-last[1])>=1.5) stroke.push(p)
  }
  function end(commit) {
    if (!stroke) return
    if (commit) {
      strokes.push(stroke)
      redo.length=0
    }
    pointer=stroke=null
    paint()
    change()
  }
  canvas.onpointerdown=e=>{
    if (e.button!==0 || pointer!=null || !e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    pointer=e.pointerId
    stroke=[]
    append(e)
    paint()
  }
  canvas.onpointermove=e=>{
    if (pointer!==e.pointerId) return
    for (const sample of e.getCoalescedEvents?.() || []) append(sample)
    append(e)
    paint()
  }
  canvas.onpointerup=e=>{
    if (e.pointerId!==pointer) return
    append(e)
    end(true)
  }
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{ if (e.pointerId===pointer) end(false) }
  return {
    strokes,redo,
    undo(){ if (strokes.length) redo.push(strokes.pop()) },
    restore(){ if (redo.length) strokes.push(redo.pop()) },
    clear(){ strokes.length=redo.length=0; pointer=stroke=null },
    cancel(){ end(false) },
    render(ink,width){
      ctx.strokeStyle=ink
      ctx.lineWidth=width
      paint()
    }
  }
}

export function drawName(canvas,text,font,ink) {
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,canvas.width,canvas.height)
  if (!text) return
  ctx.font='240px "'+font+'", cursive'
  ctx.textAlign='center'
  ctx.fillStyle=ink
  const m=ctx.measureText(text)
  const w=m.actualBoundingBoxRight+m.actualBoundingBoxLeft
  const h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent
  const scale=Math.min(1.8,canvas.width*.92/Math.max(w,1),canvas.height*.8/Math.max(h,1))
  ctx.save()
  ctx.translate(canvas.width/2,canvas.height/2)
  ctx.scale(scale,scale)
  ctx.fillText(text,(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,
    (m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
  ctx.restore()
}

// Only the visible ink is exported. Helpers, paper and guide lines stay in the UI.
export function bounds(canvas) {
  const {width,height}=canvas
  const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data
  let left=width,top=height,right=-1,bottom=-1
  for(let y=0,i=3;y<height;y++) for(let x=0;x<width;x++,i+=4) {
    if (!pixels[i]) continue
    if (x<left) left=x
    if (x>right) right=x
    if (y<top) top=y
    bottom=y
  }
  if (right<0) return null
  const space=Math.ceil(Math.max(right-left,bottom-top)*.04)+2
  return {x:left-space,y:top-space,w:right-left+1+2*space,h:bottom-top+1+2*space}
}

export function renderResult(canvas,source,box,side,white) {
  const scale=side ? side/Math.max(box.w,box.h) : 1
  canvas.width=Math.max(1,Math.round(box.w*scale))
  canvas.height=Math.max(1,Math.round(box.h*scale))
  const ctx=canvas.getContext('2d')
  if (white) {
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
  }
  ctx.imageSmoothingQuality='high'
  ctx.scale(canvas.width/box.w,canvas.height/box.h)
  ctx.drawImage(source,-box.x,-box.y)
}

export function svg(canvas,source,box,strokes,ink,width) {
  // Only numeric stroke coordinates and a color input enter the SVG.
  const paths=strokes.map(pathFor).join('')
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">
    <defs><clipPath id="pad"><rect width="${source.width}" height="${source.height}"/></clipPath></defs>
    <path clip-path="url(#pad)" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${paths}"/>
  </svg>`],{type:'image/svg+xml'})
}
