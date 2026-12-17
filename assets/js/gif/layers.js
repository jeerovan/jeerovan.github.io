import {styleControls} from '../image/text-style.js'
import {pickText} from '../image/text-renderer.js'
import {makeLayer,atFrame,pose,range,renderLayers} from './art.js'
import {layerView} from './layer-view.js'
import {timelineView} from './timeline.js'
import {assetPixels,overlayBudget} from './media.js'

export function layerTools(root,update,history) {
  const $=s=>root.querySelector(s)
  const panel=$('#gif-text'),canvas=$('.gif-monitor canvas')
  const assets=new Map()
  let layers=[],selected=-1,position=1,frames=[],edge=1,boxes=[],editable=false
  const active=()=>layers[selected]
  const current=()=>active() && atFrame(active(),position)
  const size=()=>Math.max(1,Math.round(current().size*edge))
  const outline=document.createElement('div')
  outline.className='text-bounds'
  outline.hidden=true
  canvas.after(outline)
  const past=[],future=[]
  // A new edit clears redo. Keep as many recent undo states as fit alongside
  // the incoming media, without ever dropping an asset used by the current edit.
  function reserveOverlay(pixels) {
    if (assetPixels(assets)+pixels<=overlayBudget) return
    const keep=new Set()
    function fits(items) {
      const ids=new Set(items.filter(l=>l.kind==='image' && !keep.has(l.asset)).map(l=>l.asset))
      pixels+=assetPixels([...ids].map(id=>assets.get(id)))
      if (pixels>overlayBudget) return false
      for (const id of ids) keep.add(id)
      return true
    }
    if (!fits(layers)) throw new Error('Too many large overlays. Remove a layer or try a smaller file.')
    let start=past.length
    while (start && fits(past[start-1].layers)) start--
    past.splice(0,start)
    for (const id of assets.keys()) if (!keep.has(id)) assets.delete(id)
  }
  let grouping
  function finish(){ grouping=null }
  function snapshot(){ return {layers:structuredClone(layers),selected,frames:history.capture()} }
  function record(group) {
    if (group && grouping===group) return
    past.push(snapshot())
    if (past.length>50) past.shift()
    future.length=0
    grouping=group
  }
  function restore(from,to) {
    if (!from.length) return
    finish()
    to.push(snapshot())
    const state=from.pop()
    layers=state.layers
    selected=state.selected
    panel.open=!!active()
    history.restore(state.frames)
  }
  $('#gif-undo').onclick=()=>restore(past,future)
  $('#gif-redo').onclick=()=>restore(future,past)
  layerView(panel,$('#gif-templates'),add)
  let drawing=false
  const annotations={arrow:'Arrow',circle:'Circle',box:'Rectangle',mask:'Solid mask',blur:'Blur',pixelate:'Pixelate',stroke:'Draw'}
  for (const [kind,name] of Object.entries(annotations)) {
    const button=document.createElement('button')
    button.textContent=name
    button.dataset.tool=kind
    $('#gif-annotations .row').append(button)
    button.onclick=()=>{
      drawing=kind==='stroke' && !drawing
      canvas.classList.toggle('drawing',drawing)
      $('[data-tool=stroke]').setAttribute('aria-pressed',drawing)
      if (kind==='stroke') {
        update()
        if (drawing) canvas.scrollIntoView({block:'center'})
      } else add(makeLayer(kind,{name,aspect:kind==='arrow' ? .5 : 1}))
    }
  }
  const style=styleControls($('.text-styling'),{
    active:()=>active()?.kind==='text' ? active() : null,size,
    edit(key,value) { edit({[key]:key==='size' ? value/edge : value},key) }
  })
  const timeline=timelineView($('.gif-timeline'),{choose,edit,finish,jump:n=>update(n-1)})
  function choose(index,seek=true) {
    finish()
    selected=index
    panel.open=true
    const [a,b]=range(active(),frames.length)
    if (seek && (position<a || position>b)) update(a-1)
    else sync()
  }
  function add(layer) {
    if ($('#gif-still').closest('label').hidden===false && !+$('#gif-still').value && layer.kind!=='image' &&
        (layer.effect!=='none' || ['star','sparkles','heart','confetti'].includes(layer.kind))) $('#gif-still').value=3
    record()
    layers.push(layer)
    selected=layers.length-1
    panel.open=true
    style.tab('Font')
    update()
    if (layer.kind==='text') style.focus()
  }
  function keyframe(values) {
    const keys=active().keys
    const key={...pose(current()),...values,frame:position}
    active().keys=keys.filter(k=>k.frame!==position).concat(key).sort((a,b)=>a.frame-b.frame)
  }
  function edit(values,group,seek) {
    const layer=active()
    if (!layer || layer.locked) return
    record(group)
    const transform={}
    for (const [key,value] of Object.entries(values)) {
      if (layer.keys.length && Object.hasOwn(pose(layer),key)) transform[key]=value
      else layer[key]=value
    }
    if (Object.keys(transform).length) keyframe(transform)
    update(seek===undefined ? undefined : seek-1)
  }
  function move(index) {
    if (active().locked) return
    record()
    layers.splice(index,0,...layers.splice(selected,1))
    selected=index
    update()
  }
  $('#gif-add-text').onclick=()=>add(makeLayer('text'))
  $('[data-up]').onclick=()=>move(selected+1)
  $('[data-down]').onclick=()=>move(selected-1)
  $('[data-front]').onclick=()=>move(layers.length-1)
  $('[data-center]').onclick=()=>edit({x:50,y:50})
  $('[data-copy]').onclick=()=>{
    const copy=structuredClone(active())
    copy.locked=copy.hidden=false
    for (const item of [copy,...copy.keys]) item.y+=item.y>80 ? -10 : 10
    add(copy)
  }
  $('[data-delete]').onclick=()=>{
    if (active().locked) return
    record()
    layers.splice(selected,1)
    selected=Math.min(selected,layers.length-1)
    update()
  }
  $('[data-hide]').onclick=()=>edit({hidden:!active().hidden})
  $('[data-lock]').onclick=()=>{record();active().locked=!active().locked;update()}
  $('[data-key]').onclick=()=>{record();keyframe({});update()}
  $('[data-unkey]').onclick=()=>{
    record()
    if (active().keys.length===1) Object.assign(active(),pose(current()))
    active().keys=active().keys.filter(k=>k.frame!==position)
    update()
  }
  $('[data-jump]').onchange=e=>{ if (e.target.value) update(+e.target.value-1) }
  panel.addEventListener('change',finish)
  panel.addEventListener('focusout',finish)
  const fields=[...panel.querySelectorAll('[data-prop]')]
  const effects=$('[data-prop=effect]')
  const textEffects=[...effects.options].filter(option=>['type','party','glow'].includes(option.value))
  const factor=key=>['size','aspect'].includes(key) ? 100 : 1
  for(const input of fields) {
    const key=input.dataset.prop
    input.oninput=()=>{
      if (!input.validity.valid || !input.value) return
      const value=input.type==='checkbox' ? input.checked : ['effect','ease'].includes(key) ? input.value : +input.value/factor(key)
      edit({[key]:value},key)
    }
    input.onblur=()=>sync()
  }

  function label(layer) {
    const name=layer.kind==='text' ? layer.text.trim() || 'Text' : layer.name || layer.kind
    return (layer.locked ? '🔒 ' : '')+name.slice(0,28)
  }
  function selection() {
    const box=boxes[selected]
    outline.hidden=!editable || !box || !panel.open || !canvas.clientWidth
    if (outline.hidden) return
    const sx=canvas.clientWidth/canvas.width,sy=canvas.clientHeight/canvas.height
    Object.assign(outline.style,{left:canvas.offsetLeft+box.x*sx+'px',top:canvas.offsetTop+box.y*sy+'px',
      width:box.w*sx+6+'px',height:box.h*sy+6+'px',transform:'translate(-50%,-50%) rotate('+box.angle+'rad)'})
    if (active()?.kind==='text') style.showRadius(box.arc)
  }
  new ResizeObserver(selection).observe(canvas)
  panel.ontoggle=selection
  function sync() {
    $('#gif-undo').disabled=!past.length
    $('#gif-redo').disabled=!future.length
    panel.hidden=!active()
    if (!active()) {panel.open=false;selection();return}
    const layer=current(),kind=layer.kind
    const text=kind==='text', image=kind==='image'
    timeline.sync(layers,active(),frames,label)
    $('.gif-properties').inert=layer.locked
    $('.gif-timeline .fields').inert=$('.gif-timeline .row').inert=layer.locked
    $('[data-up]').disabled=layer.locked || selected===layers.length-1
    $('[data-down]').disabled=layer.locked || !selected
    $('[data-delete]').disabled=$('[data-hide]').disabled=layer.locked
    $('[data-hide]').textContent=layer.hidden ? 'Show' : 'Hide'
    $('[data-lock]').textContent=layer.locked ? 'Unlock' : 'Lock'
    $('.gif-layer-state').textContent=layer.hidden ? 'Hidden in preview and export.' : layer.locked ? 'Unlock to edit this layer.' : ''
    $('.text-styling').hidden=!text
    $('.graphic').hidden=text
    if (text) {
      style.sync()
      // The style editor owns font and effects. Motion may override these values.
      for (const k of ['opacity','angle']) {
        const input=$('[data-text='+k+']')
        input.value=Math.round(layer[k])
        input.previousElementSibling.value=input.value+input.dataset.unit
      }
    }
    const animated=image && !!assets.get(layer.asset)?.frames
    const naturalMotion=['star','sparkles','confetti','heart'].includes(kind)
    const motion=layer.effect!=='none'
    // Native select popups don't consistently respect hidden on options.
    for (const option of textEffects) {
      if (text && !option.parentNode) effects.append(option)
      if (!text) option.remove()
    }
    const show={gray:image && 'filter' in canvas.getContext('2d'),crop:image,
      speed:animated || naturalMotion || motion,
      amount:naturalMotion || ['blur','pixelate'].includes(kind) || (motion && layer.effect!=='type'),
      ease:layer.keys.length>1,
      shadow:!['star','blur','pixelate'].includes(kind),
      aspect:['circle','box','blur','mask','pixelate','arrow'].includes(kind),
      thickness:['circle','box','stroke','arrow'].includes(kind),
      color:!image && !['blur','pixelate'].includes(kind),accent:kind==='confetti' || layer.effect==='party'}
    for (const input of fields) {
      const k=input.dataset.prop
      input.closest('label').hidden=show[k]===false
      if (document.activeElement===input && input.type==='number') continue
      if (input.type==='checkbox') input.checked=layer[k]
      else input.value=typeof layer[k]==='number' ? Math.round(layer[k]*factor(k)*100)/100 : layer[k]
    }
    const jump=$('[data-jump]')
    jump.replaceChildren(new Option('Keyframes',''),...layer.keys.map(k=>new Option('Frame '+k.frame,k.frame)))
    jump.hidden=!layer.keys.length
    $('[data-unkey]').hidden=!layer.keys.some(k=>k.frame===position)
    selection()
  }
  function drag(x,y) {
    const bound=v=>Math.max(0,Math.min(100,v))
    edit({x:bound(x),y:bound(y)},'drag')
  }
  function drawStroke(e,rect) {
    const w=canvas.width,h=canvas.height
    const x=(e.clientX-rect.left)*w/rect.width,y=(e.clientY-rect.top)*h/rect.height
    const points=[[x,y]]
    const ctx=canvas.getContext('2d')
    const move=(dx,dy)=>{
      if (points.length>=2000) return
      ctx.save()
      ctx.strokeStyle='#ffce54'
      ctx.lineWidth=Math.max(1,edge*.015)
      ctx.lineCap='round'
      ctx.beginPath()
      ctx.moveTo(...points.at(-1))
      points.push([x+dx*w/rect.width,y+dy*h/rect.height])
      ctx.lineTo(...points.at(-1))
      ctx.stroke()
      ctx.restore()
    }
    move.end=()=>{
      drawing=false
      canvas.classList.remove('drawing')
      $('[data-tool=stroke]').setAttribute('aria-pressed','false')
      if (points.length<2) return update()
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
      const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2
      const width=Math.max(edge*.05,Math.max(...xs)-Math.min(...xs))
      const height=Math.max(edge*.05,Math.max(...ys)-Math.min(...ys))
      add(makeLayer('stroke',{x:cx/w*100,y:cy/h*100,size:width/edge,aspect:height/width,
        thickness:Math.min(20,edge*1.5/width),points:points.map(([a,b])=>[(a-cx)/width,(b-cy)/height])}))
    }
    return move
  }
  return {
    add,finish,assets,record,reserveOverlay,
    prepare(size,sequence,index) {
      frames=sequence
      edge=Math.min(size.width,size.height)
      position=Math.min(index===undefined ? position : index+1,frames.length)
      sync()
      return (canvas,i)=>renderLayers(canvas,layers,assets,frames,i)
    },
    preview(rects,canEdit,index) {
      if (rects) boxes=rects
      if (index!==undefined) {
        position=index+1
        timeline.cursor(position)
        if (canEdit && active()?.keys.length) sync()
      }
      editable=canEdit
      selection()
    },
    pointer(e) {
      if (!editable) return
      const rect=canvas.getBoundingClientRect(), sx=canvas.width/rect.width
      if (drawing) return drawStroke(e,rect)
      const i=pickText(boxes.map((box,i)=>layers[i]?.locked ? null : box),
        (e.clientX-rect.left)*sx,(e.clientY-rect.top)*canvas.height/rect.height,5*sx)
      if (i<0) return
      choose(i,false)
      const {x,y}=current()
      return (dx,dy)=>drag(x+100*dx/rect.width,y+100*dy/rect.height)
    },
    nudge(dx,dy) {
      if (!active() || !panel.open || active().locked) return false
      const {x,y}=current()
      drag(x+dx,y+dy)
      finish()
      return true
    },
    state:()=>layers,
    active,
    insert(items,images) {
      record()
      const ids=new Map()
      let id=Math.max(-1,...assets.keys())+1
      for (const [old,image] of images) {
        ids.set(old,id)
        assets.set(id++,image)
      }
      for (const layer of items) {
        if (layer.kind==='image') layer.asset=ids.get(layer.asset)
        layers.push(layer)
      }
      selected=layers.length-1
      panel.open=true
      style.tab('Font')
      update(Math.min(active().first-1,frames.length-1))
    },
    load(items){layers=items;selected=items.length-1;panel.open=!!items.length},
    reset(){
      drawing=false
      canvas.classList.remove('drawing')
      $('[data-tool=stroke]').setAttribute('aria-pressed','false')
      layers=[]
      selected=-1
      boxes=[]
      past.length=future.length=0
      finish()
      assets.clear()
      style.reset()
      sync()
    }
  }
}
