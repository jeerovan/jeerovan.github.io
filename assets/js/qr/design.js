import {picker} from '../shared/controls.js'
import {decodeArtwork,artworkAccept} from '../image/codec.js'
import {square} from '../favicon/art.js'
import {grayscale} from './art.js'

export function design(root,update,load) {
  root.innerHTML = `
    <fieldset><legend>Shape</legend>
      <div class="row shapes">
        <button data-shape="circle" aria-pressed="true">Circles</button>
        <button data-shape="triangle" aria-pressed="false">Triangles</button>
        <button data-shape="square" aria-pressed="false">Squares</button>
        <button data-shape="round" aria-pressed="false">Rounded</button>
      </div>
    </fieldset>
    <div class="row photo-choice">
      <div data-art="photo"><input type="file" hidden><button data-pick>Add photo</button><button id="qr-remove" hidden>Remove photo</button></div>
      <div data-art="logo"><input type="file" hidden><button data-pick>Add logo</button><button hidden>Remove logo</button></div>
    </div>
    <p id="photo-name" hidden></p><p id="logo-name" hidden></p>
    <p>Photos become grayscale artwork. Logos appear in the center.</p>
    <details id="qr-crop" hidden><summary>Position photo</summary>
      <label>Zoom<input type="range" id="qr-zoom" min="100" max="300" value="100"></label>
      <label>Horizontal position<input type="range" id="qr-x" min="0" max="100" value="50"></label>
      <label>Vertical position<input type="range" id="qr-y" min="0" max="100" value="50"></label>
    </details>
    <details><summary>Colors &amp; corners</summary>
      <div id="qr-colors">
        <div class="fields">
          <label>Ink<input type="color" id="qr-ink" value="#123e35"></label>
          <label>Background<input type="color" id="qr-bg" value="#ffffff"></label>
        </div>
        <label class="check"><input type="checkbox" id="qr-gradient">Gradient</label>
        <label hidden>Second ink color<input type="color" id="qr-end" value="#59247b"></label>
        <label class="check"><input type="checkbox" id="qr-join">Connect adjacent marks</label>
      </div>
      <label class="check"><input type="checkbox" id="qr-transparent">Transparent background</label>
      <p id="qr-paper" hidden>Verified against white. Use on a light surface.</p>
      <label class="check"><input type="checkbox" id="qr-round">Rounded corners</label>
    </details>
    <details><summary>Frame &amp; caption</summary>
      <label>Caption<input id="qr-caption" placeholder="Scan me" maxlength="48"></label>
      <label class="check"><input type="checkbox" id="qr-frame">Add frame</label>
    </details>
    <label>Export width in pixels<input id="qr-width" type="number" min="256" max="3072" placeholder="Automatic"></label>`
  const $ = s=>root.querySelector(s)
  const images = {}
  let picture
  function crop() {
    return grayscale(picture,$('#qr-zoom').value/100,$('#qr-x').value/100,$('#qr-y').value/100)
  }
  function display(key,value,name='') {
    images[key] = value
    const area = $('[data-art='+key+']')
    area.querySelector('[data-pick]').textContent = (value?'Replace ':'Add ')+key
    area.querySelector('button:last-child').hidden = !value
    $('#'+key+'-name').hidden = !value
    $('#'+key+'-name').textContent = name
    $('#qr-colors').hidden = !!images.photo
    $('#qr-crop').hidden = !images.photo
    if (key==='photo' && !value) picture = null
  }
  for (const area of root.querySelectorAll('[data-art]')) {
    const key = area.dataset.art
    picker(area,artworkAccept,file=>load('Preparing '+key+'…',async signal=>{
      const img = await decodeArtwork(file,signal)
      try {
        signal.throwIfAborted()
        if (key==='photo') {
          // Bound the retained copy without losing the original aspect ratio.
          const ratio = Math.min(1,2048/Math.max(img.width,img.height))
          picture = document.createElement('canvas')
          picture.width = Math.max(1,Math.round(img.width*ratio))
          picture.height = Math.max(1,Math.round(img.height*ratio))
          picture.getContext('2d').drawImage(img,0,0,picture.width,picture.height)
          for (const f of root.querySelectorAll('#qr-crop input')) f.value = f.defaultValue
          display(key,crop(),file.name)
        } else display(key,square(img,384).toDataURL('image/png'),file.name)
      } finally { img.close?.() }
    }))
    area.querySelector('button:last-child').onclick = ()=>{
      display(key,null)
      update()
    }
  }
  function select(button) {
    $('[aria-pressed=true]').setAttribute('aria-pressed','false')
    button.setAttribute('aria-pressed','true')
  }
  for (const button of root.querySelectorAll('[data-shape]')) {
    button.onclick = ()=>{ select(button); update() }
  }
  function sync() {
    $('#qr-end').parentElement.hidden = !$('#qr-gradient').checked
    $('#qr-bg').disabled = $('#qr-transparent').checked
    $('#qr-paper').hidden = !$('#qr-transparent').checked
  }
  root.oninput = e=>{
    if (e.target.type==='file') return
    if (e.target.type==='range') images.photo = null
    sync()
    update(180)
  }
  return {
    reset() {
      for (const group of root.querySelectorAll('details')) group.open = false
      for (const field of root.querySelectorAll('input')) {
        field.checked = false
        field.value = field.defaultValue
      }
      display('photo',null)
      display('logo',null)
      select($('[data-shape=circle]'))
      sync()
    },
    options() {
      const width = $('#qr-width')
      if (!width.validity.valid) throw new Error('Choose a whole number from 256 to 3,072 pixels.')
      if (picture && !images.photo) images.photo = crop()
      return {...images,shape:$('[aria-pressed=true]').dataset.shape,ink:$('#qr-ink').value,join:$('#qr-join').checked,
        background:$('#qr-bg').value,transparent:$('#qr-transparent').checked,
        gradient:$('#qr-gradient').checked && $('#qr-end').value,
        caption:$('#qr-caption').value.trim(),rounded:$('#qr-round').checked,
        frame:$('#qr-frame').checked,width:Number(width.value)}
    }
  }
}
