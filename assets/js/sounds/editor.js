import {read,write} from '../data/cache.mjs'
import {panel,status} from '../data/view.js'
import {operation} from '../data/browse.mjs'
import {decode} from '../audio/recording.js'
import {downloadFile} from '../shared/controls.js'
import {generate,engine,render,waveFile,types,scenes} from './mix.js'
import {template,layerRow} from './view.js'
import {library} from './library.js'

export function sounds(root,send) {
  root.classList.add('sounds')
  const get=panel(root,'sounds',template)
  const output=engine(),job=operation()
  const layers=[],play=get('.mix-play'),message=get('.mix-state'),timer=get('.mix-timer')
  const result=get('.mix-result'),file=get('input[type=file]'),restore=get('.mix-restore')
  const effects=library(get,addFile,pause)
  let playing=false,deadline,alarm,busy=false,revision=0
  function update() {
    play.textContent=playing?'Pause mix':'Play mix'
    play.disabled=!layers.length
    for(const b of root.querySelectorAll('[data-out]')) b.disabled=busy||!layers.length
    get('.mix-save').disabled=!layers.length||layers.some(l=>!l.builtin)
    restore.disabled=!Array.isArray(read('sound-presets'))
  }
  function show() {
    get('.mix-layers').replaceChildren(...layers.map(l=>layerRow(l,output.level,remove)))
    for(const b of root.querySelectorAll('.sound-bank button')) b.setAttribute('aria-pressed',layers.some(l=>l.builtin&&l.name===b.textContent))
    update()
  }
  function resetTimer() {
    clearTimeout(alarm)
    document.removeEventListener('visibilitychange',check)
    deadline=0
  }
  function check() {
    if(deadline&&Date.now()>=deadline) {
      timer.value='0'
      pause()
      status(message,'Sleep timer finished.')
    }
  }
  timer.onchange=()=>{
    resetTimer()
    if(playing&&+timer.value) {
      const ms=+timer.value*60000
      deadline=Date.now()+ms
      alarm=setTimeout(check,ms)
      document.addEventListener('visibilitychange',check)
    }
  }
  function pause() {
    resetTimer()
    playing=false
    output.pause()?.catch(()=>{})
    update()
  }
  play.onclick=async()=>{
    if(playing) return pause()
    effects.stop()
    status(message,'')
    playing=true
    update()
    timer.onchange()
    try {await output.play(layers)}
    catch {
      output.close()
      pause()
      status(message,'Playback unavailable. Tap Play mix to retry.','error')
    }
  }
  function remove(layer) {
    output.remove(layer)
    layers.splice(layers.indexOf(layer),1)
    if(!layers.length) pause()
    show()
  }
  const full='Remove a layer to add another sound.'
  function push(layer) {
    layers.push(layer)
    output.add(layer)
    show()
    status(message,layer.builtin?'':'Added '+layer.name+'. Save settings is available for built-in loops.')
  }
  function preset(pairs) {
    if(layers.some(l=>!l.builtin)&&!confirm('Replace the current mix, including imported layers?')) return
    job.stop()
    effects.cancel()
    for(const l of layers) output.remove(l)
    layers.length=0
    for(const [name,volume] of pairs) push({name,volume,builtin:true,buffer:generate(name)})
    if(!pairs.length) {pause();show();status(message,'Choose a sound to start mixing.')}
  }
  for(const b of root.querySelectorAll('.presets button')) b.onclick=()=>preset(scenes[b.textContent])
  for(const b of root.querySelectorAll('.sound-bank button')) b.onclick=()=>{
    const name=b.textContent,item=layers.find(l=>l.builtin&&l.name===name)
    if(item) remove(item)
    else if(layers.length>=6) status(message,full,'error')
    else push({name,volume:45,builtin:true,buffer:generate(name)})
  }
  get('.mix-reset').onclick=()=>preset([])
  get('.mix-save').onclick=()=>{
    write('sound-presets',layers.map(l=>[l.name,l.volume]))
    update()
    status(message,'Saved in this browser.')
  }
  restore.onclick=()=>{
    const saved=read('sound-presets')
    if(Array.isArray(saved)&&saved.length<=6&&saved.every(l=>Array.isArray(l)&&types.includes(l[0])&&Number.isInteger(l[1])&&l[1]>=0&&l[1]<=100)) preset(saved)
  }
  async function addFile(input,signal) {
    if(layers.length>=6) throw Error(full)
    const used=layers.reduce((n,l)=>n+l.buffer.length*l.buffer.numberOfChannels*4,0)
    const buffer=await decode(input,signal,96*1024*1024-used)
    signal.throwIfAborted()
    if(layers.length>=6) throw Error(full)
    push({name:input.name,volume:45,buffer})
    message.scrollIntoView({block:'nearest'})
  }
  get('.pick-sound').onclick=()=>file.click()
  file.onchange=async()=>{
    const input=file.files[0]
    file.value=''
    if(!input) return
    const signal=job.start(40000)
    status(message,'Opening audio…')
    try {
      await addFile(input,signal)
    } catch(e) {
      if(!signal.aborted||signal.reason==='timeout') status(message,e.message||'Try a shorter audio file.','error')
    }
  }
  for(const button of root.querySelectorAll('[data-out]')) button.onclick=async()=>{
    if(!layers.some(l=>l.volume)) return status(result,'Turn up a layer before exporting.','error')
    busy=true
    update()
    const version=revision
    status(result,'Rendering mix…')
    try {
      const buffer=await render(layers,+get('.mix-length').value)
      if(version!==revision) return
      status(result,'')
      const target=button.dataset.out
      if(target==='video') return send(target,buffer)
      const blob=waveFile(buffer)
      if(target==='wav') downloadFile({name:blob.name,blob},result)
      else send(target,blob)
    } catch {if(version===revision) status(result,'Could not render. Try a shorter mix.','error')}
    finally {busy=false;update()}
  }
  preset(scenes.Relax)
  return {refresh:update,cancel(){
    revision++
    job.stop()
    effects.cancel()
    resetTimer()
    output.close()
    playing=false
    status(message,'')
    status(result,'')
  }}
}
