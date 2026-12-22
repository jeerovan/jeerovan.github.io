// A cross-origin stream may support ordinary playback without permitting audio analysis.
// Use a fresh media element on fallback so a restricted stream never enters Web Audio.
function spectrum(context,audio,canvas) {
  const ctx=canvas.getContext('2d'),bins=new Uint8Array(128)
  const analyser=context.createAnalyser()
  analyser.fftSize=256
  const source=context.createMediaElementSource(audio)
  source.connect(analyser)
  analyser.connect(context.destination)
  let frame
  function draw() {
    analyser.getByteFrequencyData(bins)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    for(let i=0;i<56;i++) {
      const h=2+bins[i]*.22
      ctx.fillStyle=i%4?'#b5dbc6':'#efd28a'
      ctx.fillRect(i*10+1,60-h,7,h)
    }
    frame=requestAnimationFrame(draw)
  }
  canvas.hidden=false
  draw()
  return ()=>{
    cancelAnimationFrame(frame)
    canvas.hidden=true
    source.disconnect()
    analyser.disconnect()
  }
}

export function player(get,changed,played) {
  const box=get('.radio-player'),message=get('.play-status'),canvas=get('.spectrum')
  const toggle=get('.listen'),skip=get('.auto-skip'),sleep=get('.sleep')
  let audio,context,release,stallTimer,deadline,timer,selected,queue=[],active=false
  let failCount=0

  function update(text,busy=false) {
    message.textContent=text
    toggle.textContent=busy?'Stop':active?'Pause':'Play'
    toggle.disabled=!selected
    changed(selected,active||busy)
  }
  function stop(text='Stopped') {
    clearTimeout(stallTimer)
    release?.()
    release=null
    if(audio) {
      audio.onplaying=audio.onerror=audio.onended=audio.onwaiting=audio.onpause=null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      audio=null
    }
    active=false
    update(text)
  }

  function connect(analyze) {
    const track=new Audio()
    audio=track
    if(analyze) track.crossOrigin='anonymous'
    track.volume=+get('.radio-volume').value
    let started=false
    const fail=()=>{
      if(audio!==track) return
      stop('Station unavailable. Try another station.')
      if(analyze && !started) {
        update('Trying direct playback…',true)
        connect(false)
      } else if(skip.checked && failCount<Math.min(3,queue.length-1)) {
        failCount++
        next(1,true)
      }
    }
    function wait() {
      clearTimeout(stallTimer)
      stallTimer=setTimeout(fail,12000)
    }
    track.onplaying=()=>{
      if(audio!==track) return
      clearTimeout(stallTimer)
      active=true
      if(!started) {
        if(analyze && context?.state==='running') {
          try {release=spectrum(context,track,canvas)} catch {return fail()}
        }
        started=true
        failCount=0
        played(selected)
      }
      update(release?'Live':'Live · audio only')
    }
    track.onwaiting=()=>{
      if(audio===track) {
        update('Buffering…',true)
        wait()
      }
    }
    track.onpause=()=>{
      if(audio===track && active) stop('Paused · play to rejoin live')
    }
    track.onerror=track.onended=fail
    track.src=selected.url
    wait()
    track.play().catch(error=>{
      if(audio!==track) return
      if(error.name==='NotAllowedError') stop('Tap Play to allow audio.')
      else fail()
    })
  }

  function start(station,list,automatic=false) {
    stop()
    if(!automatic) failCount=0
    selected=station
    queue=list
    box.hidden=false
    get('.now-name').textContent=station.name
    get('.now-detail').textContent=[station.state,station.languages,station.codec,
      station.bitrate>0?station.bitrate+' kbps':''].filter(Boolean).join(' · ')
    get('.stream-site').href=station.url
    get('.stream-site').textContent=new URL(station.url).hostname+' ↗'
    get('.next').disabled=get('.previous').disabled=queue.length<2
    const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
    if(motion && window.AudioContext) {
      try {
        context??=new AudioContext()
        context.resume().catch(()=>{})
      } catch { /* Plain playback works without Web Audio. */ }
    }
    update(automatic?'Skipping an unavailable station…':'Connecting…',true)
    connect(!!context && motion)
  }
  function next(step,automatic=false) {
    const i=queue.findIndex(s=>s.id===selected.id)
    start(queue[(i+step+queue.length)%queue.length],queue,automatic)
  }
  function checkSleep() {
    if(!deadline) return
    const left=deadline-Date.now()
    get('.countdown').textContent=left>0?Math.ceil(left/60000)+' min left':''
    if(left<=0) {
      clearTimer()
      stop('Sleep timer finished')
    }
  }
  function clearTimer() {
    clearInterval(timer)
    document.removeEventListener('visibilitychange',checkSleep)
    sleep.value='0'
    get('.countdown').textContent=''
    deadline=0
  }
  sleep.onchange=()=>{
    const minutes=+sleep.value
    clearTimer()
    if(minutes) {
      sleep.value=minutes
      deadline=Date.now()+minutes*60000
      timer=setInterval(checkSleep,1000)
      document.addEventListener('visibilitychange',checkSleep)
      checkSleep()
    }
  }
  toggle.onclick=()=>audio?stop('Stopped · play to rejoin live'):start(selected,queue)
  get('.next').onclick=()=>next(1)
  get('.previous').onclick=()=>next(-1)
  get('.radio-volume').oninput=e=>{if(audio) audio.volume=+e.target.value}
  return {
    start,
    cancel(){
      clearTimer()
      stop()
      context?.close().catch(()=>{})
      context=null
    }
  }
}
