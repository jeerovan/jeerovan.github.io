import {panel,status} from '../data/view.js'
import {pages} from '../shared/pages.mjs'
import {downloadFile} from '../shared/controls.js'
import {videoLink} from './link.js'
import {privateCall} from '../call/editor.js'

function controls(root,key){
  root.classList.add('connected-tool','video-tool')
  const camera=key==='camera'
  const get=panel(root,key,`
    <link rel="stylesheet" href="/assets/css/sharing.css">
    <div class="pair-slot"></div>
    <div class="broadcast pair-card" hidden>
      <div class="data-row">
        <h2 data-title></h2>
        <span class="live" hidden>Live</span>
      </div>
      <video muted playsinline autoplay aria-label="${pages[key].label} video" hidden></video>
      <p role="status"></p>
      <div class="row">
        <button class="primary" data-start>${camera?'Preview camera':'Share screen'}</button>
        <button class="primary" data-share>Share camera</button>
        <button data-switch>Switch camera</button>
        <button class="primary" data-view>View ${key}</button>
        <button data-decline>Decline</button>
        <button data-play>Play video</button>
        <button data-pause>Pause</button>
        <button data-full>Full screen</button>
        <button data-save>Save snapshot</button>
        <button data-stop>Stop sharing</button>
      </div>
      <small>${camera?'No audio · The viewer can save snapshots':'Video only · No audio or remote control'}</small>
    </div>`)
  const box=get('.broadcast'),video=get('video')
  return {box,video,title:get('[data-title]'),live:get('.live'),note:get('[role=status]'),
    start:get('[data-start]'),view:get('[data-view]'),decline:get('[data-decline]'),
    share:get('[data-share]'),swap:get('[data-switch]'),save:get('[data-save]'),
    play:get('[data-play]'),pause:get('[data-pause]'),full:get('[data-full]'),stop:get('[data-stop]')}
}
const closeStream=stream=>stream?.getTracks().forEach(track=>track.stop())

export function videoSharing(sections,whiteboard){
  const views={screen:controls(sections.screen,'screen'),camera:controls(sections.camera,'camera')}
  const call=privateCall(sections.call,whiteboard)
  const mediaKey=name=>name==='call'||Object.hasOwn(views,name)?name:''
  let key='',peer='',ui,link,video,audio,presentation,connection,host,failed=false,flow,sequence=0
  function render(message='',error=false){
    if(key==='call') return call.update({link,pc:connection,host,video,audio,presentation,same:peer===key,failed})
    if(!ui) return
    ui.box.hidden=!link
    if(!link) return
    const camera=key==='camera'
    const available=camera?!!navigator.mediaDevices?.getUserMedia:!!navigator.mediaDevices?.getDisplayMedia
    const step=flow?.step,source=flow?.source,live=step==='live',paused=flow?.paused
    const want=step==='incoming',same=peer===key
    ui.start.hidden=!!flow||!available||failed
    ui.start.disabled=!same||!video
    ui.share.hidden=step!=='preview'
    ui.swap.hidden=ui.share.hidden||!!flow?.singleCamera
    ui.save.hidden=!camera||!live||source||paused
    ui.view.hidden=ui.decline.hidden=!want
    ui.pause.hidden=!(live&&source)
    ui.pause.textContent=paused?'Resume':'Pause'
    ui.stop.hidden=!flow||want
    ui.stop.textContent=step==='picking'?'Cancel':step==='preview'?'Close camera':source?'Stop sharing':'Stop viewing'
    ui.full.hidden=!live||source||paused||!(ui.video.requestFullscreen||ui.video.webkitEnterFullscreen)
    ui.play.hidden=!flow||!ui.video.srcObject||!ui.video.paused||paused
    ui.video.hidden=!ui.video.srcObject||!!paused
    ui.live.hidden=!live||paused
    ui.title.textContent=want?'Incoming '+key:live?(source?'Sharing your ':'Viewing their ')+key:
      step==='preview'?'Private preview':step==='waiting'?'Your '+key+' preview':
      step==='connecting'?'Starting video':'Share or watch'
    let hint
    if(failed) hint='Video is unavailable on this connection. Update both browsers and pair again.'
    else if(step==='picking') hint=camera?'Opening your camera…':'Choose what to share in the browser picker.'
    else if(step==='preview') hint='Only you can see this preview. Check the picture before sharing.'
    else if(step==='waiting') hint='Waiting for the other device to select View '+key+'.'
    else if(want) hint='The other device wants to share its '+key+' with you.'
    else if(step==='connecting') hint='Waiting for video…'
    else if(paused) hint='Sharing paused. The picture is hidden on both devices.'
    else if(live) hint='Leaving this tool on either device ends the video.'
    else if(!same) hint='Open '+pages[key].label+' on the other device in the paired tab.'
    else if(!video) hint='Preparing the video connection…'
    else if(!available) hint=window.isSecureContext
      ?'This browser can watch. Start sharing on the other device.'
      :'This browser can watch. Open this tool over HTTPS or localhost to share from here.'
    else if(camera) hint='Preview your camera here, or wait for the other device to share its camera.'
    else hint='Choose a tab, window or screen to share. To watch, wait for the other device to share.'
    status(ui.note,message||hint,failed||error?'error':'')
  }
  function attach(stream){
    const player=ui.video
    player.muted=true
    player.srcObject=stream
    player.play().catch(()=>{if(player.srcObject===stream&&!flow?.paused) ui.play.hidden=false})
  }
  function end(message='',notify=true,error=false){
    const old=flow
    flow=null
    if(old){
      clearTimeout(old.timer)
      if(notify&&!['picking','preview'].includes(old.step)) link.send('stop',{id:old.id})
      if(old.source){
        closeStream(old.stream)
        if(old.sending) video.sender.replaceTrack(null).catch(()=>{})
      }
      if(document.fullscreenElement===ui.video) document.exitFullscreen().catch(()=>{})
      if(ui.video.webkitDisplayingFullscreen) ui.video.webkitExitFullscreen?.()
      ui.video.pause()
      ui.video.srcObject=null
    }
    render(message,error)
  }
  function timeout(current){
    current.timer=setTimeout(()=>{
      if(flow===current) end('No response from the other device. Try again.',true,true)
    },60000)
  }
  function invite(){
    flow.step='waiting'
    link.send('request',{id:flow.id,key})
    timeout(flow)
    render()
  }
  // Inspect available lenses locally, only after the user grants camera access.
  async function cameraOptions(current,track){
    const {deviceId,facingMode}=track.getSettings()
    if(facingMode) current.facing=facingMode
    if(!deviceId||!navigator.mediaDevices.enumerateDevices) return
    try{
      const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId)
      if(flow!==current||current.step!=='preview') return
      const index=inputs.findIndex(d=>d.deviceId===deviceId)
      if(index<0) return
      current.singleCamera=inputs.length===1
      if(!facingMode&&!current.singleCamera) current.nextDevice=inputs[(index+1)%inputs.length].deviceId
      ui.swap.hidden=current.singleCamera
    }catch{ /* The preview still works when device enumeration is unavailable. */ }
  }
  async function start(facing='environment',deviceId){
    if(flow||!video||peer!==key) return
    const current=flow={id:(host?1:-1)*++sequence,source:true,step:'picking',facing}
    render()
    try{
      const options={video:{width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:24}},audio:false}
      if(key==='camera'){
        if(deviceId) options.video.deviceId={exact:deviceId}
        else options.video.facingMode={ideal:facing}
      }
      const stream=key==='camera'
        ?await navigator.mediaDevices.getUserMedia(options)
        :await navigator.mediaDevices.getDisplayMedia(options)
      if(flow!==current) return closeStream(stream)
      current.stream=stream
      const track=stream.getVideoTracks()[0]
      if(!track||track.readyState!=='live') throw Error()
      track.onended=()=>{if(flow===current) end('Sharing stopped.')}
      attach(stream)
      if(key==='camera'){
        current.step='preview'
        cameraOptions(current,track)
        render()
      }else invite()
    }catch(e){
      if(flow===current) end(e.name==='NotAllowedError'||e.name==='AbortError'
        ?'Sharing cancelled or blocked. You can try again.'
        :'Could not capture video. Check browser and device permissions.',true,true)
    }
  }
  function snapshot(){
    const current=flow,player=ui.video
    if(!current||current.source||current.paused||player.readyState<2) return render('Wait for a video frame and try again.',true)
    const canvas=document.createElement('canvas')
    canvas.width=player.videoWidth
    canvas.height=player.videoHeight
    canvas.getContext('2d').drawImage(player,0,0)
    canvas.toBlob(blob=>{
      canvas.width=canvas.height=0
      if(flow!==current) return
      if(blob) downloadFile({blob,name:'camera-snapshot.png'},ui.note)
      else render('Could not save a snapshot. Try again.',true)
    },'image/png')
  }
  async function publish(current){
    current.step='connecting'
    current.sending=true
    render()
    try{
      await video.sender.replaceTrack(current.stream.getVideoTracks()[0])
      if(flow!==current) return
      clearTimeout(current.timer)
      current.step='live'
      link.send('live',{id:current.id})
      render()
    }catch{
      if(flow===current) end('Could not start video. Try sharing again.',true,true)
    }
  }
  function message(packet){
    const {type,id,key:other,paused}=packet
    if(type==='visit'){
      peer=mediaKey(other)
      if(flow&&peer!==key) end('The other device left this tool.',false)
      if(key&&key===peer) link.prepare()
      render()
      return
    }
    if(!video||!Number.isSafeInteger(id)||!id) return
    if(key==='call'){
      if(peer==='call'&&type==='call') call.receive(packet)
      return
    }
    if(type==='request'){
      if((host?id>0:id<0)||other!==key||!key||peer!==key||flow){
        link.send('decline',{id})
        return
      }
      flow={source:false,step:'incoming',id}
      render()
      return
    }
    if(!flow||flow.id!==id) return
    if(type==='stop') end('The other device stopped sharing or viewing.',false)
    else if(type==='decline'&&flow.source) end('The other device declined or is busy.',false)
    else if(type==='view'&&flow.source&&flow.step==='waiting') publish(flow)
    else if(type==='live'&&!flow.source&&flow.step==='connecting'){
      clearTimeout(flow.timer)
      flow.step='live'
      attach(new MediaStream([video.receiver.track]))
      render()
    }else if(type==='pause'&&!flow.source&&flow.step==='live'){
      flow.paused=!!paused
      render()
    }
  }
  for(const view of Object.values(views)){
    view.start.onclick=()=>start()
    view.share.onclick=invite
    view.swap.onclick=()=>{
      const facing=flow.facing==='environment'?'user':'environment'
      const next=flow.nextDevice
      end()
      start(facing,next)
    }
    view.save.onclick=snapshot
    view.view.onclick=()=>{
      if(flow?.step!=='incoming') return
      flow.step='connecting'
      timeout(flow)
      link.send('view',{id:flow.id})
      render()
    }
    view.decline.onclick=()=>{
      link.send('decline',{id:flow.id})
      end('Declined.',false)
    }
    view.stop.onclick=()=>end('Video stopped.')
    view.pause.onclick=()=>{
      flow.paused=!flow.paused
      flow.stream.getVideoTracks()[0].enabled=!flow.paused
      link.send('pause',{id:flow.id,paused:flow.paused})
      render()
    }
    view.full.onclick=async()=>{
      try{
        if(view.video.requestFullscreen) await view.video.requestFullscreen()
        else view.video.webkitEnterFullscreen()
      }catch{status(view.note,'Full screen is unavailable.','error')}
    }
    view.video.onpause=()=>{
      if(view===ui&&flow&&!flow.paused&&view.video.srcObject&&view.video.paused) view.play.hidden=false
    }
    view.video.onplaying=()=>{view.play.hidden=true}
    view.play.onclick=()=>view.video.play().catch(()=>status(view.note,'Could not play the video.','error'))
  }
  function announce(){
    if(!link) return
    link.send('visit',{key})
    if(key&&peer===key) link.prepare()
    render()
  }
  function visit(next){
    const target=mediaKey(next)
    if(key===target) return
    if(key==='call') call.leave()
    if(flow) end()
    key=target
    ui=views[key]
    announce()
  }
  function ready(channel,inviter,pc){
    host=inviter
    connection=pc
    link=videoLink(pc,channel,host,{
      message,
      ready(pair,sound,display){video=pair;audio=sound;presentation=display;render()},
      failed(){failed=true;end('',false)}
    })
    announce()
  }
  function disconnect(){
    end('',false)
    call.leave(false)
    link?.close()
    link=video=audio=presentation=connection=null
    peer=''
    failed=false
    for(const view of Object.values(views)) view.box.hidden=true
  }
  return {ready,disconnect,visit}
}
