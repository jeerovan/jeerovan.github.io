import {message} from '../shared/controls.js'
import {fresh,grid} from './catalog.js'
import {checkSize,referenced,pixels} from './files.js'
import {paint,framesFor,clamp,resetMetrics} from './render.js'
import {view} from './view.js'
import {layerTools} from './layers.js'
import {library} from './library.js'
import {exportsPanel} from './exports.js'
import {timeline} from './timeline.js'
import {pointerTools} from './pointer.js'

export function memeMaker(root,sendPhotos) {
  root.classList.add('meme-maker')
  root.innerHTML=view()
  const $=selector=>root.querySelector(selector)
  const f=id=>$('#mm-'+id),btn=id=>$('[data-do="'+id+'"]')
  const canvas=$('.mm-board canvas'),dialog=$('dialog'),status=$('[role=status]')
  const undo=[],redo=[],assets=new Map()
  let id=0,timer,group,job
  const m={root,$,f,btn,canvas,assets,s:fresh(),index:0,selected:0,pi:0,zoom:1,mode:'',dirty:false,
    active:()=>m.s.layers[m.selected],panel:()=>m.s.panels[m.pi],asset:()=>assets.get(m.panel().id),
    addAsset(a){assets.set(++id,a);return id},
    notice,ask,run,on,bind,set,change,refresh,draw,stop:()=>{},saveDraft:()=>{},select,focus,
    show:(key,visible)=>f(key).hidden=!visible,
    label:(key,visible)=>f(key).parentElement.hidden=!visible}
  function notice(text='',kind='') {
    clearTimeout(timer)
    message(status,text,kind)
    $('.mm-notice').hidden=!text
    btn('stop').hidden=!job
    btn('dismiss').hidden=!!job
    if (!job && kind!=='error') timer=setTimeout(()=>notice(),6000)
  }
  function ask(title,description,build,apply='Apply') {
    dialog.querySelector('h2').textContent=title
    $('dialog p').textContent=description
    const fields=$('.mm-dialog-fields'),preview=$('dialog canvas')
    fields.replaceChildren()
    preview.className=''
    preview.onpointerdown=preview.onpointermove=null
    preview.hidden=true
    preview.width=1
    btn('apply').textContent=apply
    dialog.returnValue=''
    build?.(fields,preview)
    dialog.showModal()
    return new Promise(resolve=>dialog.onclose=()=>{
      preview.width=1
      preview.onpointerdown=preview.onpointermove=null
      fields.replaceChildren()
      resolve(dialog.returnValue==='ok')
    })
  }
  btn('apply').onclick=()=>dialog.close('ok')
  btn('close').onclick=()=>dialog.close()
  function cancel() {
    m.stop()
    job?.abort()
    if(dialog.open) dialog.close()
    notice()
  }
  btn('stop').onclick=cancel
  btn('dismiss').onclick=()=>notice()
  async function run(title,task) {
    if(job) return
    m.stop()
    job=new AbortController()
    const {signal}=job
    for(const el of root.querySelectorAll('.mm-grid,.mm-start,.mm-search,.mm-gallery')) el.inert=true
    notice(title)
    let result,error
    try {
      result=await task(signal,(i,total,name)=>notice((typeof name==='string'?name:title)+' '+i+' / '+total))
    } catch(e) {
      if(e.name!=='AbortError') error=e.name==='NotAllowedError'?'Access denied. Choose a file or use Download.':e.message
    } finally {
      job=null
      for(const el of root.querySelectorAll('[inert]')) el.inert=false
      notice(signal.aborted?'':error || result,error?'error':'success')
      prune()
    }
  }
  function on(name,fn) {
    btn(name).onclick=event=>{
      if(job) return
      try {fn(event)} catch(e) {notice(e.message,'error')}
    }
  }
  function set(name,value) {
    const el=f(name)
    if(el.type==='checkbox') el.checked=value
    else if(el.value!==String(value)) el.value=value
  }
  function bind(name,fn,event) {
    const el=f(name)
    el['on'+(event || (el.type==='range'?'input':'change'))]=()=>{
      if(job) return
      const v=el.type==='checkbox'?el.checked:['range','number'].includes(el.type)?el.valueAsNumber:el.value
      if(typeof v==='number' && (!Number.isFinite(v) || !el.validity.valid)) {
        notice('Check the allowed range for this field.','error')
        refresh()
        return
      }
      try {fn(v,el)} catch(e){notice(e.message,'error');refresh()}
    }
  }
  function focus(id) {
    f(id).open=true
    f(id).scrollIntoView({block:'nearest'})
  }
  function snapshot(){return structuredClone({s:m.s,selected:m.selected,pi:m.pi,index:m.index,dirty:m.dirty})}
  function prune() {
    const keep=new Set()
    let total=0
    function include(s) {
      for(const k of referenced(s)) if(!keep.has(k)) {
        total+=pixels(assets.get(k))
        keep.add(k)
      }
    }
    include(m.s)
    for(const history of [redo,undo]) {
      for(let i=history.length-1;i>=0;i--) {
        include(history[i].s)
        if(total>80000000) {history.splice(0,i+1);return prune()}
      }
    }
    for(const k of assets.keys()) if(!keep.has(k)) assets.delete(k)
  }
  function check(s) {
    checkSize(s.width,s.height)
    grid(s)
    if(s.panels.length>12 || s.layers.length>120) throw new Error('Use up to 12 panels and 120 layers.')
    if([...referenced(s)].reduce((n,id)=>n+pixels(assets.get(id)),0)>48000000)
      throw new Error('These pictures exceed the working memory limit. Use smaller pictures or shorter clips.')
  }
  function change(fn,key=null,rebuild=false) {
    m.stop()
    const before=snapshot()
    try {fn();check(m.s)} catch(e){Object.assign(m,before);prune();throw e}
    if(!key || key!==group) undo.push(before)
    group=key
    if(undo.length>60) undo.shift()
    redo.length=0
    m.dirty=true
    f('size').textContent=''
    if(rebuild) prune()
    refresh(rebuild)
    m.saveDraft()
  }
  for(const event of ['change','focusout','pointerup','pointercancel']) root.addEventListener(event,()=>{group=null})
  function restore(from,to) {
    if(!from.length) return
    m.stop()
    group=null
    to.push(snapshot())
    Object.assign(m,from.pop())
    f('size').textContent=''
    refresh(true)
    m.saveDraft()
  }
  on('undo',()=>restore(undo,redo))
  on('redo',()=>restore(redo,undo))
  root.addEventListener('keydown',e=>{
    if(job || dialog.open || e.target.matches('input,select,textarea')) return
    if((e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      btn(e.shiftKey || e.key==='y'?'redo':'undo').click()
    }
  })
  function select(i) {
    if(i===m.selected) return
    m.selected=i
    group=null
    refresh()
  }
  function draw() {
    const {s,frames}=m
    const factor=Math.min(1,1152*m.zoom/Math.max(s.width,s.height))
    const w=Math.max(1,Math.round(s.width*factor)),h=Math.max(1,Math.round(s.height*factor))
    if(canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h}
    $('.mm-board').style.width=`${100*m.zoom}%`
    $('.mm-board').style.setProperty('--mm-ratio',w/h)
    $('.mm-board').style.maxWidth=`${Math.max(150,Math.min(750,innerHeight*.56)*w/h)*m.zoom}px`
    m.hit=paint(canvas,s,assets,frames,m.index)
    const box=m.hit.boxes[m.selected],sel=$('.mm-selection')
    m.radius(box?.arc)
    sel.hidden=!box || m.playing || !!m.mode || m.active()?.locked
    if(!sel.hidden) Object.assign(sel.style,{left:box.x/w*100+'%',top:box.y/h*100+'%',width:box.w/w*100+'%',
      height:box.h/h*100+'%',transform:`translate(-50%,-50%) rotate(${box.angle}rad)`})
    const warnings=[]
    if(s.animated && m.active() && m.active().first>m.frames.length) warnings.push('This layer starts after the last frame. Adjust its timing.')
    if(m.hit.tiny) warnings.push('Small text. Shorten a caption or enlarge its box.')
    if(s.animated && s.duration*s.fps>240) warnings.push('Playback is limited to 240 frames.')
    if(m.mode) warnings.push({pan:'Drag a panel to frame it.',draw:'Draw on the preview.',sample:'Tap the preview to pick a color.'}[m.mode])
    f('warning').textContent=warnings.join(' ')
    m.updateFrame()
  }
  function refresh(rebuild=false) {
    const {s}=m
    m.frames=framesFor(s)
    m.index=clamp(m.index,0,m.frames.length-1)
    m.pi=clamp(m.pi,0,s.panels.length-1)
    m.selected=clamp(m.selected,0,s.layers.length-1)
    f('title').textContent=s.layout
    f('info').textContent=`${s.width} × ${s.height} px${s.transparent?' · Alpha':''}`
    btn('undo').disabled=!undo.length
    btn('redo').disabled=!redo.length
    m.syncLibrary()
    m.syncLayers(rebuild)
    m.syncTime()
    m.syncOutput()
    draw()
  }
  layerTools(m)
  library(m)
  timeline(m)
  exportsPanel(m,sendPhotos)
  pointerTools(m)
  notice()
  refresh(true)
  m.gallery()
  document.fonts.load('100px Anton').then(()=>{resetMetrics();m.resetThumbs();m.gallery();draw()}).catch(()=>notice('Using the system font.'))
  window.addEventListener('resize',()=>{if(!root.hidden) draw()})
  return {cancel}
}
