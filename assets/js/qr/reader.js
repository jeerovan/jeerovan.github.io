import {decodeArtwork,artworkAccept} from '../image/codec.js'
import {message,picker} from '../shared/controls.js'
import {pages} from '../shared/pages.mjs'

export function scan(image,signal,{live=false}={}) {
  const width = image.videoWidth || image.width
  const height = image.videoHeight || image.height
  if (!width || !height) throw new Error('No picture available. Take another photo or choose an image.')
  const edge = Math.max(width,height)
  // Start small for phone cameras. Retry at higher resolution for a small
  // code in a large photo, without allocating a full-size phone canvas.
  // Keep small originals pixel-aligned. Resizing a 320 px code to 512 px
  // can distort fine modules, so use the enlarged copy only as a fallback.
  const sizes = [Math.min(1024,edge)]
  if (edge<512) sizes.push(512)
  if (edge>1024) sizes.push(Math.min(edge,2048))
  const worker = new Worker(new URL('./worker.js',import.meta.url))
  const canvas = document.createElement('canvas')
  let abort, timer
  return new Promise((resolve,reject)=>{
    abort = () => reject(signal.reason)
    signal.addEventListener('abort',abort,{once:true})
    worker.onerror = () => reject(new Error('Could not start the QR reader. Reload the page and try again.'))
    function attempt() {
      const ratio = (live ? sizes[0] : sizes.shift())/edge
      const w = Math.max(1,Math.round(width*ratio))
      const h = Math.max(1,Math.round(height*ratio))
      // A white border also makes tightly cropped and transparent codes readable.
      canvas.width = w+32
      canvas.height = h+32
      const ctx = canvas.getContext('2d',{willReadFrequently:true})
      ctx.fillStyle = 'white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.imageSmoothingEnabled = ratio<=1
      ctx.drawImage(image,16,16,w,h)
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height)
      worker.postMessage(pixels,[pixels.data.buffer])
    }
    function next() {
      if (live && !image.srcObject?.active) return reject(new Error('Camera stopped. Try again or choose an image.'))
      try { attempt() } catch (error) { reject(error) }
    }
    worker.onmessage = ({data})=>{
      if (data!==null) resolve(data)
      // Keep one worker and one frame in flight while the camera is open.
      else if (live) timer = setTimeout(next,200)
      else if (sizes.length) next()
      else resolve(null)
    }
    next()
  }).finally(()=>{
    clearTimeout(timer)
    worker.terminate()
    signal.removeEventListener('abort',abort)
    canvas.width = canvas.height = 0
  })
}

function webLink(text) {
  if (!/^https?:\/\//i.test(text) || /\s/.test(text)) return null
  try {
    const url = new URL(text)
    if (!url.username && !url.password) return url
  } catch { /* Keep malformed links as plain text. */ }
  return null
}

export function qrReader(root,icon,restyle) {
  root.className = 'qr'
  root.innerHTML = `
    <input id="qr-gallery" type="file" hidden>
    <div class="empty">
      ${icon}
      <h2>Scan a QR code</h2>
      <p>${pages.qr.description}</p>
      <div class="row">
        <button id="qr-camera" class="primary">Scan</button>
        <button data-pick>Choose image</button>
      </div>
      <p>Include the whole code and a little space around it.</p>
      <p class="qr-paste">You can also paste a screenshot here.</p>
    </div>
    <div id="qr-view" hidden>
      <video autoplay muted playsinline aria-label="Camera preview"></video>
    </div>
    <p role="status" aria-live="polite"></p>
    <button id="qr-stop" hidden>Cancel</button>
    <div id="qr-result" hidden>
      <h2>QR code contents</h2>
      <textarea readonly dir="auto" aria-label="QR code contents" spellcheck="false"></textarea>
      <p id="qr-host"></p>
      <div class="row actions">
        <button class="primary" id="qr-copy">Copy text</button>
        <button id="qr-redesign">Restyle QR</button>
      </div>
      <button id="qr-again">Scan another</button>
    </div>`
  const $ = selector => root.querySelector(selector)
  const status = $('[role=status]')
  const video = $('video')
  const result = $('#qr-result')
  const output = $('textarea')
  const open = document.createElement('a')
  Object.assign(open,{id:'qr-open',className:'button',target:'_blank',rel:'noopener noreferrer',textContent:'Open link ↗'})
  let job, stream, text = ''

  function stopCamera() {
    stream?.getTracks().forEach(track=>track.stop())
    stream = null
    video.srcObject = null
    $('#qr-view').hidden = true
  }

  function reset() {
    job?.abort()
    job = null
    stopCamera()
    text = output.value = ''
    $('#qr-host').textContent = ''
    open.removeAttribute('href')
    open.remove()
    result.hidden = $('#qr-stop').hidden = true
    $('.empty').hidden = false
    message(status,'')
  }

  function start(label) {
    reset()
    job = new AbortController()
    $('.empty').hidden = true
    $('#qr-stop').hidden = false
    message(status,label)
    return job.signal
  }

  function fail(reason) {
    reset()
    message(status,reason,'error')
  }

  async function read(file) {
    const signal = file ? start('Reading image…') : job.signal
    let image
    try {
      if (file) {
        image = await decodeArtwork(file,signal)
        signal.throwIfAborted()
      }
      message(status,file ? 'Scanning for a QR code…' : 'Scanning… Center the QR code in the camera view.')
      const detected = await scan(image || video,signal,{live:!file})
      signal.throwIfAborted()
      if (detected===null) return fail('No QR code found. Try a clearer photo or crop the picture around one code.')
      if (!detected) return fail('This QR code has no readable text.')
      stopCamera()
      $('#qr-stop').hidden = true
      result.hidden = false
      text = output.value = detected
      const url = webLink(text)
      if (url) {
        open.href = url.href
        $('#qr-redesign').after(open)
        $('#qr-host').textContent = 'Opens '+url.host+'. Check the address before continuing.'
      }
      message(status,'QR code found.','success')
      output.focus()
    } catch (error) {
      if (!signal.aborted) fail(error.message)
    } finally {
      image?.close?.()
    }
  }

  $('#qr-camera').onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      return fail('Camera access requires HTTPS or localhost in a supported browser. You can still choose an image.')
    }
    const signal = start('Waiting for camera access…')
    try {
      const source = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if (signal.aborted || document.hidden) {
        source.getTracks().forEach(track=>track.stop())
        if (!signal.aborted) reset()
        return
      }
      stream = source
      video.srcObject = source
      $('#qr-view').hidden = false
      await video.play()
      signal.throwIfAborted()
      read()
    } catch (error) {
      if (!signal.aborted) fail(error.name==='NotAllowedError'
        ? 'Camera access denied. Allow the camera in site settings and try again, or choose an image.'
        : 'Camera unavailable. Check your camera or choose an image from your device.')
    }
  }
  picker(root,artworkAccept,read)
  document.addEventListener('paste',event=>{
    if (root.hidden || $('.empty').hidden) return
    const file = event.clipboardData?.files[0]
    if (file?.type.startsWith('image/')) {
      event.preventDefault()
      read(file)
    }
  })
  $('#qr-again').onclick = $('#qr-stop').onclick = () => {
    reset()
    $('#qr-camera').focus()
  }
  $('#qr-redesign').onclick = ()=>restyle(text)
  $('#qr-copy').onclick = async () => {
    const {signal} = job
    try {
      await navigator.clipboard.writeText(text)
      if (!signal.aborted) message(status,'Copied.','success')
    } catch {
      if (signal.aborted) return
      output.focus()
      output.select()
      message(status,'Text selected. Use Copy on your device.')
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && stream) reset()
  })
  window.addEventListener('pagehide',reset)
  return {cancel:reset}
}
