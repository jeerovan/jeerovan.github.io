import {contrast} from '../shared/color.js'
import {message,downloadFile} from '../shared/controls.js'
import {pages} from '../shared/pages.mjs'
import {formats,generate,normalize} from './palette.js'
import {sampler} from './sampler.js'
import {exportPalette} from './export.js'

function swatch(color,select) {
  const button = document.createElement('button')
  button.type = 'button'
  button.style.backgroundColor = color
  button.title = color
  button.setAttribute('aria-label','Use '+color)
  button.onclick = ()=>select(color)
  return button
}

// Attach choices to existing inputs so editor validation and undo still apply.
export function showPalette(root,colors) {
  for (const input of root.querySelectorAll('input[type=color]')) {
    const label = input.closest('label')
    let choices = label.nextElementSibling
    if (!choices?.classList.contains('picked-colors')) {
      if (!colors.length) continue
      const wrapper = document.createElement('div')
      wrapper.className = 'palette-field'
      label.before(wrapper)
      choices = document.createElement('div')
      choices.className = 'picked-colors'
      wrapper.append(label,choices)
    }
    choices.replaceChildren(...colors.map(color=>swatch(color,hex=>{
      if (input.disabled) return
      input.value = hex
      for (const type of ['input','change']) input.dispatchEvent(new Event(type,{bubbles:true}))
    })))
  }
}

export function colorPicker(root) {
  root.className = 'color-picker'
  root.innerHTML = `<h1>${pages.colors.heading}</h1>
    <p>${pages.colors.description}</p>
    <div class="row color-sources">
      <input type="file" hidden>
      <button class="primary" data-pick>Choose image</button>
      <button data-camera>Take photo</button>
      <button data-spectrum hidden>Spectrum</button>
    </div>
    <p class="sample-status" role="status"></p>
    <div class="color-camera" hidden>
      <video muted playsinline autoplay aria-label="Camera preview"></video>
      <div class="row"><button class="primary" data-capture disabled>Capture</button><button data-stop>Cancel</button></div>
    </div>
    <div class="sample-stage">
      <div class="sample-area">
        <canvas class="sample-image" tabindex="0" aria-label="Pick a color by dragging or using the arrow keys"></canvas>
        <span class="pixel-marker" hidden></span>
      </div>
      <canvas class="pixel-lens" width="11" height="11" aria-hidden="true" hidden></canvas>
    </div>
    <div class="color-selection">
      <input type="color" aria-label="Selected color" id="picked-color">
      <label>HEX<input id="color-hex" spellcheck="false" autocomplete="off" maxlength="7"></label>
      <button data-copy="HEX">Copy</button>
      <button data-save>Save color</button>
    </div>
    <div class="color-values">${['RGB','HSL','CMYK'].map(key=>`<button data-copy="${key}">
      <span>${key==='CMYK' ? 'CMYK (approx.)' : key}</span><strong></strong></button>`).join('')}</div>
    <p class="color-status" role="status"></p>
    <div class="row spread palette-heading">
      <h2>Palette generator</h2>
      <select id="palette-mode" aria-label="Palette type">
        <option value="image" disabled>Image colors</option>
        <option value="complementary" selected>Complementary</option>
        <option value="analogous">Analogous</option>
        <option value="triadic">Triadic</option>
        <option value="tones">Tints and shades</option>
        <option value="saved" disabled>Saved colors</option>
      </select>
    </div>
    <div class="palette-strip"></div>
    <p class="palette-hint"></p>
    <div class="row palette-actions">
      <select aria-label="Palette file format" id="palette-format"><option>PNG</option><option>SVG</option><option>CSS</option><option>JSON</option></select>
      <button class="primary" data-export>Download palette</button>
      <button data-clear hidden>Clear saved</button>
    </div>
    <p class="export-status" role="status"></p>
    <h2>Contrast checker</h2>
    <div class="contrast-preview">Aa <span>Sample text</span></div>
    <div class="contrast-inputs">
      <label>Text<input type="color" id="contrast-text"></label>
      <button data-swap aria-label="Swap text and background colors">⇄</button>
      <label>Background<input type="color" id="contrast-bg" value="#ffffff"></label>
    </div>
    <div class="row spread contrast-report" aria-live="polite">
      <strong></strong><span></span><span></span>
    </div>`
  const $ = selector=>root.querySelector(selector)
  const input = $('#picked-color'), code = $('#color-hex'), status = $('.color-status')
  const mode = $('#palette-mode'), strip = $('.palette-strip'), save = $('[data-save]')
  const foreground = $('#contrast-text'), background = $('#contrast-bg')
  const valueButtons = root.querySelectorAll('[data-copy],[data-save]')
  const saved = []
  let color = '#205448', extracted = [], palette = [], touched = false
  function checkContrast() {
    const a = foreground.value, b = background.value
    Object.assign($('.contrast-preview').style,{color:a,background:b})
    const ratio = contrast(a,b)
    const level = (aa,aaa)=>ratio>=aaa ? 'AAA' : ratio>=aa ? 'AA' : 'Fails AA'
    $('.contrast-report strong').textContent = ratio.toFixed(2)+':1'
    $('.contrast-report span').textContent = 'Normal text · '+level(4.5,7)
    $('.contrast-report span:last-child').textContent = 'Large text · '+level(3,4.5)
  }
  function drawPalette() {
    const custom = mode.value==='saved'
    palette = custom ? saved : mode.value==='image' ? extracted : generate(color,mode.value)
    strip.replaceChildren(...palette.map(hex=>{
      // Inspecting a generated swatch must preserve the palette for export.
      const button = swatch(hex,value=>select(value,'swatch'))
      button.style.color = contrast(hex,'#FFFFFF')>contrast(hex,'#000000') ? 'white' : 'black'
      button.textContent = hex
      return button
    }))
    $('[data-clear]').hidden = !custom
    $('.palette-hint').textContent = custom ? 'Select a swatch and choose Unsave to remove it. Saved colors last until you reload this tab.' :
      'Select a swatch to use it. Save colors to build your own palette.'
    $('.export-status').textContent = ''
  }
  function render(keepPalette=false) {
    code.value = color
    code.removeAttribute('aria-invalid')
    for (const button of valueButtons) button.disabled = false
    message(status,'')
    input.value = foreground.value = color
    for (const [key,value] of Object.entries(formats(color))) {
      const button = $('[data-copy='+key+']')
      button.querySelector('strong').textContent = value
      button.setAttribute('aria-label','Copy '+key+' '+value)
      button.title = 'Copy '+key
    }
    save.textContent = saved.includes(color) ? 'Unsave' : 'Save color'
    mode.querySelector('[value=saved]').disabled = !saved.length
    checkContrast()
    if (!keepPalette) drawPalette()
  }
  function select(hex,source) {
    touched = true
    if (source!=='pixel') sample.clearMarker()
    color = hex.toUpperCase()
    render(source==='swatch' || (source==='pixel' && ['image','saved'].includes(mode.value)))
  }
  const sample = sampler(root,hex=>select(hex,'pixel'),colors=>{
    extracted = colors
    mode.querySelector('[value=image]').disabled = !colors.length
    if (colors.length) {
      mode.value = 'image'
      select(colors[0])
    } else if (mode.value==='image') {
      mode.value = 'complementary'
      drawPalette()
    }
  })
  input.oninput = ()=>select(input.value)
  code.oninput = ()=>{
    const invalid = !normalize(code.value)
    for (const button of valueButtons) button.disabled = invalid
    if (/^#?[a-f\d]{6}$/i.test(code.value)) select(normalize(code.value))
  }
  code.onchange = ()=>{
    const hex = normalize(code.value)
    if (hex) select(hex)
    else {
      code.setAttribute('aria-invalid','true')
      message(status,'Enter three or six hexadecimal digits, such as #205448.','error')
    }
  }
  code.onkeydown = e=>{ if (e.key==='Enter') code.blur() }
  for (const button of root.querySelectorAll('[data-copy]')) button.onclick = async ()=>{
    const key = button.dataset.copy
    const value = key==='HEX' ? color : formats(color)[key]
    try {
      await navigator.clipboard.writeText(value)
      message(status,key+' copied.','success')
    } catch {
      message(status,'Select and copy this value manually.')
      const field = document.createElement('input')
      field.readOnly = true
      field.value = value
      status.append(field)
      field.select()
    }
  }
  mode.onchange = ()=>{ touched = true; drawPalette() }
  save.onclick = ()=>{
    const index = saved.indexOf(color)
    if (index>=0) saved.splice(index,1)
    else if (saved.length<8) saved.push(color)
    else return message(status,'Your palette holds eight colors. Unsave a color to make room.','warning')
    touched = true
    mode.value = saved.length ? 'saved' : extracted.length ? 'image' : 'complementary'
    render()
  }
  $('[data-clear]').onclick = ()=>{
    saved.length = 0
    mode.value = extracted.length ? 'image' : 'complementary'
    render()
  }
  $('[data-export]').onclick = async ()=>{
    const type = $('#palette-format').value.toLowerCase()
    const output = $('.export-status')
    try {
      const blob = await exportPalette(palette,type)
      downloadFile({blob,name:'palette.'+type},output)
    } catch { message(output,'Could not create this palette. Try another file format.','error') }
  }
  foreground.oninput = ()=>select(foreground.value)
  background.oninput = checkContrast
  $('[data-swap]').onclick = ()=>{
    const previous = background.value
    background.value = foreground.value
    select(previous)
  }
  render()
  return {cancel:sample.cancel, palette:()=>touched ? [...new Set([color,...palette])] : []}
}
