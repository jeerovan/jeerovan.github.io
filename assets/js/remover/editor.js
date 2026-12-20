import {photoTool,paint} from '../shared/photo-tool.js'
import {button,slider} from '../shared/local.js'
import {brush} from './brush.js'
import {fill,files} from './fill.js'

export function objectRemover(root,editImage) {
  const tool=photoTool(root,{key:'remover',files,model:'LaMa',suffix:'retouched',
    prompt:'Choose a photo to retouch',open,clear,body:`
    <div class="local-panel">
      <div class="row spread rm-bar">
        <div class="row">${button('brush','Brush')}${button('eraser','Erase')}${button('rect','Rectangle')}${button('pan','Pan')}</div>
        <div class="row">${button('less','−')}<output data-local="zoom">100%</output>${button('more','+')}</div>
      </div>
      ${slider('radius','Brush diameter',6,1,30)}
      <div class="photo-scroll" data-local="viewport"><div class="rm-layers">
        <canvas data-local="surface"></canvas>
        <canvas data-local="mask" aria-label="Paint over the object to remove"></canvas>
        <span data-local="cursor" hidden></span>
      </div></div>
      <div class="row rm-selection">${button('undo','Undo stroke')}${button('redo','Redo stroke')}${button('clear-mask','Clear selection')}</div>
      <p class="hint">Paint the object and its shadow. Erase to refine the selection. Remove distant objects one at a time.</p>
      <div class="row">${button('remove-object','Remove object',true)}${button('compare','Show original')}</div>
      <div class="row" data-local="history" hidden>${button('previous','Undo removal')}${button('next','Redo removal')}${button('reset','Reset photo')}</div>
    </div>`},editImage)
  const {get,output,report}=tool
  const surface=get('surface'),mask=get('mask'),layers=mask.parentElement,viewport=get('viewport')
  const ctx=surface.getContext('2d',{willReadFrequently:true})
  let original=false,zoom=1,undo=[],redo=[],applied=0
  const selection=brush(get,marked=>{
    get('remove-object').disabled=!marked
    if(marked && !tool.busy()) report('')
  })
  function compare(show) {
    original=show
    tool.source().hidden=!show
    mask.hidden=surface.hidden=show
    get('cursor').hidden=true
    get('compare').textContent=show?'Show edited':'Show original'
    get('compare').setAttribute('aria-pressed',String(show))
    if(show) get('remove-object').disabled=true
    else get('remove-object').disabled=get('clear-mask').disabled
  }
  function sync() {
    get('previous').disabled=!undo.length
    get('next').disabled=!redo.length
    get('history').hidden=!applied && !redo.length
    get('compare').hidden=!applied
    output(applied?surface:null)
  }
  function resize(next) {
    const x=(viewport.scrollLeft+viewport.clientWidth/2)/layers.offsetWidth
    const y=(viewport.scrollTop+viewport.clientHeight/2)/layers.offsetHeight
    zoom=next
    layers.style.width=100*zoom+'%'
    get('zoom').textContent=Math.round(100*zoom)+'%'
    get('more').disabled=zoom>=8
    get('less').disabled=zoom<=1
    viewport.scrollLeft=x*layers.offsetWidth-viewport.clientWidth/2
    viewport.scrollTop=y*layers.offsetHeight-viewport.clientHeight/2
  }
  function clear() {
    selection.reset()
    undo=[]
    redo=[]
    applied=0
    tool.source()?.remove()
    surface.width=surface.height=mask.width=mask.height=1
  }
  function open(image) {
    layers.prepend(image)
    surface.width=mask.width=image.width
    surface.height=mask.height=image.height
    paint(surface,image)
    selection.select('brush')
    compare(false)
    resize(1)
    viewport.scrollTop=viewport.scrollLeft=0
    sync()
  }
  function restore(from,to,step) {
    const {x,y,before}=from.pop()
    to.push({x,y,before:ctx.getImageData(x,y,before.width,before.height)})
    ctx.putImageData(before,x,y)
    applied+=step
    selection.reset()
    compare(false)
    sync()
    report('')
  }
  get('previous').onclick=()=>restore(undo,redo,-1)
  get('next').onclick=()=>restore(redo,undo,1)
  get('reset').onclick=()=>{
    undo=[]
    redo=[]
    applied=0
    paint(surface,tool.source())
    selection.reset()
    compare(false)
    sync()
    report('')
  }
  get('compare').onclick=()=>compare(!original)
  get('less').onclick=()=>resize(zoom/2)
  get('more').onclick=()=>resize(zoom*2)
  get('less').setAttribute('aria-label','Zoom out')
  get('more').setAttribute('aria-label','Zoom in')
  get('remove-object').onclick=()=>tool.run(async signal=>{
    const patch=await fill(surface,mask,tool,signal)
    undo.push(patch)
    redo=[]
    applied++
    // Keep undo history proportional to the edited area, up to 64 MiB.
    let bytes=0
    for(let i=undo.length-1;i>=0;i--) {
      bytes+=undo[i].before.data.byteLength
      if(bytes>64*1024*1024 || undo.length-i>20) {undo.splice(0,i+1);break}
    }
    selection.reset()
    sync()
    return 'Object removed. Compare the result or select the next area.'
  })
  return tool
}
