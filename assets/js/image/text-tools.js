import {drawText,pickText} from './text-renderer.js'
import {textDefaults,styleControls} from './text-style.js'

export function textTools(panel,canvas,add,update) {
  panel.innerHTML = `<summary>Text layers <span></span></summary>
    <div class="row text-list">
      <select aria-label="Select text layer"></select>
      <button data-copy>Duplicate</button><button data-delete>Remove</button>
    </div>
    <div class="text-styling"></div>`
  const $ = selector=>panel.querySelector(selector)
  const list = $('select')
  const layers = []
  const outline = document.createElement('div')
  outline.className = 'text-bounds'
  outline.hidden = true
  canvas.after(outline)
  const cropLabel = canvas.getAttribute('aria-label')
  let active, edge, boxes = [], editable = false
  // A verified image can be smaller than the canvas used to measure the layers.
  let layoutWidth = 1, layoutHeight = 1
  const index = ()=>layers.indexOf(active)
  const size = ()=>Math.max(1,Math.round(active.size*edge))

  function selection() {
    const box = boxes[index()]
    const editing = editable && panel.open && !!active
    canvas.setAttribute('aria-label',editing ? 'Image preview. Drag text or use arrow keys to move the selected layer.' : cropLabel)
    outline.hidden = !editing || !box || !canvas.clientWidth
    if (outline.hidden) return
    const sx = canvas.clientWidth/layoutWidth, sy = canvas.clientHeight/layoutHeight
    Object.assign(outline.style,{
      left:(canvas.offsetLeft+box.x*sx)+'px',top:(canvas.offsetTop+box.y*sy)+'px',
      width:(box.w*sx+8)+'px',height:(box.h*sy+8)+'px',
      transform:`translate(-50%,-50%) rotate(${box.angle}rad)`
    })
  }
  panel.ontoggle = selection
  new ResizeObserver(selection).observe(canvas)

  const style = styleControls($('.text-styling'),{
    active:()=>active,size,
    edit(key,value) {
      active[key] = key==='size' ? value/edge : value
      if (key==='text') list.selectedOptions[0].textContent = title(active,index())
      update()
    }
  })
  function title(layer,i) {
    return (i+1)+' · '+(layer.text.trim().replace(/\s+/g,' ').slice(0,42) || 'Empty text')
  }
  function select(layer) {
    active = layer
    panel.hidden = !layer
    panel.open = !!layer
    $('summary span').textContent = '('+layers.length+')'
    list.replaceChildren(...layers.map((item,i)=>new Option(title(item,i),i,false,item===active)))
    if (layer) {
      style.sync()
      style.showRadius(boxes[index()]?.arc)
      $('[data-front]').disabled = active===layers.at(-1)
    }
    selection()
  }
  function append(layer) {
    layers.push(layer)
    style.tab('Font')
    select(layer)
    update()
    style.focus()
  }
  add.onclick = ()=>{
    const y = 50+((layers.length+2)%5-2)*15
    append({...textDefaults,y,size:Math.max(1,Math.round(edge*.09))/edge})
  }
  list.onchange = ()=>select(layers[Number(list.value)])
  $('[data-copy]').onclick = ()=>append({...active,y:active.y>80 ? active.y-12 : active.y+12})
  $('[data-delete]').onclick = ()=>{
    const i = index()
    layers.splice(i,1)
    select(layers[i] || layers.at(-1))
    update()
    if (!active) add.focus({preventScroll:true})
  }
  $('[data-front]').onclick = ()=>{
    layers.splice(index(),1)
    layers.push(active)
    select(active)
    update()
  }
  function move(x,y) {
    const bound = p=>Math.min(100,Math.max(0,p))
    active.x = bound(x)
    active.y = bound(y)
    style.sync()
    update()
  }
  $('[data-center]').onclick = ()=>move(50,50)
  return {
    reset() {
      boxes = []
      layers.length = 0
      select(null)
      style.reset()
    },
    prepare(frame) {
      const short = Math.min(frame.width,frame.height)
      if (short!==edge) {
        edge = short
        if (active) style.sync()
      }
      if (!layers.some(item=>item.text.trim())) return null
      const snapshot = layers.map(item=>({...item}))
      return target=>drawText(target,snapshot)
    },
    preview(rects,canEdit) {
      if (rects) {
        boxes = rects
        layoutWidth = canvas.width
        layoutHeight = canvas.height
        if (active) style.showRadius(boxes[index()]?.arc)
      }
      editable = canEdit
      selection()
    },
    pointer(event) {
      if (!editable || !active) return null
      const rect = canvas.getBoundingClientRect()
      const scale = layoutWidth/rect.width
      const i = pickText(boxes,(event.clientX-rect.left)*scale,(event.clientY-rect.top)*layoutHeight/rect.height,6*scale)
      if (i===-1) return null
      select(layers[i])
      const {x,y} = active
      return (dx,dy)=>move(x+100*dx/rect.width,y+100*dy/rect.height)
    },
    nudge(dx,dy) {
      if (!active || !panel.open) return false
      move(active.x+dx,active.y+dy)
      return true
    }
  }
}
