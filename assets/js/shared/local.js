import {modelCache} from './model-cache.js'
import {message,bytes} from './controls.js'
import {icons,pages} from './pages.mjs'

export const button=(key,label,primary=false)=>`<button data-local="${key}"${primary?' class="primary"':''}>${label}</button>`
export const slider=(id,label,value,min=0,max=100)=>`<label class="local-slide">${label}
  <output>${value}%</output><input type="range" data-local="${id}" min="${min}" max="${max}" value="${value}"></label>`

// Related tools may share a model cache. No downloads on page or media load.
export function localTool(root,{key,model,files,hosts,prompt,formats,extra='',body,stop,workspace,cacheKey=key}) {
  const cache=modelCache('jeerovan-'+cacheKey+'-1')
  root.className='local-tool '+key
  const content=workspace??`<input type="file" hidden>
      <div class="local-empty" data-local="empty">
        ${icons[key]}<h2>${prompt}</h2>
        <div class="row"><button data-pick class="primary">Choose ${key==='noise'?'audio or video':'image'}</button>${extra}</div>
        <p>${formats}</p>
      </div>
      <div data-local="body" hidden>
        <div class="row spread local-head"><div><strong data-local="name"></strong><small data-local="meta"></small></div>
          <div class="row">${button('change','Change file')}${button('clear','Clear')}</div>
        </div>
        ${body}
      </div>`
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/local.css">
    <p>${pages[key].description}</p>
    <div data-local="work">${content}</div>
    <div class="local-job">
      <div class="row"><p role="status"></p><button data-local="cancel" hidden>Cancel</button></div>
      <progress max="1" hidden></progress>
    </div>
    <div class="row spread local-model">
      <small data-local="models"></small><button data-local="remove" hidden>Remove model</button>
    </div>
    <small><a href="/assets/vendor/enhancement/NOTICE.txt" target="_blank" rel="noopener">Model credits</a></small>
    <dialog aria-label="Download ${model}"><form method="dialog">
      <h2>Download ${model}?</h2><p data-local="cost"></p>
      <p>Processing stays on this device. Only model and runtime files are cached.</p>
      <div class="row spread"><button value="cancel">Cancel</button><button class="primary" value="ok">Download</button></div>
    </form></dialog>`
  const get=id=>root.querySelector('[data-local="'+id+'"]')
  const dialog=root.querySelector('dialog'),status=root.querySelector('[role=status]'),progress=root.querySelector('progress')
  let job
  const report=(text,n)=>{
    progress.hidden=typeof n!=='number'
    if(!progress.hidden) progress.value=n
    message(status,text,progress.hidden?n:'')
  }
  async function refresh() {
    try {
      const {missing,total}=await cache.plan(files)
      get('models').textContent=model+' · '+(total?bytes(total)+' to download':'available on this device')
      get('remove').hidden=missing.size===files.length
    } catch(error) {get('models').textContent=error.message}
  }
  async function load(signal) {
    const plan=await cache.plan(files)
    signal.throwIfAborted()
    if(plan.total) {
      get('cost').textContent=bytes(plan.total)+' from '+hosts+'.'
      dialog.returnValue=''
      const accepted=await new Promise(resolve=>{
        dialog.onclose=()=>resolve(dialog.returnValue==='ok')
        dialog.showModal()
      })
      if(!accepted) throw new DOMException('Canceled','AbortError')
    }
    signal.throwIfAborted()
    return cache.load(plan,signal,report)
  }
  function cancel() {
    job?.abort()
    if(dialog.open) dialog.close('cancel')
    stop?.()
  }
  async function run(action) {
    if(job) return
    job=new AbortController()
    const {signal}=job
    get('cancel').hidden=false
    get('work').inert=get('remove').disabled=true
    report('Preparing…')
    try {
      const result=await action(signal)
      if(typeof result==='string') report(result,'success')
    } catch(error) {
      if(signal.aborted || error.name==='AbortError') report('Canceled.')
      else {
        report(error.message || 'Processing failed. Try a smaller file.','error')
        status.scrollIntoView({block:'nearest'})
      }
    } finally {
      job=null
      get('work').inert=get('remove').disabled=false
      get('cancel').hidden=progress.hidden=true
      refresh()
    }
  }
  if(!workspace) get('change').onclick=()=>root.querySelector('input[type=file]').click()
  get('remove').onclick=()=>run(async()=>{await cache.clear();return 'Model removed.'})
  get('cancel').onclick=cancel
  window.addEventListener('pagehide',cancel)
  for(const el of root.querySelectorAll('.local-slide input')) el.addEventListener('input',()=>{
    el.previousElementSibling.textContent=el.value+'%'
  })
  refresh()
  return {get,run,report,load,cancel,status,refresh,busy:()=>!!job}
}

// Serial requests to a dedicated worker. Closing a job releases the WASM heap.
export async function withWorker(url,signal,action) {
  signal.throwIfAborted()
  const worker=new Worker(url,{type:'module'})
  function send(data,transfer=[]) {
    signal.throwIfAborted()
    return new Promise((resolve,reject)=>{
      const abort=()=>finish(signal.reason)
      const timeout=setTimeout(()=>finish(Error('Processing timed out. Try a smaller selection.')),180000)
      function finish(error,value) {
        clearTimeout(timeout)
        signal.removeEventListener('abort',abort)
        worker.onmessage=worker.onerror=worker.onmessageerror=null
        if(error) reject(error)
        else resolve(value)
      }
      signal.addEventListener('abort',abort,{once:true})
      worker.onerror=worker.onmessageerror=()=>finish(Error('Could not run the model on this device.'))
      worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data)
      try {worker.postMessage(data,transfer)} catch(e) {finish(e)}
    })
  }
  try {return await action(send)} finally {worker.terminate()}
}
