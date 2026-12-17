import {artworkAccept,decodeArtwork} from '../image/codec.js'
import {picker,message} from '../shared/controls.js'
import {dominant,hex} from './palette.js'

function spectrum() {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 200
  const ctx = canvas.getContext('2d')
  const hue = ctx.createLinearGradient(0,0,720,0)
  for (let i=0;i<=6;i++) hue.addColorStop(i/6,'hsl('+60*i+',100%,50%)')
  ctx.fillStyle = hue
  ctx.fillRect(0,0,720,200)
  const light = ctx.createLinearGradient(0,0,0,200)
  light.addColorStop(0,'white')
  light.addColorStop(.5,'#ffffff00')
  light.addColorStop(.5,'#00000000')
  light.addColorStop(1,'black')
  ctx.fillStyle = light
  ctx.fillRect(0,0,720,200)
  return canvas
}

export function sampler(root,onPick,onImage) {
  const $ = selector=>root.querySelector(selector)
  const status = $('.sample-status'), camera = $('.color-camera'), video = $('video')
  const canvas = $('.sample-image'), marker = $('.pixel-marker'), lens = $('.pixel-lens')
  const patch = lens.getContext('2d',{willReadFrequently:true})
  patch.imageSmoothingEnabled = false
  const rainbow = spectrum()
  let source, width, height, x=0, y=0, job, pointer

  function paint(target,image,w,h,smooth) {
    const ctx = target.getContext('2d')
    ctx.imageSmoothingEnabled = smooth
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,target.width,target.height)
    ctx.drawImage(image,0,0,w,h,0,0,target.width,target.height)
  }
  function display(image) {
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height
    if (!w || !h) throw new Error('This image has no visible pixels.')
    const scale = image===rainbow ? 1 : 1440/Math.max(w,h)
    canvas.width = Math.max(1,Math.round(w*scale))
    canvas.height = Math.max(1,Math.round(h*scale))
    paint(canvas,image,w,h,scale<1)
    source?.close?.()
    source = image
    width = w
    height = h
    x = Math.floor(w/2)
    y = Math.floor(h/2)
    marker.hidden = lens.hidden = true
    const photo = source!==rainbow
    $('[data-spectrum]').hidden = !photo
    if (photo) {
      const sample = document.createElement('canvas')
      const ratio = Math.min(1,180/Math.max(w,h))
      sample.width = Math.max(1,Math.round(w*ratio))
      sample.height = Math.max(1,Math.round(h*ratio))
      paint(sample,image,w,h,false)
      onImage(dominant(sample.getContext('2d').getImageData(0,0,sample.width,sample.height).data))
    } else onImage([])
    message(status,photo ? w+' × '+h+' pixels · Drag to magnify a pixel.' : 'Pick from the spectrum, drop an image or paste a screenshot.')
  }

  // Read an unscaled crop of the original, including its exact center pixel.
  function sample() {
    patch.fillStyle = '#fff'
    patch.fillRect(0,0,11,11)
    patch.drawImage(source,x-5,y-5,11,11,0,0,11,11)
    const color = hex(patch.getImageData(5,5,1,1).data.slice(0,3))
    marker.style.left = (x+.5)*100/width+'%'
    marker.style.top = (y+.5)*100/height+'%'
    marker.style.background = color
    marker.hidden = false
    lens.classList.toggle('left',x>=width/2)
    onPick(color)
  }
  function drag(e) {
    if (pointer!==e.pointerId) return
    const rect = canvas.getBoundingClientRect()
    x = Math.min(width-1,Math.max(0,Math.floor((e.clientX-rect.left)*width/rect.width)))
    y = Math.min(height-1,Math.max(0,Math.floor((e.clientY-rect.top)*height/rect.height)))
    sample()
  }
  canvas.onpointerdown = e=>{
    if (pointer!==undefined || e.button!==0) return
    canvas.setPointerCapture(pointer=e.pointerId)
    lens.hidden = false
    drag(e)
  }
  canvas.onpointermove = drag
  canvas.onlostpointercapture = ()=>{ pointer = undefined; lens.hidden = true }
  canvas.onkeydown = e=>{
    const step = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
    if (!step) return
    e.preventDefault()
    x = Math.min(width-1,Math.max(0,x+step[0]))
    y = Math.min(height-1,Math.max(0,y+step[1]))
    sample()
    lens.hidden = false
  }
  canvas.onblur = ()=>{ lens.hidden = true }

  function cancel() {
    job?.abort()
    job = null
    video.srcObject?.getTracks().forEach(track=>track.stop())
    video.srcObject = null
    camera.hidden = true
    $('.sample-stage').hidden = false
    $('[data-capture]').disabled = true
    if (status.dataset.kind==='busy') message(status,'')
  }
  function start(text) {
    cancel()
    job = new AbortController()
    message(status,text,'busy')
    return job.signal
  }
  async function load(file) {
    const signal = start('Opening image…')
    let image
    try {
      image = await decodeArtwork(file,signal)
      signal.throwIfAborted()
      display(image)
    } catch (error) {
      if (source!==image) image?.close?.()
      if (!signal.aborted) message(status,error.message,'error')
    }
  }
  picker(root,artworkAccept,load)
  document.addEventListener('paste',e=>{
    if (root.hidden) return
    const file = e.clipboardData?.files[0]
    if (file) { e.preventDefault(); load(file) }
  })
  $('[data-camera]').onclick = async ()=>{
    if (!navigator.mediaDevices?.getUserMedia) {
      if (navigator.maxTouchPoints && 'capture' in document.createElement('input')) {
        const cameraFile = document.createElement('input')
        cameraFile.type = 'file'
        cameraFile.accept = 'image/*'
        cameraFile.capture = 'environment'
        cameraFile.onchange = ()=>{ if (cameraFile.files.length) load(cameraFile.files[0]) }
        cameraFile.click()
        return
      }
      return message(status,'Camera access needs HTTPS or localhost. You can still choose a photo.','error')
    }
    const signal = start('Waiting for camera access…')
    camera.hidden = false
    $('.sample-stage').hidden = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if (signal.aborted || document.hidden) {
        stream.getTracks().forEach(track=>track.stop())
        if (!signal.aborted) cancel()
        return
      }
      video.srcObject = stream
      await video.play()
      signal.throwIfAborted()
      $('[data-capture]').disabled = false
      message(status,'')
    } catch (error) {
      if (signal.aborted) return
      cancel()
      message(status,error.name==='NotAllowedError' ? 'Camera access denied. Allow camera access or choose a photo.' : 'Camera unavailable. Choose a photo instead.','error')
    }
  }
  $('[data-capture]').onclick = ()=>{
    const photo = document.createElement('canvas')
    photo.width = video.videoWidth
    photo.height = video.videoHeight
    try {
      photo.getContext('2d').drawImage(video,0,0)
      display(photo)
    } catch { message(status,'Unable to capture a photo. Please try again.','error') }
    finally { cancel() }
  }
  $('[data-stop]').onclick = cancel
  $('[data-spectrum]').onclick = ()=>{ cancel(); display(rainbow) }
  document.addEventListener('visibilitychange',()=>{ if (document.hidden && !camera.hidden) cancel() })
  window.addEventListener('pagehide',cancel)
  display(rainbow)
  return {cancel,clearMarker(){ marker.hidden = lens.hidden = true }}
}
