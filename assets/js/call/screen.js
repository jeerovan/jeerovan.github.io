// A screen has its own sender. Never replace the camera or include system audio.
export function callScreen(get,send,open,adjust){
  const share=get('[data-share]'),stop=get('[data-end-share]'),answer=get('[data-view]')
  const decline=get('[data-decline]'),message=get('.screen-message'),full=get('[data-expand]')
  const player=get('.call-presentation video'),resume=get('[data-resume]')
  const available=!!navigator.mediaDevices?.getDisplayMedia
  let pair,flow,sequence=0

  function render(text=''){
    const pending=flow?.step==='request',incoming=pending&&!flow.source
    const live=flow?.step==='live'
    answer.hidden=decline.hidden=!incoming
    share.hidden=flow?!player.srcObject:!available
    share.querySelector('span').textContent=flow?'Screen':'Share screen'
    stop.hidden=!flow||incoming
    stop.textContent=!live?'Cancel sharing':flow.source?'Stop sharing':'Stop viewing'
    full.hidden=!live||!(player.requestFullscreen||player.webkitEnterFullscreen)
    message.textContent=text||(incoming?'Your partner wants to share their screen.':
      pending?'Waiting for screen approval…':flow?.step==='picking'?'Choose a tab, window or screen.':
      live?(flow.source?'Sharing your screen · No system audio':'Viewing their screen'):flow?'Starting screen sharing…':'')
    message.hidden=!message.textContent
  }
  function attach(track){
    player.muted=true
    player.srcObject=new MediaStream([track])
    open('screen')
  }
  function play(){
    player.play().catch(()=>{if(player.srcObject) resume.hidden=false})
  }
  player.onpause=()=>{resume.hidden=!player.srcObject}
  player.onplaying=()=>{resume.hidden=true}
  resume.onclick=play
  full.onclick=async()=>{
    try{
      if(player.requestFullscreen) await player.requestFullscreen()
      else player.webkitEnterFullscreen()
    }catch{render('Full screen is unavailable.')}
  }
  function signal(step,shareId=flow.id){
    send('screen',{step,shareId})
  }
  function finish(text='',notify=true){
    const previous=flow
    if(previous){
      if(notify&&previous.step!=='picking') signal('stop')
      flow=null
      clearTimeout(previous.timer)
      if(previous.track){
        previous.track.onended=null
        previous.track.stop()
      }
      if(previous.sending) pair.presentation.sender.replaceTrack(null).then(adjust).catch(()=>{})
      if(document.fullscreenElement===player) document.exitFullscreen().catch(()=>{})
      if(player.webkitDisplayingFullscreen) player.webkitExitFullscreen?.()
      open('','screen')
      player.srcObject=null
    }
    resume.hidden=true
    render(text)
  }
  function timeout(current){
    current.timer=setTimeout(()=>{
      if(flow===current) finish('Screen sharing timed out.')
    },60000)
  }
  share.onclick=async()=>{
    if(!pair) return
    if(flow) return open('screen','toggle')
    const current=flow={source:true,step:'picking',id:++sequence*(pair.host?1:-1)}
    render()
    try{
      const stream=await navigator.mediaDevices.getDisplayMedia({
        audio:false,video:{frameRate:{ideal:12,max:15},width:{ideal:1920},height:{ideal:1080}}
      })
      if(flow!==current){
        stream.getTracks().forEach(t=>t.stop())
        return
      }
      const track=current.track=stream.getVideoTracks()[0]
      if(!track||track.readyState==='ended') return finish('Screen unavailable.')
      if('contentHint' in track) track.contentHint='detail'
      track.onended=()=>finish('Screen sharing stopped.')
      current.step='request'
      attach(track)
      signal('request')
      timeout(current)
      render()
    }catch{
      if(flow===current) finish('Screen sharing was cancelled or blocked.')
    }
  }
  async function publish(current){
    current.step='connecting'
    current.sending=true
    try{
      await pair.presentation.sender.replaceTrack(current.track)
      if(flow!==current) return
      current.step='live'
      clearTimeout(current.timer)
      signal('live')
      adjust()
      render()
    }catch{
      if(flow===current) finish('Could not share your screen. Try again.')
    }
  }
  answer.onclick=()=>{
    flow.step='connecting'
    signal('accept')
    render()
  }
  decline.onclick=()=>finish('Screen declined.')
  stop.onclick=()=>finish('Screen sharing stopped.')
  function receive({step,shareId}){
    if(!Number.isSafeInteger(shareId)||!shareId) return
    if(step==='request'){
      if(pair.host?shareId>0:shareId<0) return
      if(flow) return signal('stop',shareId)
      flow={source:false,id:shareId,step}
      timeout(flow)
      render()
    }else if(flow?.id===shareId){
      if(step==='stop') finish(flow.step==='request'?'Screen request closed.':'Screen sharing stopped.',false)
      else if(step==='accept'&&flow.source&&flow.step==='request') publish(flow)
      else if(step==='live'&&!flow.source&&flow.step==='connecting'){
        clearTimeout(flow.timer)
        flow.step='live'
        attach(pair.presentation.receiver.track)
        render()
      }
    }
  }
  return {receive,play,start(connection){pair=connection;render()},reset(){finish('',false);pair=null}}
}
