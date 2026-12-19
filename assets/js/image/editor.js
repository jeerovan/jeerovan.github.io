import {pages} from '../shared/pages.mjs'
import {textTools} from './text-tools.js'
import {perspectiveDialog} from './perspective-dialog.js'
import {rectify} from './perspective.js'
import {Draft, byteLimit} from '../shared/rules.js'
import {picker, message, bytes, exactBytes, download} from '../shared/controls.js'
import {decode, detect, hasAlpha, initialSize, geometry, draw, fitImage, verifyImage, imageAccept} from './codec.js'

export function imageEditor(root, icon, sendPhotos) {
  root.innerHTML = `
    <div class="empty">
      ${icon}
      <h2>Choose a photo</h2>
      <p>${pages.image.description}</p>
      <button class="primary" data-pick>Choose image</button>
      <p>Or drop an image here. Files stay in this tab.</p>
    </div>
    <input type="file" hidden>
    <div class="loaded" hidden>
      <div class="row spread"><strong id="filename"></strong><button id="clear">Clear</button></div>
      <p id="metadata"></p>
      <p id="scaled" hidden></p>
      <div class="preview checker" id="image-view"><canvas tabindex="0" aria-label="Image preview. Drag or use arrow keys to position the crop."></canvas></div>
      <div class="row">
        <button id="original" aria-pressed="false">Original</button>
        <button id="result" aria-pressed="true">Result</button>
        <button id="rotate-left" aria-label="Rotate left 90 degrees">↶ 90°</button>
        <button id="rotate" aria-label="Rotate right 90 degrees">↷ 90°</button>
        <button id="image-perspective">Perspective correction</button>
        <button id="image-background">Remove background</button>
        <button id="pixels" aria-pressed="false">100%</button>
        <button id="image-add-text">Add text</button>
      </div>
      <details id="image-text" name="image-tools" hidden></details>
      <p id="frame"></p>
      <form autocomplete="off">
        <details name="image-tools" open>
          <summary>Dimensions</summary>
          <label>Resize by
            <select name="mode"><option value="exact">Width and height</option><option value="edge">Maximum long edge</option></select>
          </label>
          <div id="exact">
            <label>Aspect ratio<select name="aspect"><option value="">Custom</option>
              <option>1:1</option><option>4:5</option><option>9:16</option><option>3:4</option><option>3:2</option>
            </select></label>
            <div class="fields">
              <label>Width (px)<input name="width" inputmode="numeric" type="number" min="1"></label>
              <label>Height (px)<input name="height" inputmode="numeric" type="number" min="1"></label>
            </div>
            <label class="check"><input name="lock" type="checkbox" checked>Lock proportions</label>
            <label>Frame
              <select name="frame"><option value="crop">Center crop</option><option value="pad">Pad to fit</option></select>
            </label>
          </div>
          <label id="edge" hidden>Long edge (px)<input name="edge" inputmode="numeric" type="number" min="1"></label>
        </details>
        <details name="image-tools">
          <summary>Position and zoom</summary>
          <p>Drag the image or adjust its position. Zoom is available in crop mode.</p>
          <label>Crop zoom <output id="zoom-label"></output><input type="range" name="zoom" min="100" max="500" value="100"></label>
          <div class="fields">
            <label>Horizontal (%)<input type="number" name="offsetX" min="-100" max="100" value="0"></label>
            <label>Vertical (%)<input type="number" name="offsetY" min="-100" max="100" value="0"></label>
          </div>
          <button type="button" id="center">Center</button>
        </details>
        <details name="image-tools">
          <summary>Format and quality</summary>
          <div class="fields">
            <label>File type<select name="format">
              <option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option>
            </select></label>
            <label id="quality">Minimum quality (%)<input type="number" inputmode="numeric" name="quality" min="1" max="100" value="65"></label>
          </div>
          <div id="flatten" hidden>
            <label>JPEG background<input name="fill" type="color" value="#ffffff"></label>
            <label class="check"><input name="flatten" type="checkbox">Fill transparency with this color</label>
          </div>
        </details>
        <details name="image-tools">
          <summary>File size limit</summary>
          <div class="fields">
            <label>Rule<select name="rule"><option value="under">Under</option><option value="atMost">At most</option></select></label>
            <label>Limit (optional)<input type="text" inputmode="decimal" name="limit" placeholder="No limit"></label>
            <label>Unit<select name="unit"><option>B</option><option selected>KB</option><option>MB</option></select></label>
          </div>
          <p id="maximum"></p>
          <label class="check"><input type="checkbox" name="smaller">Allow up to 50% smaller dimensions to fit the limit</label>
        </details>
        <label class="check" id="enlarge" hidden><input name="enlarge" type="checkbox">Allow enlargement</label>
      </form>
      <p id="verified"></p>
      <div class="row actions">
        <button class="primary" id="fit">Fit and verify</button>
        <button class="primary" id="download" hidden>Download verified image</button>
        <button id="image-pdf" hidden>Use in PDF</button>
        <button id="reset">Reset</button>
        <button id="replace">Replace</button>
      </div>
    </div>
    <button id="cancel" hidden>Cancel</button>
    <p role="status"></p>`
  const $ = selector => root.querySelector(selector)
  const form = $('form')
  const f = form.elements
  const status = $('[role=status]')
  const draft = new Draft()
  let source, encoded, turns, original, settings
  let corrected,correction,previousFrame,closePerspective
  let background,cutout,cutoutAlpha,previousFormat,closeBackground
  const base=()=>corrected || source.image
  const working=()=>cutout || base()
  const canvas = $('canvas')
  const text = textTools($('#image-text'),canvas,$('#image-add-text'),update)
  let pixels = false

  function idle() {
    $('#cancel').hidden = true
    $('#image-perspective').disabled=false
    $('#image-background').disabled=false
    $('#fit').disabled = false
  }

  function invalidate() {
    draft.invalidate()
    encoded?.close?.()
    encoded = null
    $('#download').hidden = true
    $('#image-pdf').hidden = true
    $('#fit').hidden = false
    $('#verified').textContent = ''
    message(status,'')
    idle()
  }

  function preview(showOriginal) {
    original = showOriginal
    $('#original').setAttribute('aria-pressed',original)
    $('#result').setAttribute('aria-pressed',!original)
    const image = original ? source.image : encoded
    const view = $('#image-view')
    const {scrollLeft,scrollTop} = view
    view.classList.toggle('actual',pixels)
    canvas.classList.toggle('movable', !original && !pixels)
    let boxes
    if (image) {
      draw(canvas,image,{...imageSize(image),turns:0,scale:1},null,!pixels)
    } else if (settings) {
      draw(canvas,working(),settings.frame,settings.fill,!pixels)
      boxes = settings.paint?.(canvas) || []
    } else canvas.width = 0
    text.preview(boxes,!original && !pixels && !!settings)
    $('#image-add-text').disabled = !settings
    view.scrollTo(scrollLeft,scrollTop)
  }

  function imageSize(image) {
    return {width:image.width,height:image.height}
  }

  function update() {
    invalidate()
    settings = null
    const type = f.format.value
    const edge = f.mode.value === 'edge'
    $('#exact').hidden = edge
    $('#edge').hidden = !edge
    f.zoom.disabled = f.frame.value === 'pad'
    $('#zoom-label').value = (f.zoom.disabled ? 100 : f.zoom.value) + '%'
    $('#quality').hidden = type === 'image/png'
    $('#maximum').textContent = ''
    $('#frame').textContent = ''
    $('#scaled').hidden = true
    $('#flatten').hidden = $('#enlarge').hidden = true
    try {
      const size = Number(f.edge.value)
      if (edge && (!Number.isSafeInteger(size) || size < 1)) throw new Error('Enter a positive whole number for the long edge.')
      if (!f.offsetX.validity.valid || !f.offsetY.validity.valid) throw new Error('Use positions between −100 and 100.')
      const frame = geometry(working(), {
        zoom:Number(f.zoom.value)/100, x:Number(f.offsetX.value), y:Number(f.offsetY.value),
        width:Number(f.width.value), height:Number(f.height.value), turns,
        pad:f.frame.value === 'pad', edge:edge ? size : null
      })
      const {width,height,scale,w,h,pad} = frame
      const raw=base()
      const input=turns%2?{width:raw.height,height:raw.width}:raw
      const initial = initialSize(input)
      if ((input.width !== initial.width || input.height !== initial.height) && width === initial.width && height === initial.height) {
        $('#scaled').hidden = false
        $('#scaled').textContent = 'Automatically scaled to ' + width + ' × ' + height + ' px to fit the editor. Your original is unchanged.'
      }
      if(cutout && type==='image/jpeg' && cutoutAlpha===undefined) cutoutAlpha=hasAlpha(cutout)
      const needsFill = type === 'image/jpeg' && ((cutout?cutoutAlpha:source.alpha) || (pad && width*h !== height*w))
      $('#flatten').hidden = !needsFill
      $('#enlarge').hidden = scale <= 1
      const limit = f.limit.value === '' ? Infinity : byteLimit(f.limit.value, f.unit.value, f.rule.value)
      const maximum = Number.isFinite(limit)
        ? [f.rule.selectedOptions[0].text, f.limit.value, f.unit.value].join(' ')
        : 'No file limit'
      $('#maximum').textContent = Number.isFinite(limit) ? maximum + ' · ' + exactBytes(limit) + ' maximum' : maximum
      $('#frame').textContent = (correction?'Perspective corrected · ':'') + (background?'Background edited · ':'') + width + ' × ' + height + ' px · ' + f.format.selectedOptions[0].text + ' · ' + maximum
      settings = {type, frame, limit, fill:needsFill ? f.fill.value : null,paint:text.prepare(frame)}
      const floor = Number(f.quality.value)
      if (type !== 'image/png' && (!Number.isInteger(floor) || floor < 1 || floor > 100)) {
        throw new Error('Enter a minimum quality between 1 and 100.')
      }
      if (scale > 1 && !f.enlarge.checked) throw new Error('Allow enlargement or choose a smaller size.')
      if (needsFill && !f.flatten.checked) throw new Error('Approve the background in Format and quality or choose PNG.')
    } catch (error) {
      $('#fit').disabled = true
      message(status,error.message,'warning')
    }
    preview(false)
  }

  function clearBackground() {
    if(cutout) cutout.width=0
    if(background && f.format.value==='image/png') f.format.value=previousFormat
    background=cutout=null
    $('#image-background').textContent='Remove background'
  }
  $('#image-background').onclick=async()=>{
    const button=$('#image-background')
    button.disabled=true
    const cancel=()=>{closeBackground=null;button.disabled=false}
    closeBackground=cancel
    try {
      const {backgroundDialog}=await import('./background.js')
      if(closeBackground!==cancel) return
      closeBackground=backgroundDialog({
        image:base(),turns,current:background,onClose:cancel,
        apply(state,canvas) {
          if(!state) clearBackground()
          else {
            if(!background) previousFormat=f.format.value
            if(cutout) cutout.width=0
            background=state
            cutout=canvas
            cutoutAlpha=undefined
            f.format.value='image/png'
            f.flatten.checked=false
            button.textContent='Edit background'
          }
          update()
        }
      })
    } catch {
      cancel()
      message(status,'Could not open background removal. Check the connection or close other tabs.','error')
    }
  }

  function clearCorrection() {
    if(corrected) corrected.width=0
    corrected=correction=previousFrame=null
  }
  $('#image-perspective').onclick=()=>{
    const view=document.createElement('canvas')
    draw(view,source.image,geometry(source.image,{edge:1400,turns}))
    closePerspective=perspectiveDialog({
      canvas:view,turns,correction,
      note:'Correction uses the original photo before cropping. Applying it resets the crop and dimensions.'+
        (background?' This will also reset your background edit.':'')+' Text stays editable.',
      async apply(value,signal,progress) {
        if(value) {
          const raw=Object.assign(document.createElement('canvas'),initialSize(source.image))
          let result
          try {
            raw.getContext('2d').drawImage(source.image,0,0,raw.width,raw.height)
            result=await rectify(raw,value,signal,{progress,releaseSource:true})
            signal.throwIfAborted()
          } finally {raw.width=0}
          if(!corrected) previousFrame={turns,fields:[f.width,f.height,f.mode,f.edge,f.aspect,f.frame,f.zoom,f.offsetX,f.offsetY].map(el=>[el,el.value]),lock:f.lock.checked}
          else corrected.width=0
          corrected=result
          correction=value
          f.width.value=turns%2?result.height:result.width
          f.height.value=turns%2?result.width:result.height
          f.edge.value=Math.max(result.width,result.height)
          f.aspect.value=''
          f.mode.value='exact'
          f.lock.checked=true
          f.frame.value='crop'
          f.zoom.value=100
          f.offsetX.value=f.offsetY.value=0
        } else {
          for(const [field,v] of previousFrame.fields) field.value=v
          f.lock.checked=previousFrame.lock
          if((previousFrame.turns-turns)%2 && f.lock.checked && !f.aspect.value)
            [f.width.value,f.height.value]=[f.height.value,f.width.value]
          clearCorrection()
        }
        clearBackground()
        update()
      }
    })
  }

  function reset() {
    clearBackground()
    clearCorrection()
    text.reset()
    turns = 0
    pixels = false
    $('#pixels').setAttribute('aria-pressed','false')
    form.reset()
    f.format.value = ['image/heic','image/heif'].includes(source.type) ? 'image/jpeg' : source.type
    const {width, height} = initialSize(source.image)
    f.width.value = width
    f.height.value = height
    f.edge.value = Math.max(width, height)
    form.querySelector('details').open = true
    update()
  }

  form.onsubmit = event => event.preventDefault()
  form.oninput = event => {
    const {width,height} = working()
    if (event.target===f.aspect && f.aspect.value) {
      const [a,b] = f.aspect.value.split(':').map(Number)
      const k = Math.floor(Math.min((turns%2 ? height : width)/a,(turns%2 ? width : height)/b,Math.sqrt(16777216/(a*b))))
      f.width.value = Math.max(1,k*a)
      f.height.value = Math.max(1,k*b)
      f.lock.checked = true
    }
    if (event.target===f.lock && !f.lock.checked) f.aspect.value=''
    const [a,b] = f.aspect.value.split(':').map(Number)
    const ratio = f.aspect.value ? a/b : turns % 2 ? height/width : width/height
    if (f.lock.checked && ['width','lock'].includes(event.target.name)) {
      f.height.value = Math.max(1,Math.round(f.width.value / ratio))
    }
    if (f.lock.checked && event.target === f.height) f.width.value = Math.max(1,Math.round(f.height.value * ratio))
    update()
  }
  function rotate(direction) {
    turns = (turns + direction + 4) % 4
    if (f.lock.checked && !f.aspect.value) [f.width.value,f.height.value] = [f.height.value,f.width.value]
    update()
  }
  $('#rotate').onclick = () => rotate(1)
  $('#rotate-left').onclick = () => rotate(-1)
  $('#original').onclick = () => preview(true)
  $('#result').onclick = () => preview(false)
  $('#pixels').onclick = () => {
    pixels = !pixels
    $('#pixels').setAttribute('aria-pressed',pixels)
    preview(original)
  }
  function position(x,y) {
    const bound = n => Math.round(Math.min(100,Math.max(-100,n)))
    f.offsetX.value = bound(x)
    f.offsetY.value = bound(y)
    update()
  }
  $('#center').onclick = () => position(0,0)
  let drag
  canvas.onpointerdown = e => {
    if (original || pixels || !settings || e.button!==0 || drag) return
    const moveText = text.pointer(e)
    if (!moveText && $('#image-text').open) return
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,left:+f.offsetX.value,top:+f.offsetY.value,moveText}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = e => {
    if (drag?.id!==e.pointerId || !settings) return
    if (drag.moveText) return drag.moveText(e.clientX-drag.x,e.clientY-drag.y)
    const {width,height,travelX,travelY} = settings.frame
    position(travelX ? drag.left + (e.clientX-drag.x)*100*width/canvas.clientWidth/travelX : 0,
      travelY ? drag.top + (e.clientY-drag.y)*100*height/canvas.clientHeight/travelY : 0)
  }
  canvas.onpointercancel = e => {
    if (drag?.id===e.pointerId) {
      if (drag.moveText) drag.moveText(0,0)
      else position(drag.left,drag.top)
    }
  }
  canvas.onlostpointercapture = () => {drag=null}
  canvas.onkeydown = e => {
    const step = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if (!step || original || pixels) return
    e.preventDefault()
    if (text.nudge(...step)) return
    position(+f.offsetX.value+step[0],+f.offsetY.value+step[1])
  }
  $('#reset').onclick = reset
  $('#replace').onclick = () => $('[type=file]').click()
  $('#clear').onclick = () => {
    if (!confirm('Discard this image and its edits?')) return
    invalidate()
    text.reset()
    clearBackground()
    clearCorrection()
    source.image.close?.()
    source = null
    canvas.width = 0
    $('#filename').textContent = $('#metadata').textContent = ''
    $('.loaded').hidden = true
    $('.empty').hidden = false
    $('[data-pick]').focus()
  }

  async function load(file) {
    if (source && !confirm('Replace the current image and discard its edits?')) return false
    closeBackground?.()
    invalidate()
    const signal = draft.start()
    $('#cancel').hidden = false
    $('#image-perspective').disabled=true
    $('#image-background').disabled=true
    $('#fit').disabled = true
    message(status,'Reading image…')
    let image
    try {
      const type = await detect(file)
      signal.throwIfAborted()
      image = await decode(file,signal)
      signal.throwIfAborted()
      const alpha = type !== 'image/jpeg' && hasAlpha(image)
      source?.image.close?.()
      source = {id:crypto.randomUUID(),file,image,type,alpha}
      $('#filename').textContent = file.name
      $('#metadata').title = exactBytes(file.size)
      $('#metadata').textContent = [type.split('/')[1].toUpperCase(), image.width+' × '+image.height,
        bytes(file.size),alpha ? 'Transparent' : 'Opaque'].join(' · ')
      $('.loaded').hidden = false
      $('.empty').hidden = true
      reset()
      return true
    } catch (error) {
      if (image !== source?.image) image?.close?.()
      if (!signal.aborted) {
        if (source) update()
        idle()
        message(status,error.message,'error')
      }
      return false
    }
  }

  $('#fit').onclick = async () => {
    const signal = draft.start()
    $('#image-perspective').disabled=true
    $('#image-background').disabled=true
    const {type, frame, limit, fill} = settings
    let {width,height} = frame
    $('#cancel').hidden = false
    $('#fit').disabled = true
    try {
      let candidate
      if (!background && !correction && !settings.paint && !turns && frame.scale===1 && type === source.type && source.file.type === type && source.file.size <= limit &&
          width === source.image.width && height === source.image.height) {
        candidate = {blob:source.file}
      } else {
        candidate = await fitImage(working(),settings,Number(f.quality.value),f.smaller.checked,signal,(q,size) =>
          message(status,size.width+' × '+size.height+(type === 'image/png' ? ' · PNG…' : ' · Testing quality ' + q + '%…')))
        width = candidate.frame.width
        height = candidate.frame.height
      }
      signal.throwIfAborted()
      message(status,'Verifying output…')
      encoded = await verifyImage(draft,signal,source.file,candidate,type,candidate.frame || frame,limit)
      preview(false)
      $('#fit').hidden = true
      $('#download').hidden = false
      $('#image-pdf').hidden = false
      $('#verified').title = exactBytes(candidate.blob.size)
      $('#verified').textContent = '✓ Verified ' + width + ' × ' + height + ' · ' + bytes(candidate.blob.size) +
        (candidate.blob === source.file ? ' · Unchanged, original metadata retained' :
          type === 'image/png' ? ' · PNG' : ' · Quality setting ' + candidate.quality + '%')
      message(status,'Format, dimensions and file size passed.','success')
      $('#download').focus({preventScroll:true})
    } catch (error) {
      if (!signal.aborted) message(status,error.message,'error')
    } finally {
      if (!signal.aborted) idle()
    }
  }
  $('#download').onclick = () => download(draft,status)
  $('#image-pdf').onclick = () => {
    const {blob,name,type} = draft.result
    sendPhotos([new File([blob],name,{type})])
  }
  function cancel() {
    closeBackground?.()
    closePerspective?.()
    if ($('#cancel').hidden) return
    if (source) update()
    else invalidate()
    message(status,'Canceled. You can retry.')
  }
  $('#cancel').onclick = cancel
  picker(root,imageAccept,load)
  return {load,cancel}
}
