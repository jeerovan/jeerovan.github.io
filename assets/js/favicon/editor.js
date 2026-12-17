import {bytes,exactBytes,picker,message,download} from '../shared/controls.js'
import {Draft} from '../shared/rules.js'
import {pages} from '../shared/pages.mjs'
import {decodeArtwork,artworkAccept} from '../image/codec.js'
import {square} from './art.js'
import {makePackage} from './package.js'

export function faviconEditor(root,icon) {
  root.className = 'favicon'
  root.innerHTML = `
    <h1>${pages.favicon.heading}</h1>
    <input type="file" hidden>
    <div class="empty">
      ${icon}
      <h2>Choose a logo or photo</h2>
      <p>${pages.favicon.description}</p>
      <button class="primary" data-pick>Choose image</button>
      <p>Or drop a PNG, SVG, JPEG, WebP or HEIC here.</p>
      <p>A square image of at least 512 × 512 works best.</p>
      <p>Your image stays on your device.</p>
    </div>
    <div class="loaded" hidden>
      <div class="row spread">
        <div><strong id="icon-name"></strong><p id="icon-size"></p></div>
        <div class="row"><button id="icon-replace">Replace</button><button id="icon-clear">Clear</button></div>
      </div>
      <div class="icon-previews" hidden>
        <figure><div class="tabs">
          <span><canvas width="16" height="16"></canvas></span>
          <span><canvas width="16" height="16"></canvas></span>
        </div><figcaption>Browser tabs</figcaption></figure>
        <figure><canvas class="touch" width="64" height="64"></canvas><figcaption>Apple</figcaption></figure>
        <figure><canvas class="android" width="64" height="64"></canvas><figcaption>Android</figcaption></figure>
        <figure><img width="32" height="32" alt=""><figcaption>Safari pin</figcaption></figure>
      </div>
      <div class="row actions">
        <button class="primary" id="icon-download" disabled>Download ZIP</button>
        <span id="icon-count"></span>
      </div>
      <form>
        <div class="fields">
          <label>Framing<select name="framing">
            <option value="fit">Fit image</option><option value="crop">Crop to square</option>
          </select></label>
          <label>Background<input type="color" name="background" value="#ffffff"></label>
          <label>Site name (optional)<input type="text" name="site" placeholder="My Site" maxlength="60"></label>
        </div>
        <label class="check"><input type="checkbox" name="fill">Fill transparent areas on browser icons</label>
        <p>Apple, Android maskable and Windows icons always use a solid background.</p>
      </form>
      <details>
        <summary>What’s in the ZIP?</summary>
        <p>Browser icons in ICO, PNG and SVG, an Apple touch icon, a monochrome Safari pin, Android icons, a web manifest and a Windows tile.</p>
        <p>Open README.txt for the HTML to copy into your site and instructions for deploying at the root or in a subfolder.</p>
      </details>
    </div>
    <p role="status" aria-live="polite"></p>`
  const $ = selector => root.querySelector(selector)
  const status = $('[role=status]')
  const form = $('form')
  const button = $('#icon-download')
  const draft = new Draft()
  let frames, reading, timer

  function showPreviews(result) {
    for (const canvas of root.querySelectorAll('.icon-previews canvas')) {
      const image = canvas.classList.contains('touch') ? result.apple :
        canvas.classList.contains('android') ? result.maskable : result.small
      const ctx = canvas.getContext('2d')
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
    }
    $('.icon-previews img').src = 'data:image/svg+xml,'+encodeURIComponent(result.mask)
    $('.icon-previews').hidden = false
  }

  function prepare(delay=0) {
    clearTimeout(timer)
    const signal = draft.start()
    button.disabled = true
    $('#icon-count').textContent = ''
    message(status,'Preparing icons…')
    timer = setTimeout(async () => {
      try {
        const {background,fill,site,framing} = form.elements
        const result = await makePackage(frames[framing.value],{
          background:background.value,fill:fill.checked,name:site.value.trim()
        },signal)
        signal.throwIfAborted()
        draft.verify(signal,result.blob,'favicons.zip',{archive:result.blob.type==='application/zip'})
        showPreviews(result)
        $('#icon-count').textContent = result.count+' files · '+bytes(result.blob.size)
        button.disabled = !!reading
        if (!reading) message(status,'')
      } catch (error) {
        if (signal.aborted) return
        $('.icon-previews').hidden = true
        message(status,error.message,'error')
      }
    },delay)
  }

  function stopReading() {
    reading?.abort()
    reading = null
    button.disabled = !draft.result
    form.inert = false
  }

  async function load(file) {
    stopReading()
    reading = new AbortController()
    const {signal} = reading
    button.disabled = true
    form.inert = true
    message(status,'Reading image…')
    let image
    try {
      image = await decodeArtwork(file,signal)
      signal.throwIfAborted()
      const {width,height} = image
      const fit = square(image,512)
      const crop = width===height ? fit : square(image,512,{crop:true})
      frames = {fit,crop}
      $('#icon-name').textContent = file.name
      $('#icon-size').textContent = width+' × '+height+' · '+bytes(file.size)
      $('#icon-size').title = exactBytes(file.size)
      $('.empty').hidden = true
      $('.loaded').hidden = false
      $('.icon-previews').hidden = true
      stopReading()
      prepare()
    } catch (error) {
      if (!signal.aborted) {
        stopReading()
        message(status,error.message,'error')
      }
    } finally {
      image?.close?.()
    }
  }

  picker(root,artworkAccept,load)
  $('#icon-replace').onclick = () => $('[type=file]').click()
  $('#icon-clear').onclick = () => {
    clearTimeout(timer)
    draft.invalidate()
    stopReading()
    frames = null
    form.reset()
    $('.loaded').hidden = true
    $('.empty').hidden = false
    $('.icon-previews img').removeAttribute('src')
    for (const canvas of root.querySelectorAll('canvas')) canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
    $('#icon-name').textContent = $('#icon-size').textContent = ''
    message(status,'')
    $('[data-pick]').focus()
  }
  form.onsubmit = event => event.preventDefault()
  form.oninput = () => prepare(140)
  button.onclick = () => download(draft,status)
  return {cancel() {
    if (reading) {
      stopReading()
      message(status,'')
    }
  }}
}
