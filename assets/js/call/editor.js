import {panel,status} from '../data/view.js'
import {movableView} from './position.js'
import {autoQuality} from './quality.mjs'
import {callTools,toolMarkup} from './tools.js'

const camera='<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>'
const mic='<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/>'
const icon=path=>`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${path}</svg>`
const slash='<path class="slash" d="m3 3 18 18"/>'
function tile(name,label){
  return `<div class="call-tile call-${name}" role="group" aria-label="${label}" aria-describedby="call-move">
    <video muted playsinline autoplay hidden></video>
    <div class="call-avatar">${icon('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>')}<span>Camera off</span></div>
    <div class="call-label">${label}<span aria-label="Mic off" title="Mic off">${icon(mic+slash)}</span></div>
  </div>`
}
const kinds=['video','audio']
const labels={video:'Camera',audio:'Mic'}

export function privateCall(root,whiteboard){
  root.classList.add('connected-tool','private-call')
  const get=panel(root,'call',`
    <link rel="stylesheet" href="/assets/css/call.css">
    <div class="pair-slot"></div>
    <div class="call-room pair-card" hidden>
      <div class="row call-heading">
        <h2 aria-live="polite"></h2>
        <span class="call-time"></span>
        <small class="call-quality"></small>
      </div>
      <div class="call-share row">
        <small class="screen-message" role="status" hidden></small>
        <button class="primary" data-view hidden>View screen</button>
        <button data-decline hidden>Decline</button>
        <button data-end-share hidden></button>
      </div>
      <div class="call-stage" hidden>${tile('local','You')}${tile('remote','Peer')}</div>
      <audio autoplay></audio>
      <div class="row call-controls">
        <button data-video>${icon(camera+slash)}<span></span></button>
        <button data-audio>${icon(mic+slash)}<span></span></button>
        <button class="primary" data-join></button>
        <button data-stop></button>
      </div>
      ${toolMarkup(icon)}
      <p class="call-status" role="status"></p>
      <small id="call-move" hidden>Drag the small picture or use the arrow keys to move it.</small>
    </div>`)
  const room=get('.call-room'),stage=get('.call-stage'),title=get('h2'),note=get('.call-status')
  const join=get('[data-join]'),stop=get('[data-stop]'),play=get('[data-play]'),sound=get('audio')
  const buttons={video:get('[data-video]'),audio:get('[data-audio]')}
  const self=get('.call-local'),other=get('.call-remote'),clock=get('.call-time'),quality=get('.call-quality')
  const resetPosition=movableView(stage,self,other,get('[data-swap]'))
  const available=!!navigator.mediaDevices?.getUserMedia
  const enabled={video:available,audio:available}
  let pair,local,remote,sequence=0,timer,control,notice='',error=false
  const tools=callTools(get,whiteboard,(action,fields)=>notify(action,local.id,fields),()=>control?.adjust())

  function playMedia(el){
    el.play().catch(()=>{if(el.srcObject&&el.paused) play.hidden=false})
  }
  const players=[self.querySelector('video'),other.querySelector('video'),sound]
  for(const el of players){
    el.onpause=el.onplaying=()=>{play.hidden=!players.some(p=>p.srcObject&&p.paused)}
  }
  play.onclick=()=>players.forEach(el=>{if(el.srcObject&&el.paused) playMedia(el)})
  function attach(el,track){
    if(el.srcObject?.getTracks()[0]===track) return
    el.srcObject=track?new MediaStream([track]):null
    if(track) playMedia(el)
  }
  function picture(view,track,audio,placeholder){
    const player=view.querySelector('video')
    attach(player,track)
    player.hidden=!track
    view.querySelector('.call-avatar').hidden=!!track
    view.querySelector('.call-avatar span').textContent=placeholder
    view.querySelector('.call-label span').hidden=!!audio
  }
  function render(){
    room.hidden=!pair?.link
    if(room.hidden) return
    const live=!!(local&&remote),incoming=remote&&!local
    title.textContent=live?'In call':local?'Calling…':incoming?'Incoming call':'Before you call'
    stage.hidden=!local
    other.hidden=!live
    get('.call-options').hidden=get('#call-move').hidden=clock.hidden=!live
    quality.hidden=!live||!local.video
    join.hidden=!!local||pair.failed
    join.disabled=!pair.same||!pair.video
    join.textContent=incoming?'Answer':'Start call'
    stop.hidden=!remote&&!local
    stop.textContent=live?'End call':incoming?'Decline':'Cancel'
    for(const kind of kinds){
      const button=buttons[kind],pending=local?.pending.has(kind)
      button.disabled=!available||!!pending||pair.failed
      button.setAttribute('aria-pressed',String(enabled[kind]))
      button.querySelector('span').textContent=labels[kind]+(pending?'…':enabled[kind]?' on':' off')
    }
    if(local) picture(self,local.video,local.audio,local.pending.has('video')?'Opening camera…':'Camera off')
    if(live){
      picture(other,remote.video?pair.video.receiver.track:undefined,remote.audio,'Camera off')
      attach(sound,remote.audio?pair.audio.receiver.track:undefined)
      tools.updateVideo()
    }
    let hint
    if(pair.failed) hint='Calls are unavailable. Update both browsers and pair again.'
    else if(!pair.same) hint='Open Private Video Call in the other paired tab.'
    else if(!pair.video) hint='Preparing your call…'
    else if(!available) hint='You can watch and listen. To use your camera or mic, open this page over HTTPS or localhost.'
    else if(live) hint=''
    else if(local) hint='Waiting for an answer. Only you can see your preview.'
    else hint='Choose your camera and mic settings. They start only when you select '+join.textContent+'.'
    status(note,notice||hint,error||pair.failed?'error':'')
    note.hidden=!note.textContent
  }
  function notify(action,id,fields={}){
    pair.link.send('call',{action,id,...fields})
  }
  function sendState(){
    if(local&&remote) notify('media',local.id,{video:!!local.video,audio:!!local.audio})
  }
  function release(kind){
    const track=local[kind]
    if(!track) return
    track.onended=null
    track.enabled=false
    track.stop()
    local[kind]=undefined
    if(remote) pair[kind].sender.replaceTrack(null).catch(()=>{})
  }
  function finish(message='',signal=true){
    clearTimeout(timer)
    if(signal&&(local||remote)) notify('leave',local?.id||remote.id)
    if(local) kinds.forEach(release)
    control?.stop()
    for(const el of players) el.srcObject=null
    tools.reset()
    local=remote=control=null
    play.hidden=true
    notice=message
    error=false
    render()
  }
  function fail(kind,message){
    release(kind)
    enabled[kind]=false
    notice=message
    error=true
    sendState()
    render()
  }
  async function publish(kind){
    const current=local,track=local[kind]
    if(!track||!remote) return
    try{
      await pair[kind].sender.replaceTrack(track)
      if(local!==current||local[kind]!==track) return
      sendState()
      control.adjust()
    }catch{
      if(local===current&&local[kind]===track) fail(kind,'Could not share your '+labels[kind].toLowerCase()+'. Try again.')
    }
  }
  async function capture(wanted){
    if(!wanted.length) return
    const current=local
    for(const kind of wanted) current.pending.add(kind)
    render()
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        video:wanted.includes('video')&&{facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},
        audio:wanted.includes('audio')&&{echoCancellation:true,noiseSuppression:true,autoGainControl:true}
      })
      if(local!==current){
        for(const track of stream.getTracks()) track.stop()
        return
      }
      for(const kind of wanted){
        const track=stream.getTracks().find(t=>t.kind===kind)
        if(!track){
          fail(kind,labels[kind]+' is unavailable.')
          continue
        }
        local[kind]=track
        track.onended=()=>fail(kind,labels[kind]+' stopped. Turn it back on to try again.')
        publish(kind)
      }
    }catch{
      if(local===current) for(const kind of wanted) fail(kind,'Check camera and microphone permissions. You can turn each on separately or just listen.')
    }finally{
      if(local===current){
        for(const kind of wanted) current.pending.delete(kind)
        render()
      }
    }
  }
  for(const kind of kinds){
    buttons[kind].onclick=()=>{
      notice=''
      error=false
      enabled[kind]=!enabled[kind]
      if(local){
        if(enabled[kind]) capture([kind])
        else{
          release(kind)
          sendState()
        }
      }
      render()
    }
  }
  function begin(){
    clearTimeout(timer)
    const start=Date.now()
    function tick(){
      const time=Math.floor((Date.now()-start)/1000)
      clock.textContent=Math.floor(time/60)+':'+String(time%60).padStart(2,'0')
    }
    tick()
    timer=setInterval(tick,1000)
    quality.textContent='Auto'
    control=autoQuality(pair,label=>{quality.textContent=label?'Auto · '+label:'Auto'})
    tools.start(pair)
    kinds.forEach(publish)
    render()
  }
  join.onclick=()=>{
    if(local||!pair?.same||!pair.video||pair.failed) return
    resetPosition()
    notice=''
    error=false
    local={id:++sequence*(pair.host?1:-1),pending:new Set()}
    notify('join',local.id,{reply:remote?.id})
    if(remote) begin()
    else timer=setTimeout(()=>finish('No answer. Try again.'),60000)
    capture(kinds.filter(kind=>enabled[kind]))
    render()
  }
  stop.onclick=()=>finish(local&&remote?'Call ended.':local?'Call cancelled.':'Call declined.')
  function receive(packet){
    const {action,id,reply,video,audio}=packet
    if(action==='join'){
      // Each side uses its own signed IDs. Two simultaneous starts also count as mutual consent.
      if(remote||(pair.host?id>0:id<0)) return
      if(reply!==undefined&&reply!==local?.id) return
      remote={id}
      if(local) begin()
      else{
        notice=''
        error=false
        timer=setTimeout(()=>finish('Missed call.'),60000)
        render()
      }
    }else if(action==='leave'&&(id===remote?.id||id===local?.id)){
      finish(local&&remote?'Call ended.':local?'Call declined.':'Call cancelled.',false)
    }else if(local&&remote?.id===id){
      if(action!=='media') return tools.receive(packet)
      remote.video=video===true
      remote.audio=audio===true
      render()
    }
  }
  return {receive,update(next){
    pair=next
    if(!pair.same||pair.failed) finish('',false)
    else render()
  },leave(signal=true){
    finish('',signal)
    pair=null
    room.hidden=true
  }}
}
