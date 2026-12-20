// Store the strokes in image pixels so zooming never changes the mask.
export function brush(get,changed) {
  const mask=get('mask'),ctx=mask.getContext('2d',{willReadFrequently:true})
  const viewport=get('viewport'),cursor=get('cursor')
  const modes=['brush','eraser','rect','pan']
  let mode='brush',pending,history=[],redo=[]
  const radius=()=>Math.max(1,Number(get('radius').value)*Math.min(mask.width,mask.height)/200)
  function point(e) {
    const rect=mask.getBoundingClientRect()
    return [(e.clientX-rect.left)*mask.width/rect.width,(e.clientY-rect.top)*mask.height/rect.height]
  }
  function draw({type,r,points}) {
    ctx.globalCompositeOperation=type==='eraser'?'destination-out':'source-over'
    ctx.fillStyle=ctx.strokeStyle='#ef2056'
    const [x,y]=points[0],[a,b]=points.at(-1)
    if(type==='rect') {
      ctx.fillRect(x,y,a-x || 1,b-y || 1)
      return
    }
    ctx.beginPath()
    ctx.lineWidth=r*2
    ctx.lineCap=ctx.lineJoin='round'
    ctx.moveTo(x,y)
    for(const p of points) ctx.lineTo(...p)
    if(x===a && y===b) ctx.lineTo(x+.01,y)
    ctx.stroke()
  }
  function refresh() {
    ctx.clearRect(0,0,mask.width,mask.height)
    for(const stroke of history) draw(stroke)
    get('undo').disabled=!history.length
    get('redo').disabled=!redo.length
    get('clear-mask').disabled=!history.length
    changed(!!history.length)
  }
  function reset() {
    history=[]
    redo=[]
    pending=null
    cursor.hidden=true
    refresh()
  }
  function select(id) {
    mode=id
    for(const type of modes) get(type).setAttribute('aria-pressed',String(type===id))
    get('radius').parentElement.hidden=mode==='rect'||mode==='pan'
    mask.style.cursor=mode==='pan'?'grab':'crosshair'
    cursor.hidden=true
  }
  for(const id of modes) get(id).onclick=()=>select(id)
  get('undo').onclick=()=>{redo.push(history.pop());refresh()}
  get('redo').onclick=()=>{history.push(redo.pop());refresh()}
  get('clear-mask').onclick=reset
  function hover(e) {
    cursor.hidden=mode==='pan'||mode==='rect'
    const [x,y]=point(e)
    cursor.style.left=x/mask.width*100+'%'
    cursor.style.top=y/mask.height*100+'%'
    cursor.style.width=radius()*200/mask.width+'%'
  }
  mask.onpointerdown=e=>{
    if(pending || e.button!==0) return
    mask.setPointerCapture(e.pointerId)
    pending={id:e.pointerId,type:mode,r:radius(),points:[point(e)],origin:[e.clientX+viewport.scrollLeft,e.clientY+viewport.scrollTop]}
    if(mode==='brush'||mode==='eraser') draw(pending)
    hover(e)
  }
  function move(e) {
    hover(e)
    if(!pending || pending.id!==e.pointerId) return
    if(pending.type==='pan') {
      viewport.scrollLeft=pending.origin[0]-e.clientX
      viewport.scrollTop=pending.origin[1]-e.clientY
      return
    }
    const p=point(e)
    if(pending.type==='rect') {
      pending.points[1]=p
      ctx.clearRect(0,0,mask.width,mask.height)
      for(const stroke of history) draw(stroke)
      draw(pending)
    } else {
      draw({...pending,points:[pending.points.at(-1),p]})
      pending.points.push(p)
    }
  }
  mask.onpointermove=move
  mask.onpointerup=e=>{
    if(pending?.id!==e.pointerId) return
    move(e)
    if(pending.type!=='pan') {
      history.push(pending)
      redo=[]
    }
    pending=null
    cursor.hidden=true
    refresh()
  }
  mask.onpointercancel=mask.onlostpointercapture=e=>{
    if(pending?.id===e.pointerId) {pending=null;refresh()}
    cursor.hidden=true
  }
  mask.onpointerleave=()=>{cursor.hidden=true}
  select('brush')
  reset()
  return {reset,select}
}
