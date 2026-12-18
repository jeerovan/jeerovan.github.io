import {dimensions,drawFrame,seek} from './media.js'

function send(worker,data,signal) {
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const abort = ()=>reject(signal.reason)
    signal.addEventListener('abort',abort,{once:true})
    worker.onmessage = event=>{
      signal.removeEventListener('abort',abort)
      resolve(event.data)
    }
    worker.onerror = ()=>{
      signal.removeEventListener('abort',abort)
      reject(new Error('Could not encode the animation. Try fewer frames or a smaller size.'))
    }
    worker.postMessage(data,[data.pixels.buffer])
  })
}

// One frame in flight, including when reversing a video or retrying at a
// smaller size. Keep the worker separate from the UI and local font set.
async function encodePass(settings,side,signal,progress) {
  const {photos,video,frames,colors,repeat} = settings
  const {width,height} = dimensions(settings,side)
  const canvas = document.createElement('canvas')
  Object.assign(canvas,{width,height})
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  let worker
  try {
    for (const [i,frame] of frames.entries()) {
      signal.throwIfAborted()
      progress(i+1,frames.length,width,height)
      if (video) await seek(video,frame.time,signal)
      if (settings.render) settings.render(canvas,i)
      else drawFrame(canvas,video || photos[frame.index].canvas,settings,i)
      const pixels = ctx.getImageData(0,0,width,height).data
      const last = i===frames.length-1
      // Start after any initial video seek so loading errors reach send().
      worker ??= new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
      const result = await send(worker,{pixels,width,height,delay:frame.delay,colors,repeat,last,transparent:settings.transparent},signal)
      if (last) return {blob:new Blob([result.bytes],{type:'image/gif'}),width,height,size:result.bytes.length}
      // Stop an oversized attempt before it exhausts the device's memory.
      if (result.size>32_000_000) return {size:result.size*frames.length/(i+1)}
    }
  } finally {
    worker?.terminate()
    canvas.width = 0
  }
}

export async function fitGif(settings,signal,progress) {
  const {limit} = settings
  let side = Math.max(settings.width,settings.height)
  const minimum = Math.min(48,side)
  for (let attempt=0;attempt<6;attempt++) {
    const result = await encodePass(settings,side,signal,progress)
    signal.throwIfAborted()
    if (result.blob && result.size<=limit) return result
    if (side===minimum) break
    const scale = Math.min(.9,.92*Math.sqrt(limit/result.size))
    side = attempt===4 ? minimum : Math.max(minimum,Math.floor(side*scale))
  }
  throw new Error('Could not fit the size limit. Use fewer frames, fewer colors or a higher limit.')
}
