import {decodeArtwork} from '../image/codec.js'
import {barcode} from './nutrition.mjs'

function reader(signal) {
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  return {
    read(image,edge,deep) {
      signal.throwIfAborted()
      const w=image.videoWidth||image.width,h=image.videoHeight||image.height
      if(!w||!h) return Promise.resolve(null)
      const scale=Math.min(1,edge/Math.max(w,h))
      canvas.width=Math.max(1,Math.round(w*scale))
      canvas.height=Math.max(1,Math.round(h*scale))
      ctx.fillStyle='white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
      return new Promise((resolve,reject)=>{
        const abort=()=>reject(signal.reason)
        signal.addEventListener('abort',abort,{once:true})
        worker.onmessage=e=>{
          signal.removeEventListener('abort',abort)
          resolve(e.data && barcode(e.data))
        }
        worker.onerror=()=>{
          signal.removeEventListener('abort',abort)
          reject(Error('Could not load the barcode reader. Try entering the number.'))
        }
        worker.postMessage({pixels,deep},[pixels.data.buffer])
      })
    },
    close(){worker.terminate();canvas.width=0}
  }
}

export async function photoCode(file,signal) {
  const image=await decodeArtwork(file,signal)
  let scanner
  try {
    signal.throwIfAborted()
    scanner=reader(signal)
    return await scanner.read(image,1200,false)||await scanner.read(image,2450,true)
  } finally {
    image.close?.()
    scanner?.close()
  }
}

export async function cameraCode(video,signal,notify) {
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
    facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}
  }})
  let scanner
  function stop() {
    stream.getTracks().forEach(track=>track.stop())
    if(video.srcObject===stream) {
      video.srcObject=null
      video.hidden=true
    }
  }
  try {
    signal.throwIfAborted()
    signal.addEventListener('abort',stop,{once:true})
    video.srcObject=stream
    video.hidden=false
    await video.play()
    signal.throwIfAborted()
    scanner=reader(signal)
    notify('Hold the barcode level and fill the frame. Scanning…')
    let frames=0
    while(!signal.aborted) {
      const code=await scanner.read(video,1280,++frames%6===0)
      if(code) return code
      await new Promise(resolve=>setTimeout(resolve,200))
    }
  } finally {
    signal.removeEventListener('abort',stop)
    stop()
    scanner?.close()
  }
}
