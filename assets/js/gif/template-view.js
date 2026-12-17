import {inspectTemplate} from './templates.js'
import {assetPixels,overlayBudget} from './media.js'
import {renderLayers} from './art.js'
import {message} from '../shared/controls.js'

export function templateView(root,apply) {
  const $=s=>root.querySelector(s)
  const dialog=$('#gif-template-preview')
  const input=$('#gif-template-file')
  const status=dialog.querySelector('[role=status]')
  const canvas=dialog.querySelector('canvas')
  const confirm=$('#gif-import-apply')
  const properties=$('.import-fields')
  const refresh=$('#gif-import-refresh')
  const play=$('#gif-import-play')
  let job,template,timer,sequence,position
  function pause() {
    clearTimeout(timer)
    timer=null
    play.textContent='Play'
  }
  function draw() {
    canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
    renderLayers(canvas,template.layers,template.assets,sequence,position)
  }
  function tick() {
    draw()
    play.textContent='Pause'
    timer=setTimeout(()=>{
      position=(position+1)%sequence.length
      tick()
    },Math.max(35,sequence[position].delay))
  }
  play.onclick=()=>timer ? pause() : tick()
  function cancel() {
    pause()
    job?.abort()
    job=null
    template=null
    properties.replaceChildren()
    refresh.onclick=null
    dialog.close()
  }
  dialog.oncancel=e=>{e.preventDefault();cancel()}
  $('#gif-import-cancel').onclick=cancel

  function display(data) {
    pause()
    template=data
    const {format,layers,assets,media,count,duration,width,height}=data
    const scale=Math.min(1,480/Math.max(width,height))
    canvas.width=Math.max(1,Math.round(width*scale))
    canvas.height=Math.max(1,Math.round(height*scale))
    const delays=media && assets.get(0).frames
    let start=0
    sequence=Array.from({length:count},(_,i)=>{
      const delay=delays ? delays[i].delay : duration/count
      const frame={start,delay}
      start+=delay
      return frame
    })
    position=0
    draw()
    canvas.hidden=false
    play.hidden=count<=1
    if (count>1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) tick()
    const motion=count>1 ? ' · '+Number((duration/1000).toFixed(2))+' s' : ''
    $('#gif-import-title').textContent=format+motion
    const summary=media ? (count>1 ? 'Animated overlay' : 'Image overlay')+' · Move, resize, rotate, crop and adjust opacity or timing.' :
      layers.length+' editable layer'+(layers.length===1 ? '' : 's')+'. Imports layers and keyframes only. The original background stays out of your edit.'
    message(status,summary)
    confirm.textContent=media ? 'Import overlay' : 'Import layers'
    confirm.disabled=confirm.hidden=false
    refresh.hidden=true
  }
  function controls(data,signal) {
    if (!data.controls?.length) return
    const hint=document.createElement('p')
    hint.textContent='Customize before importing. The result becomes one rendered layer.'
    properties.append(hint)
    for (const control of data.controls) {
      const label=document.createElement('label'),field=document.createElement('input')
      label.textContent=control.type==='text' ? 'Message' : 'Color'
      field.type=control.type
      field.value=control.value
      field.maxLength=500
      field.oninput=()=>{
        control.set(field.value)
        pause()
        confirm.disabled=true
        refresh.hidden=false
      }
      label.append(field)
      properties.append(label)
    }
    refresh.onclick=async()=>{
      refresh.disabled=properties.inert=true
      try {
        const next=await data.build()
        signal.throwIfAborted()
        display(next)
      } catch {
        if (!signal.aborted) message(status,'Could not render these changes. Try a different value.','error')
      } finally { if (!signal.aborted) refresh.disabled=properties.inert=false }
    }
  }
  function error(text) {
    pause()
    confirm.disabled=confirm.hidden=true
    message(status,text,'error')
  }
  async function open(file) {
    job=new AbortController()
    const {signal}=job
    confirm.disabled=confirm.hidden=true
    refresh.hidden=canvas.hidden=play.hidden=true
    refresh.disabled=properties.inert=false
    $('#gif-import-title').textContent=file.name
    message(status,'Checking this file on your device…')
    dialog.showModal()
    try {
      const data=await inspectTemplate(file,signal,(i,n,label)=>{
        if (!signal.aborted) message(status,label+' · '+i+' / '+n)
      })
      signal.throwIfAborted()
      if (assetPixels(data.assets)>overlayBudget) throw new Error('This template is too large. Try fewer frames or smaller dimensions.')
      display(data)
      controls(data,signal)
    } catch (reason) {
      if (signal.aborted) return
      error(reason instanceof SyntaxError || reason instanceof TypeError || reason instanceof RangeError ?
        'Cannot read this template. Try a self-contained Lottie animation, a Jeerovan template or a rendered GIF.' : reason.message)
    }
  }
  confirm.onclick=()=>{
    try { apply(template); cancel() }
    catch (reason) { error(reason.message) }
  }
  for (const button of root.querySelectorAll('[data-import-template]')) button.onclick=()=>input.click()
  input.onchange=()=>{
    const file=input.files[0]
    input.value=''
    if (file) open(file)
  }
  return {cancel}
}
