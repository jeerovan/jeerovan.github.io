import encoder from '../../vendor/qrcode-1.5.4/encoder.mjs'
import {connect,pairingCode,preview} from './session.js'
import {readCamera,readPhoto} from './scan.js'

function draw(canvas,link){
  const {modules}=encoder.create(link,{errorCorrectionLevel:'M'})
  const size=modules.size+8
  canvas.width=canvas.height=size*6
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#132e26'
  for(let y=0;y<modules.size;y++) for(let x=0;x<modules.size;x++){
    if(modules.get(y,x)) ctx.fillRect((x+4)*6,(y+4)*6,6,6)
  }
}

export function pairing(root,onReady,onEnd,onChecking){
  const connected='Connected directly · Encrypted'
  root.innerHTML=`
    ${preview?'<p class="data-note">Local preview · Open this page in two browser windows on this computer. The QR code points to localhost.</p>':''}
    <div class="data-grid" data-stage="start">
      <div class="pair-card">
        <h2>Start here</h2>
        <p>Get a QR code or link for the second device.</p>
        <button class="primary" data-create>Create invitation</button>
      </div>
      <form class="pair-card">
        <h2>Have a code?</h2>
        <div class="scan-actions">
          <button type="button" class="primary" data-scan>Scan QR code</button>
          <button type="button" data-image>Choose QR image</button>
        </div>
        <label>Invitation code<input maxlength="32" placeholder="XXXX XXXX XXXX" autocomplete="off" spellcheck="false" autocapitalize="characters" required></label>
        <button type="submit">Join</button>
      </form>
    </div>
    <input type="file" accept="image/*" capture="environment" data-photo hidden>
    <input type="file" accept="image/*" data-screenshot hidden>
    <video data-stage="camera" muted playsinline aria-label="Invitation QR scanner" hidden></video>
    <div class="pair-card inviting" data-stage="invite" hidden>
      <canvas role="img" aria-label="Scan to join on the other device"></canvas>
      <div><h2>Scan to join</h2>
        <p>Use the other device’s camera or enter this one-time code.</p>
        <strong class="invite-code"></strong>
        <div class="row"><input aria-label="Invitation link" readonly class="invite-link"><button data-copy>Copy link</button></div>
        <small></small>
      </div>
    </div>
    <div class="pair-card check-peer" data-stage="check" hidden>
      <h2>Do both screens match?</h2>
      <strong class="digits"></strong>
      <p>Compare these digits before connecting. Shared Clipboard text and drawings sync automatically. Calls, file transfers and video sharing need separate approval.</p>
      <button class="primary" data-confirm>Codes match</button>
    </div>
    <div class="data-row pair-status"><span role="status" aria-live="polite"></span><button data-stop hidden>Cancel</button></div>
    <p class="pair-privacy">Only pair with someone you trust. Jeerovan Connect uses Cloudflare for pairing. Devices can see each other’s IP address. Shared items go directly between them.</p>`
  const get=selector=>root.querySelector(selector)
  const input=get('form input'),stop=get('[data-stop]'),note=get('[role=status]')
  const link=get('.invite-link'),copy=get('[data-copy]'),match=get('[data-confirm]')
  const video=get('video'),photo=get('[data-photo]'),screenshot=get('[data-screenshot]')
  let session,countdown,reading
  function stage(name,message,error=false){
    reading?.abort()
    reading=null
    clearInterval(countdown)
    for(const el of root.querySelectorAll('[data-stage]')) el.hidden=el.dataset.stage!==name
    stop.hidden=name==='start'
    root.classList.toggle('connected',name==='connected')
    stop.textContent=name==='connected'?'Disconnect':'Cancel'
    note.textContent=message
    note.dataset.kind=error?'error':name==='connected'?'success':''
    if(name!=='invite'){
      link.value=''
      get('.invite-code').textContent=''
      get('canvas').width=0
    }
  }
  async function read(file){
    if(session) return
    input.value=''
    stage(file?'waiting':'camera',file?'Reading QR image…':'Waiting for camera access…')
    reading=new AbortController()
    const {signal}=reading
    try{
      const code=file?await readPhoto(file,signal):await readCamera(video,signal,text=>{note.textContent=text})
      if(!signal.aborted&&code) begin(code)
    }catch(error){
      if(!signal.aborted) stage('start',error.message||'Could not read this QR code.',true)
    }
  }
  get('[data-scan]').onclick=()=>{
    // Keep native capture in the tap handler, including on HTTP Wi-Fi previews.
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia) photo.click()
    else read()
  }
  get('[data-image]').onclick=()=>screenshot.click()
  for(const picker of [photo,screenshot]){
    picker.onchange=()=>{
      const file=picker.files[0]
      picker.value=''
      if(file) read(file)
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&!video.hidden) stage('start','Camera stopped.')
  })
  function begin(code){
    if(session) return
    if(!window.RTCPeerConnection||!window.crypto?.subtle) return stage('start','Open this page in a current browser over HTTPS or localhost.',true)
    stage('waiting','Contacting the pairing service…')
    input.value=''
    try{
      session=connect(code,{
        invite(id,seconds){
          stage('invite','Waiting for the other device…')
          link.value=location.origin+location.pathname+'#join='+id
          draw(get('canvas'),link.value)
          copy.textContent='Copy link'
          get('.invite-code').textContent=id.match(/.{4}/g).join(' ')
          const expires=Date.now()+seconds*1000
          function tick(){
            const s=Math.max(0,Math.ceil((expires-Date.now())/1000))
            get('small').textContent='Expires in '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
          }
          tick()
          countdown=setInterval(tick,1000)
        },
        pairing(){stage('waiting','Establishing a direct connection…')},
        verify(digits){
          stage('check','Confirm on both devices.')
          get('.digits').textContent=digits.slice(0,3)+' '+digits.slice(3)
          match.disabled=false
        },
        ready(channels,pc){
          stage('connected',connected)
          onReady(channels,!code,pc)
        },
        checking(paused){
          note.textContent=paused?'Reconnecting…':connected
          note.dataset.kind=paused?'':'success'
          onChecking(paused)
        },
        end(reason){
          session=null
          onEnd()
          stage('start',reason||'',!!reason)
        }
      })
    }catch{stage('start','Pairing unavailable. Try again in a supported browser.',true)}
  }
  get('[data-create]').onclick=()=>begin('')
  get('form').onsubmit=e=>{
    e.preventDefault()
    const code=pairingCode(input.value)
    if(!code) return stage('start','Enter the 12 characters shown on the other device.',true)
    begin(code)
  }
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(link.value)
      copy.textContent='Copied'
    }catch{
      link.select()
      note.textContent='Copy the selected invitation link.'
    }
  }
  match.onclick=()=>{
    match.disabled=true
    note.textContent='Waiting for confirmation on the other device…'
    session.confirm()
  }
  stop.onclick=()=>session?session.close():stage('start','')
  function refresh(){
    if(!location.hash.startsWith('#join=')) return
    const code=pairingCode(location.hash.slice(6))
    history.replaceState(history.state,'',location.pathname+location.search)
    if(session) return
    input.value=code
    stage('start',code?'Invitation received. Select Join to connect.':'This invitation is invalid.',!code)
  }
  return {refresh,cancel(){session?.close();input.value='';stage('start','')}}
}
