import {decodeArtwork} from '../image/codec.js'
import {scan} from '../qr/reader.js'
import {pages} from '../shared/pages.mjs'
import {pairingCode,preview} from './session.js'

// Never follow a scanned URL. Only take codes from known pairing pages.
function invitation(text){
  const origins=[location.origin]
  if(preview) origins.push('http://127.0.0.1:8080','http://localhost:8080')
  for(const origin of origins) for(const page of [pages.transfer,pages.clipboard]){
    const prefix=origin+page.path+'#join='
    if(text.startsWith(prefix)){
      const code=pairingCode(text.slice(prefix.length))
      if(code) return code
    }
  }
  throw new Error('This QR code is not an invitation for Jeerovan Connect. Scan the code on the other device.')
}

export async function readPhoto(file,signal){
  const image=await decodeArtwork(file,signal)
  try{
    signal.throwIfAborted()
    const text=await scan(image,signal)
    if(!text) throw new Error('No QR code found. Try a clearer photo or crop around the code.')
    return invitation(text)
  }finally{image.close?.()}
}

export async function readCamera(video,signal,notify){
  let stream
  function stop(){
    stream?.getTracks().forEach(track=>track.stop())
    if(video.srcObject===stream) video.srcObject=null
  }
  try{
    stream=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:'environment'},width:{ideal:960},height:{ideal:720}},audio:false
    })
    signal.throwIfAborted()
    signal.addEventListener('abort',stop,{once:true})
    video.srcObject=stream
    await video.play()
    signal.throwIfAborted()
    notify('Center the invitation QR code in the camera view.')
    while(!signal.aborted){
      if(stream.getVideoTracks()[0]?.readyState!=='live') throw new Error('Camera stopped. Try again or choose a QR image.')
      if(video.readyState>=2){
        const text=await scan(video,signal)
        if(text) return invitation(text)
      }
      await new Promise(resolve=>setTimeout(resolve,300))
    }
  }catch(error){
    if(error.name==='NotAllowedError') throw new Error('Camera access denied. Choose a QR image or enter the invitation code.')
    if(!stream) throw new Error('Camera unavailable. Choose a QR image or enter the invitation code.')
    throw error
  }finally{
    signal.removeEventListener('abort',stop)
    stop()
  }
}
