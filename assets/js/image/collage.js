import {arrange,hit,paint} from './composition.js'
import {decode,detect,encode,geometry,verifyImage} from './codec.js'
import {Draft} from '../shared/rules.js'
import {bytes,download,message} from '../shared/controls.js'

const defaults = {grayscale:0,sepia:0,brightness:100,contrast:100,saturation:100,blur:0}
const presets = {'1:1':[1200,1200],'3:4':[1200,1600],'9:16':[1080,1920]}

export function collageEditor(root) {
  const filters = Object.keys(defaults).map(name =>
    `<label>${name[0].toUpperCase()+name.slice(1)} ${name==='blur'?'(px)':'(%)'}
      <input type="number" data-layer="${name}" min="0" max="${name==='blur'?30:defaults[name]?200:100}">
    </label>`).join('')
  root.innerHTML = `
    <div class="row">
      <input type="file" id="image-upload" multiple accept="image/jpeg,image/png,image/webp" hidden>
      <button id="photos" class="primary">Add photos</button>
      <button id="undo-btn">Undo</button><button id="redo-btn">Redo</button>
    </div>
    <p id="collage-info"></p>
    <div class="preview composition">
      <canvas id="collage-canvas" tabindex="0" aria-label="Collage preview. Arrow keys move the selected layer."></canvas>
    </div>
    <p id="hint">Drop photos here or add text below.</p>
    <button id="stop-collage" hidden>Cancel</button>
    <p role="status"></p>
    <details open name="collage-tools">
      <summary>Layers</summary>
      <div class="row"><button id="grid">Arrange photos</button><button id="add-text-btn">Add text</button></div>
      <div id="selection">
        <label>Selected layer<select id="layers-panel"></select></label>
        <div class="row">
          <button id="up">Move up</button><button id="down">Move down</button><button id="remove-layer">Delete</button>
        </div>
        <div id="text-tools" class="fields">
          <label>Text<input id="text-input" data-layer="text" autocomplete="off"></label>
          <label>Font<select data-layer="font"><option>Georgia</option><option>Arial</option><option>Verdana</option><option>Courier New</option><option>Lucida Console</option></select></label>
          <label>Color<input type="color" data-layer="color"></label>
        </div>
        <div class="fields">
          <label>Center X<input type="number" data-layer="x"></label>
          <label>Center Y<input type="number" data-layer="y"></label>
          <label><span id="layer-size">Width (px)</span><input type="number" min="1" max="32768" data-layer="width"></label>
          <label>Angle (°)<input type="number" data-layer="angle"></label>
        </div>
        <details id="filters"><summary>Photo filters</summary>
          <div class="fields">${filters}</div>
          <button id="reset-filters">Reset filters</button>
        </details>
      </div>
    </details>
    <details name="collage-tools">
      <summary>Canvas</summary>
      <div class="fields">
        <label>Layout<select id="template-select">
          <option value="1:1">Square 1:1</option><option value="3:4">Portrait 3:4</option>
          <option value="9:16">Vertical 9:16</option><option value="custom">Custom</option>
        </select></label>
        <label>Background<input type="color" id="bg-color-input"></label>
      </div>
      <div id="custom-size-inputs" hidden>
        <div class="fields">
          <label>Width (px)<input type="number" min="1" id="custom-width"></label>
          <label>Height (px)<input type="number" min="1" id="custom-height"></label>
        </div>
        <button id="apply-custom-size">Apply size</button>
      </div>
    </details>
    <div class="fields">
      <label>File type<select id="collage-format"><option value="image/png">PNG</option>
        <option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option>
      </select></label>
    </div>
    <div class="row">
      <button class="primary" id="save-collage">Download collage</button>
      <button id="copy-btn">Copy PNG</button><button id="clear-collage">Clear</button>
    </div>
    <p id="export-status" role="status"></p>
    <a href="/collage-maker/legacy.html" target="_blank" rel="noopener">Open classic editor ↗</a>`
  const $ = selector => root.querySelector(selector)
  const canvas = $('canvas')
  const status = $('[role=status]')
  const output = $('#export-status')
  const draft = new Draft()
  const sources = new Map()
  const past = [], future = []
  let scene = {width:1200,height:1200,background:'#ffffff',layers:[],active:null,preset:'1:1'}
  const active = () => scene.layers.find(layer=>layer.id===scene.active)
  const preview = () => paint(canvas,scene,sources,true)
  const controls = root.querySelectorAll('[data-layer]')
  let drag

  function invalidate() {
    draft.invalidate()
    $('#stop-collage').hidden = true
    message(status,'')
    message(output,'')
  }
  function sync() {
    const selected = active()
    const index = scene.layers.indexOf(selected)
    $('#layers-panel').replaceChildren(...scene.layers.map((layer,i)=>
      new Option((i+1) + ' · ' + (layer.source ? layer.name : layer.text),layer.id,false,layer===selected)))
    $('#selection').hidden = !selected
    $('#grid').disabled = !scene.layers.some(layer=>layer.source)
    $('#up').disabled = index === scene.layers.length-1
    $('#down').disabled = index <= 0
    $('#undo-btn').disabled = !past.length
    $('#redo-btn').disabled = !future.length
    $('#save-collage').disabled = $('#copy-btn').disabled = !scene.layers.length
    $('#hint').textContent = selected ? 'Select a layer to move it by dragging or entering its position.' : 'Drop photos here or add text below.'
    $('#collage-info').textContent = scene.width + ' × ' + scene.height + ' px · ' + scene.layers.length + ' layers'
    $('#bg-color-input').value = scene.background
    $('#template-select').value = scene.preset
    $('#custom-size-inputs').hidden = scene.preset !== 'custom'
    $('#custom-width').value = scene.width
    $('#custom-height').value = scene.height
    if (selected) {
      $('#text-tools').hidden = !!selected.source
      $('#filters').hidden = !selected.source || !('filter' in canvas.getContext('2d'))
      $('#layer-size').textContent = selected.source ? 'Width (px)' : 'Font size (px)'
      for (const field of controls) {
        const key = field.dataset.layer
        if (key in selected) field.value = selected[key]
      }
    }
    preview()
  }

  function remember(before) {
    invalidate()
    past.push(before)
    if (past.length > 40) past.shift()
    future.length = 0
    const used = new Set([...past,scene].flatMap(s=>s.layers.map(l=>l.source)))
    for (const [id,image] of sources) {
      if (!used.has(id)) {
        image.close?.()
        sources.delete(id)
      }
    }
    sync()
  }
  function change(edit) {
    const before = structuredClone(scene)
    edit()
    remember(before)
  }
  function restore(from,to) {
    if (!from.length) return
    invalidate()
    to.push(scene)
    scene = from.pop()
    sync()
  }
  $('#undo-btn').onclick = () => restore(past,future)
  $('#redo-btn').onclick = () => restore(future,past)

  async function add(files) {
    if (!files.length) return
    invalidate()
    const signal = draft.start()
    const imported = []
    $('#stop-collage').hidden = false
    try {
      for (const file of files) {
        message(status,'Reading photo ' + (imported.length+1) + ' of ' + files.length + '…')
        await detect(file)
        signal.throwIfAborted()
        const image = await decode(file)
        imported.push({image,name:file.name,id:crypto.randomUUID()})
        signal.throwIfAborted()
      }
      change(()=>{
        const first = !scene.layers.some(layer=>layer.source)
        for (const {id,image,name} of imported) {
          sources.set(id,image)
          const scale = Math.min(scene.width/image.width,scene.height/image.height)
          scene.layers.push({id,source:id,name,x:Math.round(scene.width/2),y:Math.round(scene.height/2),
            width:Math.max(1,Math.round(image.width*scale*(first?1:.5))),angle:0,...defaults})
          scene.active = id
        }
        if (first) arrange(scene,sources)
      })
    } catch (e) {
      for (const item of imported) item.image.close?.()
      if (!signal.aborted) message(status,e.message,'error')
    } finally {
      if (!signal.aborted) $('#stop-collage').hidden = true
    }
  }
  $('#photos').onclick = () => $('#image-upload').click()
  $('#image-upload').onchange = e => {
    add([...e.target.files])
    e.target.value = ''
  }
  root.ondragover = e => e.preventDefault()
  root.ondrop = e => { e.preventDefault(); add([...e.dataTransfer.files]) }
  $('#grid').onclick = () => change(()=>arrange(scene,sources))
  $('#add-text-btn').onclick = () => {
    change(()=>{
      scene.active = crypto.randomUUID()
      scene.layers.push({id:scene.active,text:'Your text',font:'Georgia',color:'#29271f',
        x:Math.round(scene.width/2),y:Math.round(scene.height/2),angle:0,width:Math.max(1,Math.round(scene.width/10))})
    })
    $('#text-input').select()
  }
  $('#layers-panel').onchange = e => {scene.active = e.target.value; sync()}
  function move(delta) {
    change(()=>{
      const index = scene.layers.indexOf(active())
      const [item] = scene.layers.splice(index,1)
      scene.layers.splice(index+delta,0,item)
    })
  }
  $('#up').onclick = () => move(1)
  $('#down').onclick = () => move(-1)
  $('#remove-layer').onclick = () => change(()=>{
    scene.layers.splice(scene.layers.indexOf(active()),1)
    scene.active = scene.layers.at(-1)?.id
  })
  for (const field of controls) {
    field.onchange = () => {
      if (field.value === '' || !field.reportValidity()) return sync()
      change(()=>{active()[field.dataset.layer] = field.type==='number' ? field.valueAsNumber : field.value})
    }
  }
  $('#reset-filters').onclick = () => change(()=>Object.assign(active(),defaults))
  $('#bg-color-input').onchange = e => change(()=>{scene.background=e.target.value})

  function resize(width,height,preset) {
    try { geometry(scene,{width,height,turns:0}) }
    catch (e) { return message(status,e.message,'error') }
    change(()=>{
      for (const layer of scene.layers) {
        layer.x = Math.round(layer.x * width/scene.width)
        layer.y = Math.round(layer.y * height/scene.height)
        layer.width = Math.max(1,Math.round(layer.width * Math.min(width/scene.width,height/scene.height)))
      }
      Object.assign(scene,{width,height,preset})
    })
  }
  $('#template-select').onchange = e => {
    const preset = e.target.value
    if (preset==='custom') $('#custom-size-inputs').hidden = false
    else resize(...presets[preset],preset)
  }
  $('#apply-custom-size').onclick = () => resize($('#custom-width').valueAsNumber,$('#custom-height').valueAsNumber,'custom')

  function point(e) {
    const rect = canvas.getBoundingClientRect()
    return {x:(e.clientX-rect.left)*scene.width/rect.width,y:(e.clientY-rect.top)*scene.height/rect.height}
  }
  canvas.onpointerdown = e => {
    if (drag || e.button !== 0) return
    const p = point(e)
    const layer = hit(scene,sources,canvas,p.x,p.y)
    if (!layer) return
    scene.active = layer.id
    drag = {pointer:e.pointerId,before:structuredClone(scene),x:p.x-layer.x,y:p.y-layer.y}
    canvas.setPointerCapture(e.pointerId)
    sync()
  }
  canvas.onpointermove = e => {
    if (drag?.pointer !== e.pointerId) return
    const p = point(e)
    active().x = Math.round(p.x-drag.x)
    active().y = Math.round(p.y-drag.y)
    preview()
  }
  canvas.onpointerup = e => {
    if (drag?.pointer !== e.pointerId) return
    const {before} = drag
    drag = null
    const old = before.layers.find(l=>l.id===scene.active)
    if (old.x!==active().x || old.y!==active().y) remember(before)
  }
  canvas.onlostpointercapture = () => {
    if (drag) {scene = drag.before; drag = null; sync()}
  }
  canvas.onkeydown = e => {
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if (!delta || !active()) return
    e.preventDefault()
    change(()=>{active().x += delta[0]; active().y += delta[1]})
  }

  async function save(copy) {
    invalidate()
    const signal = draft.start()
    const type = copy ? 'image/png' : $('#collage-format').value
    const full = document.createElement('canvas')
    message(output,'Preparing collage…')
    $('#stop-collage').hidden = false
    try {
      paint(full,scene,sources)
      const blob = await encode(full,type,.92)
      signal.throwIfAborted()
      const verified = await verifyImage(draft,signal,{name:'collage'},{blob},type,scene,Infinity)
      verified.close?.()
      if (copy) {
        await navigator.clipboard.write([new ClipboardItem({[type]:blob})])
        signal.throwIfAborted()
        message(output,'Copied PNG.','success')
      } else {
        download(draft,output)
        output.textContent += ' ' + bytes(blob.size)
      }
    } catch (e) {
      if (!signal.aborted) message(output,copy ? 'Unable to copy. Download the collage instead.' : e.message,'error')
    } finally {
      full.width = 0
      if (!signal.aborted) $('#stop-collage').hidden = true
    }
  }
  $('#save-collage').onclick = () => save(false)
  $('#copy-btn').onclick = () => save(true)
  $('#collage-format').onchange = invalidate
  $('#clear-collage').onclick = () => {
    if (!confirm('Clear all layers and undo history?')) return
    invalidate()
    for (const image of sources.values()) image.close?.()
    sources.clear()
    past.length = future.length = 0
    scene.layers = []
    scene.active = null
    sync()
  }
  function cancel() {
    if ($('#stop-collage').hidden) return
    invalidate()
    message(status,'Canceled. You can retry.')
  }
  $('#stop-collage').onclick = cancel
  sync()
  return {cancel}
}
