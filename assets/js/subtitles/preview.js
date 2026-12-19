import {displayText} from './model.mjs'

export function preview(get,read,info,update) {
  const mount=get('player')
  let element,until,frame,index=-1
  function show(row) {
    get('caption').textContent=row?displayText(row,get('mode').value) || 'No text for this version yet.':''
  }
  function tick() {
    if(!element) return
    const time=element.currentTime
    if(until!=null && time>=until) {
      element.pause()
      until=null
      return
    }
    const {rows}=read()
    if(!(rows[index]?.start<=time && time<rows[index].end)) index=rows.findIndex(c=>c.start<=time && c.end>time)
    show(rows[index])
  }
  function watch() {
    if(!element || element.paused) return
    if(until!=null && element.currentTime>=until) return tick()
    frame=requestAnimationFrame(watch)
  }
  function pause() {
    until=null
    cancelAnimationFrame(frame)
    element?.pause()
  }
  function seek(time) {
    pause()
    if(element && Number.isFinite(element.duration)) element.currentTime=Math.min(time,element.duration)
  }
  function detach() {
    pause()
    if(element) {
      element.onerror=element.ontimeupdate=element.onseeked=element.onloadedmetadata=element.onpause=null
      URL.revokeObjectURL(element.src)
      element.removeAttribute('src')
      element.load()
      element.remove()
      element=null
    }
    for(const key of ['set-start','set-end','play','detach','rate']) get(key).hidden=true
    get('attach').textContent='Add audio or video'
  }
  function attach(file) {
    detach()
    element=document.createElement(file.type.startsWith('audio/') || /\.(mp3|m4a|wav|flac|ogg)$/i.test(file.name)?'audio':'video')
    element.controls=true
    element.playsInline=true
    element.preload='metadata'
    element.onloadedmetadata=update
    element.onseeked=tick
    element.ontimeupdate=()=>{if(!element.paused) tick()}
    element.onpause=()=>{if(element.paused) {until=null;cancelAnimationFrame(frame)}}
    element.onerror=()=>{
      detach()
      update()
      info('This browser could not play the file. You can still edit the subtitles.','error')
    }
    element.src=URL.createObjectURL(file)
    mount.replaceChildren(element)
    element.defaultPlaybackRate=element.playbackRate=Number(get('speed').value)
    for(const key of ['set-start','set-end','play','detach','rate']) get(key).hidden=false
    get('attach').textContent='Change media'
  }
  get('detach').onclick=()=>{detach();update()}
  get('attach').onclick=()=>get('media').click()
  get('media').onchange=e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(file) attach(file)
  }
  get('speed').onchange=()=>element.playbackRate=Number(get('speed').value)
  get('play').onclick=async()=>{
    const {rows,index}=read()
    const row=rows[index]
    if(row.start>=element.duration) return info('This subtitle begins after playback ends.','warning')
    seek(row.start)
    until=row.end
    try {await element.play();watch()} catch {info('Could not play this subtitle. Check your media file.','error')}
  }
  detach()
  return {pause,seek,attach,detach,show,get time(){return element?.currentTime},get duration(){return element?.duration}}
}
