import {pages} from '../shared/pages.mjs'
import {arrange,hit,paint} from './composition.js'
import {textDefaults,styleControls} from './text-style.js'
import {decode,detect,fit,geometry,verifyImage,imageAccept} from './codec.js'
import {Draft,byteLimit} from '../shared/rules.js'
import {bytes,download,message} from '../shared/controls.js'

const defaults = {grayscale:0,sepia:0,brightness:100,contrast:100,saturation:100,blur:0}
const presets = {'1:1':[1200,1200],'3:4':[1200,1600],'9:16':[1080,1920]}

export function collageEditor(root,sendPhotos) {
  const filters = Object.keys(defaults).map(name =>
    `<label>${name[0].toUpperCase()+name.slice(1)} ${name==='blur'?'(px)':'(%)'}
      <input type="number" data-layer="${name}" min="0" max="${name==='blur'?30:defaults[name]?200:100}">
    </label>`).join('')
  root.innerHTML = `
    <p id="collage-intro">${pages.collage.description}</p>
    <div class="row">
      <input type="file" id="image-upload" multiple accept="${imageAccept}" hidden>
      <button id="photos" class="primary">Add photos</button>
      <button id="undo-btn">Undo</button><button id="redo-btn">Redo</button>
    </div>
    <p id="collage-info"></p>
    <div class="preview checker composition">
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
          <button id="up">Move up</button><button id="down">Move down</button>
          <button id="copy-text-layer">Duplicate</button><button id="remove-layer">Delete</button>
        </div>
        <div id="text-tools" hidden></div>
        <div class="fields" id="photo-geometry">
          <label>Center X<input type="number" data-layer="x"></label>
          <label>Center Y<input type="number" data-layer="y"></label>
          <label>Width (px)<input type="number" min="1" max="32768" data-layer="width"></label>
          <label>Angle (°)<input type="number" data-layer="angle"></label>
        </div>
        <details id="crop-layer"><summary>Crop and zoom</summary>
          <div class="fields">
            <label>Zoom (%)<input type="number" data-layer="zoom" min="100" max="800"></label>
            <label>Horizontal (%)<input type="number" data-layer="cropX" min="0" max="100"></label>
            <label>Vertical (%)<input type="number" data-layer="cropY" min="0" max="100"></label>
          </div>
          <div class="row">
            <button id="zoom-out">Zoom out</button><button id="zoom-in">Zoom in</button>
            <button id="crop-square">Square crop</button><button id="crop-reset">Restore full photo</button>
          </div>
          <div class="fields"><label>Swap positions with<select id="other-photo"></select></label></div>
          <button id="swap">Swap</button>
        </details>
        <details id="filters"><summary>Photo filters</summary>
          <div class="fields">${filters}</div>
          <button id="reset-filters">Reset filters</button>
        </details>
      </div>
    </details>
    <details name="collage-tools">
      <summary>Canvas and spacing</summary>
      <div class="fields">
        <label>Layout<select id="template-select">
          <option value="1:1">Square 1:1</option><option value="3:4">Portrait 3:4</option>
          <option value="9:16">Vertical 9:16</option><option value="custom">Custom</option>
        </select></label>
        <label>Background<input type="color" id="bg-color-input"></label>
        <label>Border color<input type="color" data-style="stroke"></label>
        <label>Border (px)<input type="number" data-style="border" min="0" max="500"></label>
        <label>Corner radius (px)<input type="number" data-style="radius" min="0" max="8192"></label>
      </div>
      <label class="check"><input type="checkbox" id="transparent">Transparent background</label>
      <div id="custom-size-inputs" hidden>
        <div class="fields">
          <label>Width (px)<input type="number" min="1" id="custom-width"></label>
          <label>Height (px)<input type="number" min="1" id="custom-height"></label>
        </div>
        <button id="apply-custom-size">Apply size</button>
      </div>
      <p>Changing the grid rearranges photos. Drag any layer for free placement.</p>
      <div class="fields">
        <label>Columns (0 auto)<input type="number" data-grid="columns" min="0" max="50"></label>
        <label>Gap (px)<input type="number" data-grid="gap" min="0" max="2000"></label>
        <label>Margin (px)<input type="number" data-grid="margin" min="0" max="2000"></label>
      </div>
    </details>
    <details><summary>File size limit</summary>
      <div class="fields">
        <label>Rule<select id="collage-rule"><option value="under">Under</option><option value="atMost">At most</option></select></label>
        <label>Limit<input inputmode="decimal" id="collage-limit" placeholder="No limit"></label>
        <label>Unit<select id="collage-unit"><option>KB</option><option>MB</option><option>B</option></select></label>
        <label id="collage-floor">Minimum quality (%)<input id="collage-quality" type="number" min="1" max="100" value="65"></label>
      </div>
    </details>
    <div class="fields">
      <label>File type<select id="collage-format"><option value="image/png">PNG</option>
        <option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option>
      </select></label>
    </div>
    <div class="row">
      <button class="primary" id="save-collage">Download collage</button>
      <button id="check-collage">Preview output</button><button id="collage-pdf">Use in PDF</button>
      <button id="copy-btn">Copy PNG</button><button id="clear-collage">Clear</button>
    </div>
    <p id="export-status" role="status"></p>
    <div class="preview checker" id="composed" hidden><canvas aria-label="Encoded collage"></canvas></div>`
  const $ = selector => root.querySelector(selector)
  const canvas = $('canvas')
  const status = $('[role=status]')
  const output = $('#export-status')
  const draft = new Draft()
  const sources = new Map()
  const past = [], future = []
  const blank = () => ({width:1200,height:1200,background:'#ffffff',layers:[],active:null,
    preset:'1:1',margin:0,gap:0,columns:0,transparent:false,border:0,stroke:'#29271f',radius:0})
  let scene = blank()
  const active = () => scene.layers.find(layer=>layer.id===scene.active)
  let bounds = []
  const preview = () => {
    bounds = paint(canvas,scene,sources,true)
    const layer = active()
    if (layer && !layer.source) style.showRadius(bounds.find(box=>box.layer===layer)?.arc)
  }
  const controls = root.querySelectorAll('[data-layer]')
  let drag
  // Store a single undo step per typing session or slider gesture.
  let editing
  const style = styleControls($('#text-tools'),{
    active,size:()=>active().width,
    edit(key,value) {
      const layer = active()
      const property = key==='size' ? 'width' : key
      const continuing = editing && editing.layer===layer && editing.key===key && past.at(-1)===editing.before
      const before = continuing ? editing.before : structuredClone(scene)
      layer[property] = value
      if (continuing) {
        invalidate()
        sync()
      } else {
        remember(before)
        editing = {layer,key,before}
      }
    }
  })
  $('#text-tools textarea').id = 'text-input'
  $('#text-tools').onchange = ()=>{ editing = null }
  $('#text-tools [data-center]').onclick = ()=>change(()=>{
    Object.assign(active(),{x:Math.round(scene.width/2),y:Math.round(scene.height/2)})
  })
  $('#text-tools [data-front]').onclick = ()=>move(scene.layers.length-1-scene.layers.indexOf(active()))
  $('#copy-text-layer').onclick = ()=>change(()=>{
    const copy = {...active(),id:crypto.randomUUID()}
    copy.y += Math.round(scene.height*(copy.y>scene.height*.8 ? -.12 : .12))
    scene.layers.push(copy)
    scene.active = copy.id
  })

  function invalidate() {
    draft.invalidate()
    $('#stop-collage').hidden = true
    message(status,'')
    message(output,'')
    $('#composed').hidden = true
    $('#composed canvas').width = 0
  }
  function sync() {
    const selected = active()
    const index = scene.layers.indexOf(selected)
    $('#layers-panel').replaceChildren(...scene.layers.map((layer,i)=>
      new Option((i+1) + ' · ' + (layer.source ? layer.name : layer.text),layer.id,false,layer===selected)))
    $('#collage-intro').hidden = scene.layers.length > 0
    $('#selection').hidden = !selected
    $('#grid').disabled = !scene.layers.some(layer=>layer.source)
    $('#up').disabled = index === scene.layers.length-1
    $('#down').disabled = index <= 0
    $('#undo-btn').disabled = !past.length
    $('#redo-btn').disabled = !future.length
    $('#save-collage').disabled = $('#copy-btn').disabled = $('#collage-pdf').disabled =
      $('#check-collage').disabled = !scene.layers.length
    $('#transparent').checked = scene.transparent
    for (const input of root.querySelectorAll('[data-style],[data-grid]')) input.value = scene[input.dataset.style || input.dataset.grid]
    $('#hint').textContent = selected ? 'Drag a layer to move it.' : 'Drop photos here or add text below.'
    $('#collage-info').textContent = scene.width + ' × ' + scene.height + ' px · ' + scene.layers.length + ' layers'
    $('#bg-color-input').value = scene.background
    $('#template-select').value = scene.preset
    $('#custom-size-inputs').hidden = scene.preset !== 'custom'
    $('#custom-width').value = scene.width
    $('#custom-height').value = scene.height
    if (selected) {
      $('#crop-layer').hidden = !selected.source
      const others = scene.layers.filter(l=>l.source && l!==selected)
      $('#other-photo').replaceChildren(...others.map(l=>new Option(l.name,l.id)))
      $('#swap').disabled = !others.length
      $('#text-tools').hidden = !!selected.source
      if (!selected.source) style.sync()
      $('#filters').hidden = !selected.source || !('filter' in canvas.getContext('2d'))
      $('#photo-geometry').hidden = !selected.source
      $('#copy-text-layer').hidden = !!selected.source
      $('#text-tools [data-front]').disabled = index===scene.layers.length-1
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
    editing = null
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
        const image = await decode(file,signal)
        imported.push({image,name:file.name,id:crypto.randomUUID()})
        signal.throwIfAborted()
      }
      change(()=>{
        const first = !scene.layers.some(layer=>layer.source)
        for (const {id,image,name} of imported) {
          sources.set(id,image)
          const scale = Math.min(scene.width/image.width,scene.height/image.height)
          scene.layers.push({id,source:id,name,x:Math.round(scene.width/2),y:Math.round(scene.height/2),
            width:Math.max(1,Math.round(image.width*scale*(first?1:.5))),angle:0,zoom:100,cropX:50,cropY:50,...defaults})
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
      scene.layers.push({...textDefaults,id:scene.active,font:'Georgia, serif',weight:400,shadow:false,color:'#29271f',
        x:Math.round(scene.width/2),y:Math.round(scene.height/2),angle:0,width:Math.max(1,Math.round(scene.width/10))})
    })
    style.tab('Font')
    style.focus()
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
  $('#crop-reset').onclick = () => change(()=>Object.assign(active(),{zoom:100,cropX:50,cropY:50,ratio:0}))
  $('#crop-square').onclick = () => change(()=>{active().ratio=1})
  $('#zoom-in').onclick = () => change(()=>{active().zoom=Math.min(800,active().zoom+10)})
  $('#zoom-out').onclick = () => change(()=>{active().zoom=Math.max(100,active().zoom-10)})
  $('#swap').onclick = () => change(()=>{
    const other = scene.layers.find(l=>l.id===$('#other-photo').value)
    const layer = active()
    for (const key of ['x','y','width','ratio']) [other[key],layer[key]] = [layer[key],other[key]]
  })
  $('#transparent').onchange = e => change(()=>{scene.transparent=e.target.checked})
  for (const input of root.querySelectorAll('[data-style],[data-grid]')) {
    input.onchange = () => {
      if (!input.value || !input.reportValidity()) return sync()
      change(()=>{
        scene[input.dataset.style || input.dataset.grid] = input.type==='color' ? input.value : input.valueAsNumber
        if (input.dataset.grid) arrange(scene,sources)
      })
    }
  }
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
    const layer = hit(bounds,p.x,p.y)
    if (!layer) return
    canvas.style.cursor = 'move'
    scene.active = layer.id
    drag = {pointer:e.pointerId,before:structuredClone(scene),x:p.x-layer.x,y:p.y-layer.y}
    canvas.setPointerCapture(e.pointerId)
    sync()
  }
  canvas.onpointermove = e => {
    if (!drag && e.pointerType!=='touch') {
      const {x,y} = point(e)
      canvas.style.cursor = hit(bounds,x,y) ? 'move' : ''
      return
    }
    if (drag?.pointer !== e.pointerId) return
    const p = point(e)
    active().x = Math.round(p.x-drag.x)
    active().y = Math.round(p.y-drag.y)
    preview()
  }
  canvas.onpointerleave = ()=>{ if (!drag) canvas.style.cursor = '' }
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

  async function save(action) {
    const copy = action==='copy'
    invalidate()
    const signal = draft.start()
    const type = copy ? 'image/png' : $('#collage-format').value
    const full = document.createElement('canvas')
    message(output,'Preparing collage…')
    $('#stop-collage').hidden = false
    try {
      if (type==='image/jpeg' && scene.transparent &&
          !confirm('JPEG cannot keep transparency. Fill with ' + scene.background + '?')) return message(output,'Canceled.')
      const limit = $('#collage-limit').value ? byteLimit($('#collage-limit').value,$('#collage-unit').value,$('#collage-rule').value) : Infinity
      const floor = type==='image/png' ? 100 : $('#collage-quality').valueAsNumber
      if (!Number.isInteger(floor) || floor<1 || floor>100) throw new Error('Choose a quality between 1 and 100.')
      paint(full,type==='image/jpeg' ? {...scene,transparent:false} : scene,sources)
      const {blob} = await fit(full,type,floor,limit,signal,q=>message(output,'Encoding ' + (type==='image/png'?'PNG':q+'%')+'…'))
      signal.throwIfAborted()
      const verified = await verifyImage(draft,signal,{name:'collage'},{blob},type,scene,limit)
      const result = $('#composed canvas')
      const scale = Math.min(1,1200/Math.max(scene.width,scene.height))
      result.width = Math.max(1,Math.round(scene.width*scale))
      result.height = Math.max(1,Math.round(scene.height*scale))
      result.getContext('2d').drawImage(verified,0,0,result.width,result.height)
      verified.close?.()
      $('#composed').hidden = false
      message(output,'✓ Verified ' + bytes(blob.size),'success')
      if (action==='preview') return
      if (action==='pdf') return sendPhotos([new File([blob],draft.result.name,{type})])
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
  $('#save-collage').onclick = () => save('download')
  $('#copy-btn').onclick = () => save('copy')
  $('#check-collage').onclick = () => save('preview')
  $('#collage-pdf').onclick = () => save('pdf')
  $('#collage-floor').hidden = true
  root.oninput = () => {
    invalidate()
    $('#collage-floor').hidden = $('#collage-format').value==='image/png'
  }
  $('#clear-collage').onclick = () => {
    if (!confirm('Clear all layers and undo history?')) return
    invalidate()
    for (const image of sources.values()) image.close?.()
    sources.clear()
    editing = null
    style.reset()
    past.length = future.length = 0
    scene = blank()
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
