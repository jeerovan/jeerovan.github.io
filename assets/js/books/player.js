import {status} from '../data/view.js'
import {downloadFile} from '../shared/controls.js'
import {audioURL} from './catalog.mjs'
import {clock} from './view.js'

export function player(get,library) {
  const panel=get('.book-player'),message=get('.player-state'),audio=get('audio')
  const play=get('.play'),select=get('.chapters'),seek=get('.seek'),timer=get('.timer'),speed=get('.speed')
  let book,index=0,deadline,interval,objectURL,resume=0
  const download=get('.book-download'),fileState=get('.file-state')
  let transfer,lastSaved=0

  function point() {
    const track=book.tracks[index]
    return {file:track.file,number:index+1,label:track.label,time:Math.floor(resume||audio.currentTime)}
  }
  function remember() {
    if(!book || !audio.hasAttribute('src') || audio.error) return
    if(audio.ended && index===book.tracks.length-1) return library.remember(true)
    if(resume||audio.currentTime||index) library.remember()
  }
  function cancelDownload() {
    transfer?.abort()
    transfer=null
    download.textContent='Download MP3'
    status(fileState,'')
  }
  download.onclick=async()=>{
    if(transfer) return cancelDownload()
    const controller=transfer=new AbortController()
    const timer=setTimeout(()=>controller.abort('timeout'),120000)
    download.textContent='Cancel download'
    status(fileState,'Downloading this chapter…')
    try {
      const r=await fetch(audio.src,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
      if(!r.ok||r.headers.get('content-type')?.includes('text/')) throw Error()
      const blob=await r.blob()
      controller.signal.throwIfAborted()
      if(!blob.size) throw Error()
      downloadFile({name:book.tracks[index].file,blob},fileState)
    } catch {
      if(controller===transfer) status(fileState,'Could not download this chapter. Try the source link below.','error')
    } finally {
      clearTimeout(timer)
      if(controller===transfer) {
        transfer=null
        download.textContent='Download MP3'
      }
    }
  }

  function clearTimer() {
    clearInterval(interval)
    document.removeEventListener('visibilitychange',checkTimer)
    timer.value='0'
    deadline=0
  }
  function sleep() {
    clearTimer()
    audio.pause()
    status(message,'Sleep timer finished.')
  }
  function checkTimer() {
    if(deadline && Date.now()>=deadline) sleep()
  }
  timer.onchange=()=>{
    const value=timer.value
    clearTimer()
    timer.value=value
    if(+value) {
      deadline=Date.now()+Number(value)*60000
      interval=setInterval(checkTimer,1000)
      document.addEventListener('visibilitychange',checkTimer)
    }
  }
  function update() {
    const length=Number.isFinite(audio.duration)?audio.duration:book?.tracks[index].seconds||0
    const time=resume||audio.currentTime
    seek.max=length||1
    seek.value=time
    seek.disabled=!length
    get('.time span').textContent=clock(time)
    get('.time span:last-child').textContent=length?clock(length):'—'
    seek.setAttribute('aria-valuetext',clock(time)+' of '+clock(length))
    play.textContent=audio.paused?'Play':'Pause'
  }
  function jump(to) {
    if(audio.readyState) {
      resume=0
      audio.currentTime=Math.max(0,Math.min(to,audio.duration))
    } else resume=Math.max(0,Math.min(to,+seek.max))
    update()
    library.remember()
  }
  seek.oninput=()=>jump(+seek.value)
  get('.rewind').onclick=()=>jump(+seek.value-15)
  get('.forward').onclick=()=>jump(+seek.value+15)
  speed.onchange=()=>{audio.playbackRate=+speed.value}
  audio.onloadedmetadata=()=>{
    audio.playbackRate=+speed.value
    if(resume) jump(resume)
    update()
  }
  audio.onplay=update
  audio.onpause=()=>{
    if(audio.paused) {
      update()
      remember()
    }
  }
  audio.ontimeupdate=()=>{
    update()
    if(!audio.paused && Date.now()-lastSaved>5000) {
      remember()
      lastSaved=Date.now()
    }
  }
  audio.onplaying=()=>status(message,'')
  audio.onwaiting=()=>status(message,'Buffering…')
  function failed() {
    status(message,'This chapter could not play. Retry or open a saved audio file.','error')
    update()
  }
  audio.onerror=()=>{if(audio.getAttribute('src')) failed()}
  function start() {
    if(audio.error) audio.load()
    status(message,'Loading audio…')
    audio.play().catch(e=>{
      if(e.name==='NotAllowedError') status(message,'Tap Play to start audio.')
      else if(e.name!=='AbortError') failed()
    })
  }
  play.onclick=()=>audio.paused?start():audio.pause()
  function load(i,autoplay=false,from=0) {
    cancelDownload()
    audio.pause()
    if(objectURL) URL.revokeObjectURL(objectURL)
    index=i
    const track=book.tracks[i]
    objectURL=track.local?URL.createObjectURL(track.local):null
    audio.src=objectURL||(book.included?new URL('./ozymandias.mp3',import.meta.url).href:audioURL(book.id,track.file))
    audio.defaultPlaybackRate=+speed.value
    audio.load()
    resume=from
    select.selectedIndex=i
    get('.previous').disabled=i===0
    get('.next').disabled=i===book.tracks.length-1
    status(message,'')
    update()
    if(autoplay) start()
  }
  select.onchange=()=>load(select.selectedIndex,!audio.paused)
  get('.previous').onclick=()=>load(index-1,!audio.paused)
  get('.next').onclick=()=>load(index+1,!audio.paused)
  audio.onended=()=>{
    if(index<book.tracks.length-1) {
      const stopHere=timer.value==='end'
      load(index+1,!stopHere)
      library.remember()
      if(stopHere) sleep()
    } else {
      library.remember(true)
      clearTimer()
      status(message,'Finished listening.')
    }
  }
  function open(item) {
    remember()
    clearTimer()
    book=item
    panel.hidden=false
    get('.byline').textContent=item.author
    get('.book-player h2').textContent=item.title
    select.replaceChildren(...item.tracks.map((c,i)=>new Option((i+1)+' · '+c.label+(c.seconds?' · '+clock(c.seconds):''),i)))
    download.hidden=!!item.local
    get('.local-note').hidden=!item.local
    get('.source-book').hidden=!!item.local
    if(!item.local) get('.source-book').href='https://archive.org/details/'+item.id
    const position=library.open(item,point,mark=>{
      const i=book.tracks.findIndex(c=>c.file===mark.file)
      if(i<0) return status(message,'This chapter is no longer available.','error')
      load(i,!audio.paused,mark.time)
      library.remember()
    })
    const startAt=position?item.tracks.findIndex(c=>c.file===position.file):-1
    load(Math.max(0,startAt),false,startAt<0?0:position.time)
    if(startAt>=0) status(message,'Continue from '+clock(position.time)+'.')
    panel.scrollIntoView({block:'nearest'})
  }
  function cancel() {
    remember()
    cancelDownload()
    clearTimer()
    audio.pause()
    if(book) {
      resume=audio.ended?0:point().time
      audio.removeAttribute('src')
      audio.load()
      if(objectURL) {
        URL.revokeObjectURL(objectURL)
        objectURL=null
        book=null
        library.close()
        panel.hidden=true
      }
    }
  }
  return {open,cancel,refresh(){
    if(book) load(index,false,resume)
  },remember}
}
