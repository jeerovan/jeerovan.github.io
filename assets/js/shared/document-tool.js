import {icons,pages} from './pages.mjs'
import {message,bytes,downloadFile} from './controls.js'

export const trash='<svg width="18" height="20" viewBox="0 0 20 22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M1 5h18M7 5V2h6v3M4 5l1 15h10l1-15M8 8v9m4-9v9"/></svg>'

export const button=(key,label,primary=false)=>`<button data-local="${key}"${primary?' class="primary"':''}>${label}</button>`

export function documentTool(root,key,{prompt,accept='application/pdf,.pdf',extra='',body,multiple=false,
  pick=multiple?'Choose photos':'Choose PDF',change=multiple?'Add photos':'Change PDF',
  hint=multiple?'JPEG, PNG, WebP or HEIC':'Drop a PDF here',intro=''}) {
  root.className='doc-tool '+key
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/documents.css">
    <p>${pages[key].description}</p>
    <div data-local="work">
      <input data-local="input" type="file" accept="${accept}" ${multiple?'multiple':''} hidden>
      <div data-local="empty" class="doc-start">
        ${icons[key]}<h2>${prompt}</h2>
        ${intro}
        <div class="row"><button data-pick class="primary">${pick}</button>${extra}</div>
        <small>${hint} · Processed on this device</small>
      </div>
      <div data-local="body" hidden>
        <div class="row spread doc-title"><strong data-local="name"></strong>
          <div class="row">${button('change',change)}${button('clear','Clear')}</div>
        </div>
        ${body}
      </div>
    </div>
    <div class="doc-status row"><p role="status"></p><button data-local="cancel" hidden>Cancel</button>
      <button data-local="hide" aria-label="Dismiss message">×</button></div>`
  const get=id=>root.querySelector('[data-local="'+id+'"]')
  const status=root.querySelector('[role=status]')
  const say=(text,kind)=>message(status,text,kind)
  get('hide').onclick=()=>say('')
  const input=get('input')
  let job
  function show(file) {
    get('empty').hidden=!!file
    get('body').hidden=!file
    get('name').textContent=typeof file==='string'?file:file?file.name+' · '+bytes(file.size):''
  }
  function busy(active) {
    get('work').inert=active
    get('cancel').hidden=!active
  }
  function cancel() {
    if(job) {
      job.abort()
      job=null
      busy(false)
      say('Cancelled.')
    }
  }
  async function run(label,action) {
    if(job) return
    job=new AbortController()
    const {signal}=job
    busy(true)
    say(label)
    try {
      await action(signal,text=>{if(!signal.aborted) say(text)})
      if(!signal.aborted && status.textContent===label) say('')
    } catch(error) {
      if(!signal.aborted) say(error.message || 'Could not process this document. Try another file.','error')
    } finally {
      if(job?.signal===signal) {job=null;busy(false)}
    }
  }
  function choose(load) {
    const receive=files=>{if(!job && files.length) load(multiple?[...files]:files[0])}
    root.querySelector('[data-pick]').onclick=get('change').onclick=()=>input.click()
    input.onchange=()=>{ receive(input.files);input.value='' }
    root.ondragover=e=>e.preventDefault()
    root.ondrop=e=>{e.preventDefault();receive(e.dataTransfer.files)}
  }
  get('cancel').onclick=cancel
  return {get,choose,say,show,run,cancel,download:(blob,name)=>downloadFile({blob,name},status)}
}
