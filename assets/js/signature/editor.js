import {encode} from '../image/codec.js'
import {bytes,downloadFile,message} from '../shared/controls.js'
import {drawPad,drawName,bounds,renderResult,svg} from './ink.js'
import {paperPhoto} from './photo.js'
import {view,fonts} from './view.js'

export function signatureMaker(root,editImage) {
  root.classList.add('signature-maker')
  root.innerHTML=view()
  const $=s=>root.querySelector(s)
  const field=id=>$('#sign-'+id)
  const modes=root.querySelectorAll('[data-mode]')
  const ink=field('ink'),weight=field('weight'),name=field('name'),format=field('format')
  const vector=format.querySelector('[value=svg]')
  const canvas=field('pad'),output=$('.sign-preview canvas')
  const typed=document.createElement('canvas')
  typed.width=canvas.width
  typed.height=canvas.height
  typed.getContext('2d',{willReadFrequently:true})
  const pad=drawPad(canvas,update)
  const paper=paperPhoto(root,update)
  const status=$('[role=status]')
  const canCopy=!!(navigator.clipboard?.write && window.ClipboardItem)
  let mode='draw',font=0,source,box,job
  const ready=new Set()
  const pending=new Set()

  async function loadStyle(index) {
    if (ready.has(index) || pending.has(index)) return
    pending.add(index)
    try {
      const faces=await document.fonts.load('80px "'+fonts[index]+'"')
      if (!faces.length) throw new Error()
      ready.add(index)
    } catch {
      // Keep the other styles and drawing modes usable if one font fails.
    } finally {
      pending.delete(index)
      if (mode==='type' && index===font) update()
    }
  }

  function choose(modeName) {
    mode=modeName
    pad.cancel()
    paper.cancel()
    for (const b of modes) b.setAttribute('aria-pressed',b.dataset.mode===mode)
    for (const p of root.querySelectorAll('[data-panel]')) p.hidden=p.dataset.panel!==mode
    if (mode==='draw') format.append(vector)
    else vector.remove()
    if (mode==='type') {
      fonts.forEach((_,i)=>loadStyle(i))
      name.focus({preventScroll:true})
    }
    update()
  }

  function update() {
    message(status,'')
    const color=ink.value
    for (const b of root.querySelectorAll('[data-ink]')) b.setAttribute('aria-pressed',b.dataset.ink===color)
    for (const b of root.querySelectorAll('[data-font]')) b.setAttribute('aria-pressed',Number(b.dataset.font)===font)
    source=null
    if (mode==='draw') {
      pad.render(color,+weight.value)
      field('undo').disabled=field('clear').disabled=!pad.strokes.length
      field('redo').disabled=!pad.redo.length
      $('.sign-sheet span').hidden=!!pad.strokes.length
      if (pad.strokes.length) source=canvas
    } else if (mode==='type') {
      if (ready.has(font)) {
        drawName(typed,name.value.trim(),fonts[font],color)
        if (name.value.trim()) source=typed
      } else if (pending.has(font)) message(status,'Loading handwriting style…')
      else message(status,'Unable to load this style. Choose another handwriting style.','error')
    } else {
      source=paper.render(color)
      field('clean').hidden=field('remove').hidden=!source
    }
    box=source && bounds(source)
    field('output').hidden=!box
    field('save').disabled=field('edit').disabled=field('copy').disabled=!box
    field('save').textContent='Download '+(format.value==='jpg' ? 'JPEG' : format.value.toUpperCase())
    field('copy').hidden=!canCopy
    if (!box) {
      output.width=1
      if (source && mode==='photo') message(status,'No ink found. Reduce paper removal or adjust the crop.','warning')
      return
    }
    renderResult(output,source,box,Number(field('size').value),format.value==='jpg')
    field('info').textContent=output.width+' × '+output.height+' px'
  }

  for (const b of modes) b.onclick=()=>choose(b.dataset.mode)
  for (const b of root.querySelectorAll('[data-font]')) b.onclick=()=>{
    font=Number(b.dataset.font)
    loadStyle(font)
    update()
  }
  for (const b of root.querySelectorAll('[data-ink]')) b.onclick=()=>{
    ink.value=b.dataset.ink
    update()
  }
  for (const el of [ink,name,weight,format,field('size')]) el.oninput=update
  for (const [id,action] of [['undo',pad.undo],['redo',pad.restore],['clear',pad.clear]]) {
    field(id).onclick=()=>{ action(); update() }
  }

  async function run(action) {
    if (job) return
    const task=new AbortController()
    job=task
    field('controls').inert=true
    message(status,'')
    try { await action(task.signal) }
    catch (error) {
      if (!task.signal.aborted) message(status,error.message || 'Unable to finish. Please try again.','error')
    } finally {
      if (job===task) {
        job=null
        field('controls').inert=false
      }
    }
  }
  field('choose').onclick=()=>field('file').click()
  field('file').onchange=e=>{
    const file=e.target.files[0]
    e.target.value=''
    if (file) run(async signal=>{
      message(status,'Reading photo…')
      await paper.load(file,signal)
    })
  }
  field('remove').onclick=()=>paper.clear()
  field('save').onclick=()=>run(async signal=>{
    const ext=format.value
    const blob=ext==='svg' ? svg(output,canvas,box,pad.strokes,ink.value,+weight.value)
      : await encode(output,ext==='jpg' ? 'image/jpeg' : 'image/png',.96)
    signal.throwIfAborted()
    field('info').textContent=output.width+' × '+output.height+' px · '+bytes(blob.size)
    downloadFile({blob,name:'signature.'+ext},status)
  })
  field('copy').onclick=()=>run(async signal=>{
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':encode(output,'image/png')})])
      if (!signal.aborted) message(status,'Signature copied as PNG.','success')
    } catch { throw new Error('Could not copy the signature. Download it instead.') }
  })
  field('edit').onclick=()=>run(async signal=>{
    const blob=await encode(output,'image/png')
    signal.throwIfAborted()
    await editImage(new File([blob],'signature.png',{type:blob.type}),signal)
  })
  choose('draw')
  return {currentImage:()=>box ? output : null,cancel(){
    job?.abort()
    job=null
    field('controls').inert=false
    paper.cancel()
    pad.cancel()
    message(status,'')
  }}
}
