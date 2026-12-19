import {smooth,surface} from './background-render.js'

export const brushPanel=`
  <div class="row bg-tabs">
    <button data-bg="paint" aria-pressed="true">Background</button>
    <button data-bg="refine" aria-pressed="false">Refine edges</button>
  </div>
  <div data-bg="manual" hidden>
    <div class="row bg-brush">
      <button data-bg="erase" aria-pressed="true">Erase</button>
      <button data-bg="restore" aria-pressed="false">Restore</button>
      <button data-bg="pan" aria-pressed="false">Pan</button>
    </div>
    <div class="row bg-history">
      <button aria-label="Undo brush" data-bg="undo" title="Undo brush">↶</button>
      <button aria-label="Redo brush" data-bg="redo" title="Redo brush">↷</button>
      <select aria-label="Preview zoom" data-bg="zoom">
        <option value="1">Fit</option><option value="2">2×</option><option value="4">4×</option>
      </select>
    </div>
    <label>Brush size <output data-bg="diameter"></output>
      <input data-bg="size" type="range" value="5" min=".5" max="25" step=".5">
    </label>
    <label class="check"><input data-bg="fine" type="checkbox">Fine hair and edges</label>
    <label>Edge shift <output data-bg="offset"></output>
      <input data-bg="shift" type="range" value="0" min="-5" max="5">
    </label>
    <label>Feather <output data-bg="soft"></output>
      <input data-bg="feather" type="range" value="0" min="0" max="8">
    </label>
  </div>`

// Fit the mask to local light/dark boundaries with a guided filter. The
// output stays continuous to preserve semi-transparent hair and soft edges.
function guided(mask,image,w,h,temp) {
  const guide=surface({width:w,height:h})
  const ctx=guide.getContext('2d')
  ctx.drawImage(image,0,0,w,h)
  const rgba=ctx.getImageData(0,0,w,h).data
  guide.width=0
  const light=Float32Array.from(mask,(_,i)=>.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2])
  const mean=light.slice(),average=mask.slice()
  const variance=light.map(x=>x*x)
  const covariance=light.map((x,i)=>x*mask[i])
  const radius=Math.max(2,Math.round(Math.max(w,h)/180))
  for(const values of [mean,average,variance,covariance]) smooth(values,w,h,radius,temp)
  for(let i=0;i<mask.length;i++) {
    const slope=(covariance[i]-mean[i]*average[i])/(variance[i]-mean[i]**2+100)
    covariance[i]=slope
    variance[i]=average[i]-slope*mean[i]
  }
  smooth(covariance,w,h,radius,temp)
  smooth(variance,w,h,radius,temp)
  for(let i=0;i<mask.length;i++) mask[i]=Math.min(255,Math.max(0,covariance[i]*light[i]+variance[i]))
}

function adjust(state,image) {
  const {base,mask,fine,shift,feather}=state
  const {width:w,height:h}=mask
  const ctx=mask.getContext('2d')
  ctx.clearRect(0,0,w,h)
  ctx.drawImage(base,0,0)
  if(!fine && !shift && !feather) return
  const pixels=ctx.getImageData(0,0,w,h)
  const values=new Float32Array(w*h),temp=new Float32Array(w*h)
  for(let i=0;i<values.length;i++) values[i]=pixels.data[i*4+3]
  if(fine) guided(values,image,w,h,temp)
  if(shift) {
    const extreme=shift>0?Math.max:Math.min
    for(let k=0;k<Math.abs(shift);k++) {
      for(let i=0;i<values.length;i++) temp[i]=extreme(values[i],values[i%w?i-1:i],values[i%w===w-1?i:i+1])
      for(let i=0;i<values.length;i++) values[i]=extreme(temp[i],temp[i-w]??temp[i],temp[i+w]??temp[i])
    }
  }
  if(feather) smooth(values,w,h,feather,temp)
  for(let i=0;i<values.length;i++) pixels.data[i*4+3]=values[i]
  ctx.putImageData(pixels,0,0)
}

function paint(mask,stroke,start=0) {
  const ctx=mask.getContext('2d')
  const {points,diameter,mode}=stroke
  ctx.save()
  ctx.globalCompositeOperation=mode==='erase'?'destination-out':'source-over'
  ctx.lineWidth=diameter
  ctx.lineJoin=ctx.lineCap='round'
  ctx.beginPath()
  ctx.moveTo(...points[start])
  for(let i=start+1;i<points.length;i++) ctx.lineTo(...points[i])
  if(points.length===1) {
    ctx.arc(...points[0],diameter/2,0,2*Math.PI)
    ctx.fill()
  } else ctx.stroke()
  ctx.restore()
}

export function brushes(field,canvas,image,turns,change,signal) {
  const stage=canvas.parentElement
  const ring=document.createElement('div')
  ring.className='bg-ring'
  ring.hidden=true
  stage.append(ring)
  let state,mode='erase',active,frame
  const redo=[]
  const manual=field('manual')
  const size=()=>Math.max(state.mask.width,state.mask.height)*Number(field('size').value)/100
  function sync() {
    field('undo').disabled=!state.strokes.length
    field('redo').disabled=!redo.length
    field('diameter').textContent=field('size').value+'%'
    field('offset').textContent=state.shift
    field('soft').textContent=state.feather
  }
  function redraw() {
    adjust(state,image)
    for(const stroke of state.strokes) paint(state.mask,stroke)
    sync()
    change()
  }
  function zoom() {
    canvas.style.width=''
    canvas.classList.remove('bg-zoom')
    const scale=Number(field('zoom').value)
    if(scale>1) {
      canvas.style.width=canvas.getBoundingClientRect().width*scale+'px'
      canvas.classList.add('bg-zoom')
      stage.scrollLeft=(stage.scrollWidth-stage.clientWidth)/2
      stage.scrollTop=(stage.scrollHeight-stage.clientHeight)/2
    }
  }
  function tab(refine) {
    manual.hidden=!refine
    field('styles').hidden=refine
    field('paint').setAttribute('aria-pressed',!refine)
    field('refine').setAttribute('aria-pressed',refine)
    canvas.classList.toggle('bg-active',refine)
    if(!refine) {field('zoom').value='1';zoom()}
    ring.hidden=true
  }
  function bind(value) {
    tab(false)
    state={fine:false,shift:0,feather:0,...value,mask:surface(value.base),strokes:[...value.strokes || []]}
    redo.length=0
    field('fine').checked=state.fine
    field('shift').value=state.shift
    field('feather').value=state.feather
    state.mask.getContext('2d').drawImage(value.mask || value.base,0,0)
    sync()
    return state
  }
  function schedule() {
    if(!frame) frame=requestAnimationFrame(()=>{frame=null;change()})
  }
  signal.addEventListener('abort',()=>cancelAnimationFrame(frame),{once:true})
  field('paint').onclick=()=>tab(false)
  field('refine').onclick=()=>{tab(true);change()}
  field('zoom').onchange=zoom
  field('size').oninput=sync
  for(const key of ['fine','shift','feather']) field(key).oninput=()=>{
    state[key]=key==='fine'?field(key).checked:Number(field(key).value)
    redraw()
  }
  field('undo').onclick=()=>{redo.push(state.strokes.pop());redraw()}
  field('redo').onclick=()=>{state.strokes.push(redo.pop());redraw()}
  const tools=['erase','restore','pan']
  for(const key of tools) field(key).onclick=()=>{
    mode=key
    for(const name of tools) field(name).setAttribute('aria-pressed',mode===name)
    canvas.classList.toggle('bg-pan',mode==='pan')
    change()
  }

  function point(event) {
    const rect=canvas.getBoundingClientRect()
    let x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height
    const bounds=stage.getBoundingClientRect()
    const diameter=size()*Math.max(rect.width,rect.height)/Math.max(state.mask.width,state.mask.height)
    ring.hidden=false
    Object.assign(ring.style,{width:diameter+'px',height:diameter+'px',
      left:event.clientX-bounds.left+stage.scrollLeft+'px',top:event.clientY-bounds.top+stage.scrollTop+'px'})
    for(let i=0;i<turns;i++) [x,y]=[y,1-x]
    return [x*state.mask.width,y*state.mask.height]
  }
  canvas.onpointerdown=e=>{
    if(manual.hidden || active || e.button!==0) return
    canvas.setPointerCapture(e.pointerId)
    active={id:e.pointerId,x:e.clientX+stage.scrollLeft,y:e.clientY+stage.scrollTop}
    if(mode==='pan') return
    active.stroke={mode,diameter:size(),points:[point(e)]}
    paint(state.mask,active.stroke)
    schedule()
  }
  canvas.onpointermove=e=>{
    if(manual.hidden) return
    if(!active) {if(mode!=='pan' && e.pointerType==='mouse') point(e);return}
    if(e.pointerId!==active.id) return
    if(!active.stroke) {stage.scrollTo(active.x-e.clientX,active.y-e.clientY);return}
    const {stroke}=active
    stroke.points.push(point(e))
    paint(state.mask,stroke,stroke.points.length-2)
    schedule()
  }
  canvas.onpointerleave=()=>{ring.hidden=true}
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(e.pointerId!==active?.id) return
    const stroke=active.stroke
    active=null
    ring.hidden=true
    if(!stroke) return
    if(e.type!=='pointerup') {redraw();return}
    state.strokes.push(stroke)
    redo.length=0
    sync()
    schedule()
  }
  return {bind,reset:()=>tab(false)}
}
