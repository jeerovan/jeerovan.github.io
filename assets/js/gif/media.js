import {decodeArtwork} from '../image/codec.js'

export const maxSide = 1024
export const maxSeconds = 30
export const maxFrames = 240
export const overlayBudget = 24_000_000

export function assetPixels(assets) {
  let total=0
  for (const image of assets.values()) total+=image.width*image.height*(image.frames?.length || 1)
  return total
}

export function dimensions(source,side) {
  const width = source.videoWidth || source.naturalWidth || source.width
  const height = source.videoHeight || source.naturalHeight || source.height
  const scale = side/Math.max(width,height)
  if (!width || !height) throw new Error('This file has no visible frames.')
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}
}

// Keep a bounded working copy instead of retaining every full camera image.
export async function photoFrame(file,signal) {
  const image = await decodeArtwork(file,signal)
  try {
    signal.throwIfAborted()
    const canvas = document.createElement('canvas')
    const side = Math.min(maxSide,Math.max(image.naturalWidth || image.width,image.naturalHeight || image.height))
    Object.assign(canvas,dimensions(image,side))
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    return {canvas,name:file.name,delay:500}
  } finally { image.close?.() }
}

function waitFor(video,event,signal) {
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const timer = setTimeout(fail,15000)
    function clear() {
      clearTimeout(timer)
      video.removeEventListener(event,done)
      video.removeEventListener('error',fail)
      signal.removeEventListener('abort',fail)
    }
    function done() { clear(); resolve() }
    function fail() {
      clear()
      reject(signal.reason || new Error('Cannot read this video. Try an MP4 or WebM that plays in this browser.'))
    }
    video.addEventListener(event,done)
    video.addEventListener('error',fail)
    signal.addEventListener('abort',fail)
  })
}

export function release(video) {
  if (!video) return
  URL.revokeObjectURL(video.src)
  video.removeAttribute('src')
  video.load()
}

export async function openVideo(file,signal) {
  const video = document.createElement('video')
  video.muted = video.playsInline = true
  video.preload = 'auto'
  video.src = URL.createObjectURL(file)
  try {
    await waitFor(video,'loadeddata',signal)
    // Browser-recorded WebM streams can omit a duration. Seek past the
    // timeline so the demuxer reads the last cluster before validation.
    if (video.duration===Infinity && file.type.startsWith('video/webm')) {
      await seek(video,1e6,signal)
      await seek(video,0,signal)
    }
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration<=0) {
      throw new Error('Choose a video with a known duration and a visible picture.')
    }
    return video
  } catch (error) {
    release(video)
    throw error
  }
}

export async function seek(video,time,signal) {
  signal.throwIfAborted()
  if (video.seeking || Math.abs(video.currentTime-time)>.0001 || video.readyState<2) {
    video.currentTime = time
    await waitFor(video,'seeked',signal)
  }
}

export function timeline(photos,clip,direction,speed,still,transition,repeat) {
  let frames
  if (clip) {
    const {start,end,fps} = clip
    const duration = end-start
    const count = Math.ceil(duration*fps-1e-7)
    if (count<2) throw new Error('Choose a longer clip or a higher frame rate for at least two frames.')
    if (duration>maxSeconds || count>maxFrames) throw new Error('Use a clip up to '+maxSeconds+' seconds with at most '+maxFrames+' frames.')
    frames = Array.from({length:count},(_,i)=>({time:start+i/fps,delay:1000*duration/count}))
      .filter(frame=>!clip.skipped.has(frame.time))
  } else if (still) {
    const timing=photos[0].timing
    const count=timing?.length || Math.min(maxFrames,Math.max(2,Math.round(still*10)))
    frames=Array.from({length:count},(_,i)=>({index:0,delay:timing?.[i] ?? still*1000/count}))
  }
  else frames = photos.map((photo,index)=>({index,delay:photo.delay}))
  if (direction==='reverse') frames.reverse()
  if (direction==='bounce') frames.push(...frames.slice(1,-1).reverse())
  if (!clip && !still && transition!=='none') {
    frames=frames.flatMap(({index,delay},i)=>{
      const next=frames[(i+1)%frames.length].index
      const count=repeat===-1 && i===frames.length-1 ? 1 : Math.min(10,Math.max(1,Math.floor(delay/80)))
      return Array.from({length:count},(_,step)=>({index,next,delay:delay/count,mix:transition==='hold' ? 0 : step/count}))
    })
  }
  if (frames.length>maxFrames) throw new Error('Reduce the clip or frame rate to keep the round trip within '+maxFrames+' frames.')
  // GIF delays are centiseconds. Round accumulated time to avoid drift.
  let exact=0, elapsed=0
  return frames.map(frame=>{
    exact+=Math.max(20,frame.delay/speed)
    const delay = Math.round(exact/10)*10-elapsed
    const start=elapsed
    elapsed+=delay
    return {...frame,delay,start}
  })
}

export function drawFrame(canvas,source,settings,index) {
  const {width,height} = canvas
  const ctx = canvas.getContext('2d')
  function draw(image,x,zoom) {
    const w=image.videoWidth || image.width, h=image.videoHeight || image.height
    const scale=(settings.crop ? Math.max : Math.min)(width/w,height/h)*zoom
    ctx.drawImage(image,x+(width-w*scale)/2,(height-h*scale)/2,w*scale,h*scale)
  }
  ctx.clearRect(0,0,width,height)
  if (!settings.transparent) {
    ctx.fillStyle = settings.background
    ctx.fillRect(0,0,width,height)
  }
  const {next,mix=0}=settings.frames[index]
  const slide=settings.transition==='slide', zoom=settings.transition==='zoom'
  draw(source,slide ? -mix*width : 0,zoom ? 1+mix*.3 : 1)
  if (mix) {
    ctx.globalAlpha=slide ? 1 : mix
    draw(settings.photos[next].canvas,slide ? (1-mix)*width : 0,zoom ? .75+mix*.25 : 1)
    ctx.globalAlpha=1
  }
  return settings.paint(canvas,index)
}
