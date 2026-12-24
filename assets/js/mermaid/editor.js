import {studio,saveImage} from '../shared/studio.js'
import {parseFlow,serialize,arrange,shapes,maxNodes,maxEdges} from './flow.mjs'
import {boardSVG} from './board.js'

const examples={
  Flowchart:'flowchart LR\n  A([Order]) --> B{In stock?}\n  B -->|Yes| C[Pack]\n  B -->|No| D[Restock]',
  Sequence:'sequenceDiagram\n  Customer->>Shop: Place order\n  Shop->>Warehouse: Reserve item\n  Warehouse-->>Shop: Confirmed\n  Shop-->>Customer: Send receipt',
  Class:'classDiagram\n  Customer "1" --> "*" Order\n  Order "*" --> "*" Product\n  class Order {\n    +int id\n    +submit()\n  }',
  Timeline:'timeline\n  title Release plan\n  January : Research\n  February : Prototype\n  March : Launch'
}

export function mermaidEditor(root){
  const {get,save,say,error,open}=studio(root,'mermaid',`
    <link rel="stylesheet" href="/assets/css/mermaid.css">
    <div class="row spread">
      <div class="row"><button data-browse>Open file</button>
        <select aria-label="New diagram" data-new><option value="">New diagram…</option><option value="blank">Blank flowchart</option>${Object.keys(examples).map(s=>`<option>${s}</option>`).join('')}</select>
        <button data-undo>Undo</button><button data-redo>Redo</button>
      </div>
      <div class="modes"><button data-board>Board</button><button data-preview>Preview</button></div>
    </div>
    <div class="mm-tools row">
      ${Object.entries(shapes).map(([id,[,,name]])=>`<button draggable="true" data-shape="${id}">${name}</button>`).join('')}
      <button data-fit>Arrange</button>
    </div>
    <small class="mm-tip"></small>
    <div class="mm-window scroll">
      <div class="mm-board"></div><img alt="Rendered Mermaid diagram" class="mm-picture" hidden>
    </div>
    <div class="mm-edit row" hidden>
      <label>Label<input maxlength="80" data-label></label>
      <label>Shape<select data-type>${Object.entries(shapes).map(([id,[,,name]])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
      <button data-connect>Connect</button><button data-delete>Delete</button>
    </div>
    <div class="row spread">
      <div class="row mm-zoom"><button data-minus aria-label="Zoom out">−</button><button data-reset title="Fit diagram">100%</button><button data-plus aria-label="Zoom in">+</button></div>
      <div class="row"><button data-mmd>Download MMD</button><button data-svg>Download SVG</button><button data-png class="primary">Download PNG</button></div>
    </div>
    <label>Mermaid source<textarea spellcheck="false" rows="7"></textarea></label>
    <iframe sandbox="allow-scripts" title="Isolated Mermaid renderer" class="mm-frame"></iframe>`)
  const source=get('textarea'),board=get('.mm-board'),picture=get('img'),viewport=get('.mm-window')
  const label=get('[data-label]'),type=get('[data-type]'),frame=get('iframe')
  const undo=[],redo=[]
  let graph,selected,connecting,drag,visual=true,zoom=1,filename='diagram'
  let revision=0,timer,timeout,ready,svg,url,previous,previousWidth
  const node=()=>graph?.nodes.find(n=>n.id===selected)
  const item=()=>node()||graph?.edges[selected]
  function controls(){
    const current=item()
    get('[data-undo]').disabled=!undo.length
    get('[data-redo]').disabled=!redo.length
    get('[data-board]').disabled=!graph
    get('[data-board]').setAttribute('aria-pressed',visual)
    get('[data-preview]').setAttribute('aria-pressed',!visual)
    get('.mm-tools').hidden=board.hidden=!visual
    get('.mm-edit').hidden=!visual||!current
    get('[data-connect]').hidden=type.parentNode.hidden=!node()
    get('[data-connect]').textContent=connecting?'Cancel connection':'Connect'
    label.value=current?.text||''
    type.value=current?.shape||''
    get('[data-svg]').disabled=get('[data-png]').disabled=visual?!graph.nodes.length:!svg
    get('.mm-tip').textContent=!visual?(graph?'Preview uses Mermaid’s automatic layout.':'Edit the Mermaid source below. The board is available for simple flowcharts.'):
      connecting?'Select the destination shape.':'Drag or tap a shape to add it. Select a shape or arrow to edit it.'
  }
  function scale(value){
    zoom=Math.min(3,Math.max(.25,value))
    get('[data-reset]').textContent=Math.round(zoom*100)+'%'
    if(visual) board.style.zoom=zoom
    else if(picture.naturalWidth) picture.style.width=picture.naturalWidth*zoom+'px'
  }
  function paint(){
    board.innerHTML=boardSVG(graph,Math.min(760,viewport.clientWidth||760))
    const target=selected==null?null:board.querySelector(node()?'[data-node="'+selected+'"]':'[data-edge="'+selected+'"]')
    target?.classList.add('picked')
    scale(zoom)
  }
  function fit(){
    if(!viewport.clientWidth) return
    const width=visual?board.querySelector('svg')?.viewBox.baseVal.width:picture.naturalWidth
    if(width) scale(Math.min(1,(viewport.clientWidth-(visual?0:24))/width))
  }
  new ResizeObserver(entries=>{
    if(!root.hidden&&entries[0].contentRect.width!==previousWidth){
      previousWidth=entries[0].contentRect.width
      if(visual) paint()
      fit()
    }
  }).observe(viewport)
  function reset(){
    clearTimeout(timer)
    clearTimeout(timeout)
    revision++
    if(url) URL.revokeObjectURL(url)
    url=svg=null
    picture.hidden=true
    picture.removeAttribute('src')
    say()
  }
  function fail(message){
    svg=null
    picture.hidden=true
    controls()
    say(message,'error')
    get('.mm-tip').textContent=message
  }
  function preview(){
    const id=revision
    if(!source.value.trim()) return fail('Enter some Mermaid code to preview it.')
    if(source.value.length>50000) return fail('Use a diagram under 50,000 characters.')
    if(!ready){
      ready=new Promise(resolve=>frame.onload=resolve)
      frame.src=new URL('./frame.html',import.meta.url)
    }
    get('.mm-tip').textContent='Rendering Mermaid…'
    timeout=setTimeout(()=>{
      if(id!==revision) return
      ready=null
      revision++
      fail('Rendering timed out. Try a smaller diagram or reload.')
    },15000)
    ready.then(()=>{
      if(id===revision) frame.contentWindow.postMessage({id,source:source.value},'*')
    })
  }
  window.addEventListener('message',e=>{
    if(e.source!==frame.contentWindow||e.data?.id!==revision||visual) return
    clearTimeout(timeout)
    if(!e.data.svg) return fail(e.data.error||'Could not read this diagram.')
    svg=e.data.svg
    url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
    picture.src=url
  })
  picture.onload=()=>{
    if(!url||picture.src!==url) return
    picture.hidden=false
    fit()
    controls()
  }
  picture.onerror=()=>{if(url) fail('Could not display the diagram. Check the source.')}
  function show(boardMode,delay=0){
    reset()
    selected=connecting=drag=null
    visual=boardMode&&!!graph
    controls()
    if(visual){paint();fit();return}
    timer=setTimeout(preview,delay)
  }
  function remember(){
    if(previous===source.value) return
    undo.push(previous)
    if(undo.length>50) undo.shift()
    redo.length=0
    previous=source.value
  }
  function commit(){
    source.value=serialize(graph)
    remember()
    say()
    paint()
    controls()
  }
  function select(value){
    const from=node()
    if(connecting&&from&&typeof value==='string'&&value!==from.id){
      if(graph.edges.length>=maxEdges) return say('The board supports up to '+maxEdges+' arrows.','warning')
      if(graph.edges.some(e=>e.from===from.id&&e.to===value)) return say('These shapes are already connected.','warning')
      graph.edges.push({from:from.id,to:value,text:''})
      selected=graph.edges.length-1
      connecting=false
      commit()
      return
    }
    selected=value
    connecting=false
    paint()
    controls()
  }
  function add(shape,x,y){
    if(graph.nodes.length>=maxNodes) return say('The board supports up to '+maxNodes+' shapes.','warning')
    let i=1
    while(graph.nodes.some(n=>n.id==='N'+i)) i++
    selected='N'+i
    if(x===undefined){
      x=110
      y=76
      const right=Math.max(110,viewport.clientWidth/zoom-105)
      while(graph.nodes.some(n=>Math.abs(n.x-x)<185&&Math.abs(n.y-y)<115)){
        x+=230
        if(x>right){x=110;y+=150}
      }
    }
    connecting=false
    graph.nodes.push({id:selected,shape,text:shapes[shape][2],x:Math.max(95,Math.round(x)),y:Math.max(60,Math.round(y))})
    commit()
    board.querySelector('.picked')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  for(const b of root.querySelectorAll('[data-shape]')){
    let touch,ghost
    b.onclick=e=>{if(!touch||e.detail===0) add(b.dataset.shape)}
    b.ondragstart=e=>e.dataTransfer.setData('application/x-shape',b.dataset.shape)
    b.onpointerdown=e=>{
      if(e.pointerType==='mouse'||!e.isPrimary) return
      b.setPointerCapture(e.pointerId)
      touch={x:e.clientX,y:e.clientY}
    }
    b.onpointermove=e=>{
      if(!touch||!b.hasPointerCapture(e.pointerId)) return
      if(!ghost){
        if(Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<8) return
        ghost=document.createElement('span')
        ghost.className='mm-ghost'
        ghost.textContent=b.textContent
        root.append(ghost)
      }
      ghost.style.left=e.clientX+'px'
      ghost.style.top=e.clientY+'px'
    }
    b.onpointerup=e=>{
      if(!touch) return
      if(!ghost){touch=null;return}
      const rect=viewport.getBoundingClientRect()
      if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom)
        add(b.dataset.shape,...point(e))
      ghost.remove()
      ghost=null
      setTimeout(()=>touch=null,350)
    }
    b.onpointercancel=()=>{ghost?.remove();ghost=touch=null}
  }
  function point(e){
    const rect=board.getBoundingClientRect()
    return [(e.clientX-rect.left)/zoom,(e.clientY-rect.top)/zoom]
  }
  viewport.ondragover=e=>{if(visual) e.preventDefault()}
  viewport.ondrop=e=>{
    e.preventDefault()
    const shape=e.dataTransfer.getData('application/x-shape')
    if(visual&&Object.hasOwn(shapes,shape)) add(shape,...point(e))
  }
  board.onpointerdown=e=>{
    if(e.button!==0||drag) return
    const el=e.target.closest('[data-node],[data-edge]')
    if(!el) return select(null)
    const id=el.dataset.node
    if(!id||connecting) return select(id??+el.dataset.edge)
    const [x,y]=point(e)
    select(id)
    drag={id:e.pointerId,dx:x-node().x,dy:y-node().y,moved:false}
    board.setPointerCapture(e.pointerId)
  }
  board.onpointermove=e=>{
    if(drag?.id!==e.pointerId||!visual||!node()) return
    drag.moved=true
    const [x,y]=point(e)
    node().x=Math.min(24000,Math.max(95,Math.round(x-drag.dx)))
    node().y=Math.min(17000,Math.max(60,Math.round(y-drag.dy)))
    paint()
  }
  board.onlostpointercapture=e=>{
    if(drag?.id!==e.pointerId) return
    const moved=drag.moved
    drag=null
    if(moved) commit()
  }
  label.onchange=()=>{
    if(!item()) return
    item().text=label.value.trim()||(node()?node().id:'')
    commit()
  }
  label.onkeydown=e=>{if(e.key==='Enter') label.blur()}
  type.onchange=()=>{node().shape=type.value;commit()}
  get('[data-delete]').onclick=()=>{
    if(node()){
      graph.nodes=graph.nodes.filter(n=>n.id!==selected)
      graph.edges=graph.edges.filter(e=>e.from!==selected&&e.to!==selected)
    }else graph.edges.splice(selected,1)
    selected=connecting=null
    commit()
  }
  get('[data-connect]').onclick=()=>{connecting=!connecting;controls()}
  get('[data-fit]').onclick=()=>{arrange(graph);commit()}
  get('[data-minus]').onclick=()=>scale(zoom-.25)
  get('[data-plus]').onclick=()=>scale(zoom+.25)
  get('[data-reset]').onclick=fit
  get('[data-preview]').onclick=()=>show(false)
  get('[data-board]').onclick=()=>{zoom=1;show(true)}
  source.oninput=()=>{
    remember()
    graph=parseFlow(source.value)
    show(false,350)
  }
  function restore(stack,other){
    other.push(source.value)
    previous=source.value=stack.pop()
    graph=parseFlow(previous)
    show(visual)
  }
  get('[data-undo]').onclick=()=>restore(undo,redo)
  get('[data-redo]').onclick=()=>restore(redo,undo)
  function start(text,name='diagram'){
    filename=name
    source.value=text.trim().replace(/^```mermaid\s*\n([\s\S]*?)\n```$/i,'$1')
    if(previous!==undefined) remember()
    previous=source.value
    graph=parseFlow(previous)
    zoom=1
    show(!!graph)
  }
  open('.mmd,.mermaid,.txt,.md',1,start)
  get('[data-new]').onchange=e=>{
    start(examples[e.target.value]||'flowchart TD')
    e.target.value=''
  }
  get('[data-mmd]').onclick=()=>save(filename+'.mmd',source.value,'text/plain;charset=utf-8')
  for(const fmt of ['png','svg']) get('[data-'+fmt+']').onclick=()=>saveImage(save,filename,fmt,visual?boardSVG(graph):svg).catch(error)
  start(innerWidth<600?examples.Flowchart.replace('LR','TD'):examples.Flowchart)
  return {refresh:()=>show(visual),cancel:reset}
}
