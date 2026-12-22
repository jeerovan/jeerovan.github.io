import {read,write} from '../data/cache.mjs'
import {status} from '../data/view.js'
import {publicUrl} from './feeds.js'

export function player(get,changed) {
  const panel=get('.pod-player'),audio=get('audio'),speed=get('.pod-speed'),done=get('.pod-done')
  const message=get('.pod-player p')
  const saved=read('pod-progress')
  let history=Array.isArray(saved)?saved.filter(r=>r&&publicUrl(r.url)&&publicUrl(r.feed)&&Number.isFinite(r.seconds)):[]
  let current,last=0
  function find(feed,ep) {
    return history.find(r=>r.feed===feed&&(r.url===ep.url||(r.date&&r.date===ep.date&&r.title===ep.title)))
  }
  function store(finished=false,force=false) {
    if(!current||(!force&&(!audio.currentTime||!audio.readyState||audio.error))) return
    const prior=find(current.feed,current)
    const seconds=finished?0:Math.floor(audio.currentTime)
    if(prior?.finished===finished&&prior.seconds===seconds) return
    history=[{...current,seconds,finished},...history.filter(r=>r!==prior)].slice(0,80)
    write('pod-progress',history)
    done.textContent=finished?'Mark unplayed':'Mark played'
  }
  function remember() {
    if(current&&!find(current.feed,current)?.finished) store(audio.ended)
  }
  done.onclick=()=>{
    audio.pause()
    const finished=!find(current.feed,current)?.finished
    if(!finished) audio.currentTime=0
    store(finished,true)
    changed()
  }
  function stop() {
    remember()
    current=null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    panel.hidden=true
  }
  audio.onpause=()=>{if(current&&audio.paused) {remember();changed()}}
  audio.onended=()=>{store(true,true);changed()}
  audio.ontimeupdate=()=>{
    if(!audio.paused&&Date.now()-last>5000) {
      store()
      last=Date.now()
    }
  }
  audio.onerror=()=>{
    if(current) status(message,'Audio unavailable. Try another episode or visit the publisher.')
  }
  audio.onplaying=()=>status(message,'')
  const jump=step=>{
    if(audio.readyState) audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+step))
  }
  get('.pod-back').onclick=()=>jump(-15)
  get('.pod-ahead').onclick=()=>jump(30)
  speed.onchange=()=>{audio.playbackRate=+speed.value}
  function play(feed,show,episode) {
    stop()
    const ep=current={...episode,feed,show}
    const previous=find(feed,ep)
    panel.hidden=false
    get('.pod-player h3').textContent=ep.title
    get('.pod-player small').textContent=show
    status(message,'Loading episode…')
    done.textContent='Mark played'
    audio.onloadedmetadata=()=>{
      if(current!==ep) return
      if(previous?.seconds>0&&previous.seconds<audio.duration-1) audio.currentTime=previous.seconds
      audio.playbackRate=+speed.value
    }
    audio.src=ep.url
    audio.play().catch(e=>{
      if(current===ep) status(message,e.name==='NotAllowedError'?'Press Play to listen.':'Audio unavailable. Try another episode.')
    })
    panel.scrollIntoView({block:'nearest'})
  }
  return {play,stop,find,remember,
    history:()=>history.filter(r=>!r.finished&&r.seconds>0),
    clear(){stop();history=[];write('pod-progress',[]);changed()}}
}
