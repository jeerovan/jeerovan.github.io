import {fullFrame,validCorners,orient,rectify,projection} from './perspective.js'
import {findDocument} from './document-edges.js'

const corners=['Top left','Top right','Bottom right','Bottom left']
const template=`
  <div class="row spread pc-heading">
    <h2 id="pc-title">Perspective correction</h2>
    <button data-pc="close" aria-label="Close perspective correction">×</button>
  </div>
  <p id="pc-help">Drag each corner to the edge of the document. Use arrow keys for fine adjustments or hold Shift for larger steps.</p>
  <div class="pc-body">
    <div class="pc-stage">
      <div class="pc-board">
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <path fill="#10191188" fill-rule="evenodd"></path>
          <path fill="none" class="pc-grid-shadow"></path>
          <path fill="none" class="pc-grid"></path>
          <polygon fill="none"></polygon>
        </svg>
        ${corners.map((name,i)=>`<button class="pc-pin" aria-label="${name} corner" aria-describedby="pc-help" title="${name}">${i+1}</button>`).join('')}
      </div>
      <canvas class="pc-lens" width="208" height="208" hidden></canvas>
    </div>
    <div class="pc-tools">
      <div class="pc-result" aria-label="Corrected preview"></div>
      <label>Output proportions
        <select data-pc="ratio">
          <option value="0">Auto · use edges</option>
          <option value="source">Match original</option>
          <option value="0.7071067811865475">A4 · portrait</option>
          <option value="1.4142135623730951">A4 · landscape</option>
          <option value="0.7727272727272727">Letter · portrait</option>
          <option value="1.2941176470588236">Letter · landscape</option>
          <option value="1">Square</option>
        </select>
      </label>
      <div class="row">
        <button data-pc="find">Find edges</button>
        <button data-pc="reset">Full frame</button>
      </div>
    </div>
  </div>
  <p data-pc="status" role="status"></p>
  <p data-pc="note"></p>
  <div class="row pc-actions">
    <button data-pc="remove">Remove correction</button>
    <button data-pc="cancel">Cancel</button>
    <button data-pc="apply" class="primary">Apply correction</button>
  </div>`

// The incoming canvas is an upright preview without any prior correction.
// Store only normalized coordinates, never resample an already corrected page.
export function perspectiveDialog({canvas,turns,correction,note,apply}) {
  const dialog=document.createElement('dialog')
  dialog.className='pc-dialog'
  dialog.setAttribute('aria-labelledby','pc-title')
  dialog.innerHTML=template
  const $=s=>dialog.querySelector(s),field=k=>$('[data-pc="'+k+'"]')
  const stage=$('.pc-stage'),board=$('.pc-board'),lens=$('.pc-lens')
  const pins=[...dialog.querySelectorAll('.pc-pin')]
  const ratio=field('ratio'),status=field('status')
  const {width,height}=canvas
  const controller=new AbortController()
  const {signal}=controller
  board.prepend(canvas)
  board.style.setProperty('--pc-aspect',width/height)
  field('note').textContent=note
  field('remove').hidden=!correction
  let points=fullFrame(),drag,busy=false,raf,preview
  if(correction) {
    const edit=orient(correction,turns)
    points=edit.points
    const option=[...ratio.options].find(o=>Math.abs(+o.value-edit.ratio)<.00001)
    if(!option) ratio.add(new Option('Previous proportions',edit.ratio))
    ratio.value=option?.value || String(edit.ratio)
  }
  const selection=()=>({points,ratio:ratio.value==='source'?width/height:+ratio.value})
  function tell(text,error=false) {
    status.textContent=text
    status.dataset.kind=error?'error':''
  }
  function close() {
    controller.abort()
    preview?.abort()
    cancelAnimationFrame(raf)
    dialog.close()
    dialog.remove()
    canvas.width=0
  }
  function draw() {
    const path=points.map(p=>p.join(' ')).join(' L')
    $('svg path').setAttribute('d','M0 0H1V1H0Z M'+path+'Z')
    $('polygon').setAttribute('points',points.map(p=>p.join(',')).join(' '))
    const [a,b,c,d,e,f,g,h]=projection(points)
    const at=(u,v)=>[(a*u+b*v+c)/(g*u+h*v+1),(d*u+e*v+f)/(g*u+h*v+1)].join(' ')
    const grid=[1/3,2/3].map(t=>'M'+at(t,0)+'L'+at(t,1)+'M'+at(0,t)+'L'+at(1,t)).join(' ')
    $('.pc-grid-shadow').setAttribute('d',grid)
    $('.pc-grid').setAttribute('d',grid)
    pins.forEach((pin,i)=>{
      const [x,y]=points[i]
      pin.style.left=x*100+'%'
      pin.style.top=y*100+'%'
      pin.setAttribute('aria-label',corners[i]+' corner, '+(x*100).toFixed(1)+'% across, '+(y*100).toFixed(1)+'% down')
    })
    preview?.abort()
    cancelAnimationFrame(raf)
    raf=requestAnimationFrame(async()=>{
      const {signal}=preview=new AbortController()
      try {
        const view=await rectify(canvas,selection(),signal,{maxEdge:520})
        if(!signal.aborted) {
          view.setAttribute('aria-label','Corrected preview')
          $('.pc-result').replaceChildren(view)
        }
      } catch(e) {if(!signal.aborted) tell(e.message,true)}
    })
  }
  function magnify(i) {
    const [x,y]=points[i]
    const ctx=lens.getContext('2d')
    const size=Math.max(12,board.clientWidth?width*34/board.clientWidth:34)
    ctx.fillStyle='#312f2b'
    ctx.fillRect(0,0,208,208)
    ctx.drawImage(canvas,x*width-size/2,y*height-size/2,size,size,0,0,208,208)
    ctx.beginPath()
    ctx.moveTo(0,104)
    ctx.lineTo(208,104)
    ctx.moveTo(104,0)
    ctx.lineTo(104,208)
    ctx.strokeStyle='black'
    ctx.lineWidth=5
    ctx.stroke()
    ctx.strokeStyle='white'
    ctx.lineWidth=2
    ctx.stroke()
    lens.classList.toggle('pc-left',x>.5)
    lens.hidden=false
  }
  function move(i,x,y) {
    const next=points.slice()
    next[i]=[x,y].map(v=>Math.max(0,Math.min(1,v)))
    if(!validCorners(next)) {
      tell('Keep the four corners separate and in clockwise order.',true)
      return
    }
    points=next
    if(status.dataset.kind==='error') tell('')
    draw()
    magnify(i)
  }
  pins.forEach((pin,i)=>{
    pin.onpointerdown=e=>{
      if(busy || drag || e.button!==0) return
      pin.setPointerCapture(e.pointerId)
      // Keep the stage in place if a validation message appears during a drag.
      dialog.style.marginTop=dialog.getBoundingClientRect().top+'px'
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:points[i]}
      magnify(i)
    }
    pin.onpointermove=e=>{
      if(e.pointerId!==drag?.id) return
      const rect=board.getBoundingClientRect()
      move(i,drag.start[0]+(e.clientX-drag.x)/rect.width,drag.start[1]+(e.clientY-drag.y)/rect.height)
    }
    pin.onpointercancel=e=>{
      if(e.pointerId===drag?.id) move(i,...drag.start)
    }
    pin.onlostpointercapture=()=>{drag=null;lens.hidden=true;dialog.style.marginTop=''}
    pin.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key]
      if(busy || !delta) return
      e.preventDefault()
      const [x,y]=points[i],step=e.shiftKey?10:1
      move(i,x+step*delta[0]/width,y+step*delta[1]/height)
    }
    pin.onblur=()=>{if(!drag) lens.hidden=true}
  })
  field('find').onclick=()=>{
    const found=findDocument(canvas)
    if(!found) return tell('No clear outline found. Drag the four corners into place.')
    points=found
    draw()
    tell('Suggested edges. Check the corners before applying.')
  }
  field('reset').onclick=()=>{points=fullFrame();ratio.value='0';tell('');draw()}
  ratio.onchange=draw
  async function commit(value) {
    if(busy) return
    busy=true
    $('.pc-body').inert=true
    field('remove').disabled=field('apply').disabled=true
    tell('Correcting…')
    try {
      await apply(value,signal,p=>tell('Correcting… '+p+'%'))
      if(!signal.aborted) close()
    } catch(e) {
      if(signal.aborted) return
      busy=false
      $('.pc-body').inert=false
      field('remove').disabled=field('apply').disabled=false
      tell(e.message || 'Could not correct this image. Try a smaller image.',true)
    }
  }
  field('apply').onclick=()=>{
    const value=selection()
    const whole=fullFrame()
    const unchanged=!value.ratio && points.every(([x,y],i)=>x===whole[i][0] && y===whole[i][1])
    if(unchanged && !correction) close()
    else commit(unchanged?null:orient(value,-turns))
  }
  field('remove').onclick=()=>commit(null)
  field('close').onclick=field('cancel').onclick=close
  dialog.oncancel=e=>{e.preventDefault();close()}
  document.body.append(dialog)
  dialog.showModal()
  draw()
  return ()=>{if(dialog.open) close()}
}
