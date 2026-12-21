import {encode} from '../image/codec.js'
import {button} from '../shared/document-tool.js'

export function camera(root,get,say,add) {
  root.insertAdjacentHTML('beforeend',`<dialog class="doc-panel" data-local="cameraDialog">
    <h2>Capture page</h2>
    <video muted autoplay playsinline data-local="video"></video>
    <small data-local="help">Keep all four corners in view.</small>
    <div class="row">${button('capture','Capture',true)}${button('closeCamera','Close')}</div>
  </dialog>`)
  const dialog=get('cameraDialog'),video=get('video')
  let session
  function stop() {
    session?.abort()
    session=null
    video.srcObject?.getTracks().forEach(track=>track.stop())
    video.srcObject=null
    dialog.close()
  }
  get('closeCamera').onclick=dialog.oncancel=stop
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop()})
  window.addEventListener('pagehide',stop)
  get('camera').onclick=get('again').onclick=async()=>{
    if(!navigator.mediaDevices?.getUserMedia) {
      get('native').click()
      return
    }
    session=new AbortController()
    const {signal}=session
    get('capture').disabled=true
    get('help').textContent='Allow camera access to capture this page.'
    dialog.showModal()
    try {
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:2560},height:{ideal:1920}},audio:false})
      if(signal.aborted) {stream.getTracks().forEach(track=>track.stop());return}
      video.srcObject=stream
      await video.play()
      signal.throwIfAborted()
      get('help').textContent='Keep all four corners in view.'
      get('capture').disabled=false
    } catch {
      if(!signal.aborted) {
        stop()
        say('Camera unavailable. Check site permissions or choose a photo from your device.','error')
      }
    }
  }
  get('native').onchange=e=>{
    if(e.target.files.length) add([...e.target.files])
    e.target.value=''
  }
  get('capture').onclick=async()=>{
    const {signal}=session
    const canvas=document.createElement('canvas')
    get('capture').disabled=true
    try {
      canvas.width=video.videoWidth;canvas.height=video.videoHeight
      canvas.getContext('2d').drawImage(video,0,0)
      const photo=await encode(canvas,'image/jpeg',.96)
      signal.throwIfAborted()
      stop()
      add([new File([photo],'camera.jpg',{type:photo.type})])
    } catch {
      if(!signal.aborted) {stop();say('Cannot capture this frame. Try again or choose a photo.','error')}
    } finally {canvas.width=0}
  }
  return stop
}
