import {bytes,message} from '../shared/controls.js'
import {draw,geometry,decode} from './codec.js'
import {options,backgroundStyle} from './background-style.js'
import {brushPanel,brushes} from './background-brush.js'
import {plan,createModel,clearModels} from './background-model.js'
import {compose,subjectMask} from './background-render.js'

const template=`
  <div class="row spread bg-heading">
    <h2 id="bg-title">Remove background</h2>
    <button data-bg="close" aria-label="Close background editor">×</button>
  </div>
  <div class="bg-body">
    <div class="bg-stage checker"><canvas aria-label="Background preview"></canvas></div>
    <div class="bg-tools">
      <div data-bg="setup">
        <label>Subject
          <select data-bg="subject">
            <option value="objects">Products, pets and objects</option>
            <option value="people">People and portraits</option>
          </select>
        </label>
        <p data-bg="info"></p>
        <button class="primary" data-bg="run" disabled>Preparing…</button>
        <p>Processing stays on this device. Your photos are never uploaded.</p>
        <button data-bg="forget" hidden>Remove saved models</button>
      </div>
      <div data-bg="edit" hidden>
        <div class="row">
          <button data-bg="compare" aria-pressed="false">Original</button>
          <button data-bg="switch">Change model</button>
        </div>
        ${brushPanel}
        <div data-bg="styles">
          ${options}
          <p>Checkerboard areas are transparent. Applying selects PNG.</p>
        </div>
        <button data-bg="remove" hidden>Revert background</button>
      </div>
      <p data-bg="status" role="status"></p>
    </div>
  </div>
  <div class="row bg-footer">
    <button data-bg="cancel">Cancel</button>
    <button data-bg="apply" class="primary" hidden>Apply background</button>
  </div>`

export function backgroundDialog({image,turns,current,apply,onClose}) {
  const dialog=document.createElement('dialog')
  dialog.className='bg-dialog'
  dialog.setAttribute('aria-labelledby','bg-title')
  dialog.innerHTML=template
  const field=name=>dialog.querySelector('[data-bg="'+name+'"]')
  const canvas=dialog.querySelector('canvas')
  const controller=new AbortController(),{signal}=controller
  let selection,revision=0,editing=current,original=false
  const status=(text,kind)=>{if(!signal.aborted) message(field('status'),text,kind)}
  const change=()=>{original=false;show()}
  const style=backgroundStyle(field,current?.style,turns,signal,change,status)
  const brush=brushes(field,canvas,image,turns,change,signal)
  if(current) editing=brush.bind(current)
  function close() {
    if(signal.aborted) return
    controller.abort()
    canvas.width=0
    dialog.close()
    dialog.remove()
    onClose()
  }
  function show() {
    const editingNow=!!editing
    field('edit').hidden=field('apply').hidden=!editingNow
    field('setup').hidden=editingNow
    field('compare').setAttribute('aria-pressed',original)
    let preview
    if(editing && !original) preview=compose(image,editing.mask,editing.mask,style())
    const source=preview || image
    draw(canvas,source,geometry(source,{edge:1400,turns}))
    if(preview) preview.width=0
  }
  async function configure() {
    const version=++revision
    field('run').disabled=true
    field('forget').hidden=true
    field('info').textContent=''
    try {
      const choice=await plan(field('subject').value)
      if(signal.aborted || version!==revision) return
      selection=choice
      const model=choice.kind==='people'?'MODNet':'U²-Netp'
      field('info').textContent=choice.total?
        model+' · '+bytes(choice.total)+' to download from Hugging Face or jsDelivr. Files are reused when this browser can save them.':
        model+' is ready on this device.'
      field('run').textContent=choice.total?'Download and remove':'Remove now'
      field('run').disabled=false
      field('forget').hidden=choice.missing.size===choice.entries.length
    } catch(e) {status(e.message,'error')}
  }
  field('subject').onchange=()=>{status('');configure()}
  field('forget').onclick=async()=>{
    field('run').disabled=field('forget').disabled=field('subject').disabled=true
    try {await clearModels();status('Saved background models removed.')}
    catch {status('Could not remove the saved models.','error')}
    finally {
      field('subject').disabled=field('forget').disabled=false
      if(!signal.aborted) configure()
    }
  }
  field('run').onclick=async()=>{
    const choice=selection
    field('run').disabled=field('subject').disabled=field('forget').disabled=true
    status('')
    const progress=text=>{field('run').textContent=text}
    progress('Preparing…')
    let worker
    try {
      worker=await createModel(choice,signal,progress)
      progress('Separating the subject…')
      const prediction=await worker.predict(image,turns)
      signal.throwIfAborted()
      editing=brush.bind({kind:choice.kind,base:subjectMask(image,prediction,turns)})
      original=false
      show()
      field('edit').parentElement.scrollTop=0
      status('')
    } catch(e) {
      if(!signal.aborted) {
        status(e.name==='TypeError'?'Download failed. Check your connection and retry.':e.message,'error')
        configure()
      }
    } finally {
      worker?.close()
      field('subject').disabled=field('forget').disabled=false
    }
  }
  field('switch').onclick=()=>{brush.reset();editing=null;status('');show();configure()}
  field('compare').onclick=()=>{original=!original;show()}
  field('apply').onclick=async()=>{
    const state={...editing,style:style()}
    let picture
    field('apply').disabled=true
    field('edit').inert=true
    try {
      if(state.style.file) {
        status('Preparing full-size background…')
        picture=await decode(state.style.file,signal)
        signal.throwIfAborted()
      }
      const full=picture?{...state.style,picture}:state.style
      apply(state,compose(image,state.mask,undefined,full))
      close()
    } catch(e) {
      field('edit').inert=false
      field('apply').disabled=false
      status(e.message,'error')
    } finally {picture?.close?.()}
  }
  field('remove').hidden=!current
  field('remove').onclick=()=>{apply(null,null);close()}
  field('cancel').onclick=field('close').onclick=close
  dialog.oncancel=event=>{event.preventDefault();close()}
  if(current) field('subject').value=current.kind
  document.body.append(dialog)
  dialog.showModal()
  show()
  if(!current) configure()
  return close
}
