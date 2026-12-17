import {drawFrame,seek} from './media.js'

export function player(root,text,onPhoto,onError) {
  const $ = selector=>root.querySelector(selector)
  const canvas = $('.gif-monitor canvas'), slider = $('#gif-position'), play = $('#gif-play')
  let settings, position = 0, render, timer, playing = false, drag

  function stop() {
    if (playing) text.preview(undefined,true)
    playing = false
    play.textContent = 'Play'
    clearTimeout(timer)
    render?.abort()
  }
  async function show(i) {
    render?.abort()
    render = new AbortController()
    const {signal} = render
    const {video,photos,frames,width,height,repeat} = settings
    const frame = frames[i]
    position = i
    slider.value = i
    $('#gif-number').textContent = (i+1)+' / '+frames.length
    if (video) $('#gif-time').textContent = frame.time.toFixed(2)+' s'
    else onPhoto(frame.index)
    try {
      const start = performance.now()
      if (video) await seek(video,frame.time,signal)
      signal.throwIfAborted()
      if (canvas.width!==width || canvas.height!==height) Object.assign(canvas,{width,height})
      const boxes = drawFrame(canvas,video || photos[frame.index].canvas,settings,i)
      text.preview(boxes,!playing,i)
      if (!playing) return
      if (repeat===-1 && i===frames.length-1) {
        stop()
        return
      }
      timer = setTimeout(()=>show((i+1)%frames.length),Math.max(0,frame.delay-(performance.now()-start)))
    } catch (error) {
      if (!signal.aborted) { stop(); onError(error.message) }
    }
  }
  slider.oninput = ()=>{ stop(); show(+slider.value) }
  play.onclick = ()=>{
    if (playing) { stop(); show(position); return }
    playing = true
    play.textContent = 'Pause'
    show(position===settings.frames.length-1 ? 0 : position)
  }
  canvas.onpointerdown = e=>{
    if (!settings || playing || e.button!==0 || drag) return
    const move = text.pointer(e)
    if (!move) return
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,move}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = e=>{
    if (drag?.id===e.pointerId) drag.move(e.clientX-drag.x,e.clientY-drag.y)
  }
  canvas.onlostpointercapture = ()=>{ drag?.move.end?.(); drag = null; text.finish() }
  canvas.onkeydown = e=>{
    const step = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if (step && !playing && settings && text.nudge(...step)) e.preventDefault()
  }
  return {
    stop,
    set(value,index) {
      stop()
      settings = value
      slider.disabled = play.disabled = !value || value.frames.length<2
      if (!value) {
        text.preview([],false)
        return
      }
      slider.max = value.frames.length-1
      show(Math.min(index ?? position,+slider.max))
    },
    select(index) {
      if (!settings) return
      stop()
      show(settings.frames.findIndex(frame=>frame.index===index))
    }
  }
}
