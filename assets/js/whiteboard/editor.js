import {panel,status} from '../data/view.js'
import {downloadFile} from '../shared/controls.js'
import {width,height,maxStroke,shapes,drawing,paint} from './drawing.mjs'

const paths={
  Pen:'M4 20l1-5L17 3a2 2 0 0 1 3 3L8 18zM14 6l4 4',
  Line:'M4 20L20 4',
  Arrow:'M4 20L20 4M8 4h12v12',
  Rectangle:'M3 5h18v14H3z',
  Ellipse:'M21 12a9 7 0 1 1-18 0 9 7 0 1 1 18 0',
  Eraser:'M3 14L14 3l7 7-10 10H8zM8 9l7 7m-4 4h10',
  Undo:'M9 4L3 10l6 6M3 10h11a6 6 0 0 1 6 6v3',
  Redo:'M15 4l6 6-6 6m6-6H10a6 6 0 0 0-6 6v3'
}
const colors={Black:'#252b30',Blue:'#2166bb',Red:'#c83840',Green:'#158355'}
const icon=name=>`<button type="button" aria-label="${name}" title="${name}" data-action="${name}">
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg></button>`

export function sharedWhiteboard(root){
  root.classList.add('whiteboard','connected-tool')
  const get=panel(root,'whiteboard',`
    <link rel="stylesheet" href="/assets/css/whiteboard.css">
    <div class="pair-slot"></div>
    <div class="drawing" hidden>
      <div class="drawing-tools">
        <div class="pens" role="group" aria-label="Drawing tools">${shapes.map(icon).join('')}</div>
        <div class="inks" role="group" aria-label="Ink and thickness">
          ${Object.entries(colors).map(([name,color])=>`<button aria-label="${name}" title="${name}" data-color="${color}" style="--ink-color:${color}"></button>`).join('')}
          <input type="color" value="${colors.Black}" aria-label="Custom color" title="Custom color">
          <input type="range" min="2" max="30" step="2" value="10" aria-label="Thickness" title="Thickness">
        </div>
      </div>
      <canvas data-paper width="1" height="1" aria-label="Shared drawing area"></canvas>
      <div class="drawing-actions">
        ${icon('Undo')}${icon('Redo')}
        <button data-clear>Clear</button>
        <button data-save class="primary">Save PNG</button>
      </div>
      <div class="data-row">
        <small role="status"></small>
        <small data-peer hidden>Drawing on the other device…</small>
      </div>
    </div>`)
  const board=get('.drawing'),canvas=get('[data-paper]'),note=get('small'),peer=get('[data-peer]')
  const undo=get('[data-action="Undo"]'),redo=get('[data-action="Redo"]')
  const save=get('[data-save]'),clear=get('[data-clear]')
  const ink=get('input[type=color]'),size=get('input[type=range]')
  const pens=Array.from(get('.pens').children),palette=root.querySelectorAll('[data-color]')
  const base=document.createElement('canvas')
  let channel,state,me,tool='Pen',pointer,frame,rendered=-1,paused=false
  const moves=[]
  function select(name){
    tool=name
    for(const button of pens) button.setAttribute('aria-pressed',button.dataset.action===name)
    for(const button of palette) button.setAttribute('aria-pressed',button.dataset.color===ink.value)
    canvas.style.cursor=paused?'default':name==='Eraser'?'cell':'crosshair'
  }
  for(const button of pens) button.onclick=()=>select(button.dataset.action)
  ink.oninput=()=>select(tool==='Eraser'?'Pen':tool)
  for(const button of palette) button.onclick=()=>{
    ink.value=button.dataset.color
    ink.oninput()
  }
  select(tool)

  // Cache the finished layer so moving a pointer only redraws live strokes.
  function hasMarks(){
    return state.history.some(list=>list.length)||state.active.some(Boolean)
  }
  function render(force=false){
    if(!state||(!force&&board.parentElement.hidden)) return
    if(canvas.width!==width){
      canvas.width=base.width=width
      canvas.height=base.height=height
    }
    if(rendered!==state.revision){
      const background=base.getContext('2d')
      background.fillStyle='#fff'
      background.fillRect(0,0,width,height)
      for(const mark of state.layers()) paint(background,mark)
      rendered=state.revision
    }
    const ctx=canvas.getContext('2d')
    ctx.drawImage(base,0,0)
    for(const mark of state.active) if(mark) paint(ctx,mark)
    peer.hidden=paused||!state.active[1-me]
    undo.disabled=paused||!!state.active[me]||!state.history[me].length
    redo.disabled=paused||!!state.active[me]||!state.redo[me].length
    save.disabled=!hasMarks()
    clear.disabled=paused||save.disabled
  }
  function schedule(){
    if(!board.parentElement.hidden&&!frame) frame=requestAnimationFrame(()=>{
      frame=null
      flush()
      render()
    })
  }
  function send(action,...args){
    if(paused||!state||channel.readyState!=='open') return
    const packet=[state.epoch,action,...args]
    if(!state.apply(me,packet)) return
    channel.send(JSON.stringify(packet))
  }
  function flush(){
    if(moves.length) send('move',...moves.splice(0))
  }
  function release(){
    const id=pointer
    pointer=null
    moves.length=0
    if(id!=null&&canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  function finish(){
    if(pointer==null) return
    flush()
    release()
    send('end',state.next)
    schedule()
  }
  function coords(event){
    const box=canvas.getBoundingClientRect()
    const scale=(value,max)=>Math.round(Math.min(1,Math.max(0,value))*max)
    return [scale((event.clientX-box.left)/box.width,width),scale((event.clientY-box.top)/box.height,height)]
  }
  function move(event){
    if(pointer!==event.pointerId) return
    const [x,y]=coords(event)
    const path=state.active[me].path,last=moves.length?moves:path
    if(x===last.at(-2)&&y===last.at(-1)) return
    moves.push(x,y)
    if(path.length+moves.length>=2*maxStroke) finish()
    else if(moves.length===128) flush()
    schedule()
  }
  canvas.onpointerdown=event=>{
    if(paused||channel?.readyState!=='open'||pointer!=null||event.button!==0||!event.isPrimary) return
    if(!state.canStart(me)) return status(note,'Board full. Save a PNG and clear the board to continue.','error')
    if(channel.bufferedAmount>512*1024) return status(note,'Waiting for the other device. Try again in a moment.','error')
    event.preventDefault()
    pointer=event.pointerId
    canvas.setPointerCapture(pointer)
    send('start',tool,ink.value,Number(size.value),...coords(event))
    status(note,'')
    schedule()
  }
  canvas.onpointermove=move
  canvas.onpointerup=event=>{if(event.pointerId===pointer){move(event);finish()}}
  canvas.onpointercancel=canvas.onlostpointercapture=event=>{if(event.pointerId===pointer) finish()}
  undo.onclick=()=>{send('undo');schedule()}
  redo.onclick=()=>{send('redo');schedule()}
  clear.onclick=()=>{
    if(!confirm('Clear the whiteboard for both devices? This cannot be undone.')) return
    release()
    send('clear')
    status(note,'Board cleared.')
    schedule()
  }
  save.onclick=()=>{
    flush()
    render()
    const current=channel
    canvas.toBlob(blob=>{
      if(current!==channel) return
      if(blob) downloadFile({name:'whiteboard.png',blob},note)
      else status(note,'Could not save the drawing. Try again.','error')
    },'image/png')
  }
  function pause(value){
    if(value&&channel) finish()
    paused=value
    for(const control of board.querySelectorAll('.drawing-tools button,.drawing-tools input')) control.disabled=value
    canvas.setAttribute('aria-disabled',String(value))
    select(tool)
    status(note,!channel?'Disconnected. This drawing is read-only.':paused?'Drawing paused. Waiting for the other device.':'')
    render(!channel)
  }
  function ready(stream,host){
    me=host?0:1
    channel=stream
    state=drawing()
    canvas.width=canvas.height=1
    board.hidden=false
    pause(false)
    channel.onmessage=({data})=>{
      if(typeof data!=='string'||data.length>2048) return
      let packet
      try{packet=JSON.parse(data)}catch{return}
      if(!state.apply(1-me,packet)) return
      if(packet[1]==='clear'){
        release()
        status(note,'The other device cleared the board.')
      }
      schedule()
    }
  }
  function disconnect(){
    channel.onmessage=null
    channel=null
    if(moves.length) state.apply(me,[state.epoch,'move',...moves])
    release()
    cancelAnimationFrame(frame)
    frame=null
    board.hidden=!hasMarks()
    // Paint the final frame even if the user was in another tool, then drop history.
    if(!board.hidden) pause(true)
    else canvas.width=canvas.height=1
    state=null
    rendered=-1
    base.width=base.height=1
  }
  // The call and standalone tool share one canvas, history and ordered channel.
  function mount(container=root){
    finish()
    container.append(board)
    render()
  }
  return {ready,disconnect,pause,show:render,hide:finish,mount}
}
