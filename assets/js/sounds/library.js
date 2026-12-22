import {catalog,operation,external} from '../data/browse.mjs'
import {status} from '../data/view.js'
import {bytes,downloadFile} from '../shared/controls.js'

const lookup=catalog()
const maxBytes=16*1024*1024
async function readClip(url,signal,report) {
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
  const total=Number(response.headers.get('content-length'))
  const type=response.headers.get('content-type')||'audio/mpeg'
  if(!response.ok||total>maxBytes||type.startsWith('text/')) {
    response.body?.cancel().catch(()=>{})
    throw Error()
  }
  if(!response.body) return response.blob()
  const reader=response.body.getReader(),parts=[]
  let received=0
  for(;;) {
    const {value,done}=await reader.read()
    if(done) break
    received+=value.byteLength
    if(received>maxBytes) {
      reader.cancel().catch(()=>{})
      throw Error()
    }
    parts.push(value)
    report(received,total)
  }
  return new Blob(parts,{type})
}

function valid(clip) {
  return clip.license==='cc0'&&clip.source==='freesound'&&
    /^https:\/\/cdn\.freesound\.org\/previews\/[a-zA-Z0-9_./-]+\.mp3$/.test(clip.url)&&
    /^https:\/\/(?:www\.)?freesound\.org\//.test(clip.foreign_landing_url)
}
export function library(get,add,pause) {
  const job=operation()
  const list=get('.sound-results'),state=get('.sound-state'),preview=get('audio')
  let selected,active
  function stop() {
    preview.pause()
    preview.removeAttribute('src')
    preview.load()
    preview.hidden=true
    selected=null
  }
  async function fetchClip(clip,save,box) {
    active?.abort()
    const controller=active=new AbortController()
    const {signal}=controller
    const bar=box.querySelector('progress'),note=box.querySelector('[role=status]')
    const cancel=box.querySelector('.cancel-clip')
    const buttons=box.querySelectorAll('.row button:not(:first-child)')
    const busy=box.querySelector('.clip-progress')
    let timer,preparing=false
    function heartbeat() {
      clearTimeout(timer)
      timer=setTimeout(()=>controller.abort('timeout'),40000)
    }
    function report(received,total) {
      heartbeat()
      if(total>0&&received<=total) {
        bar.max=total
        bar.value=received
        status(note,'Downloading '+Math.floor(100*received/total)+'% · '+bytes(received)+' of '+bytes(total))
      } else {
        bar.removeAttribute('value')
        status(note,'Downloading… '+bytes(received)+' received')
      }
    }
    buttons.forEach(b=>b.disabled=true)
    cancel.onclick=()=>controller.abort()
    bar.removeAttribute('value')
    busy.hidden=false
    status(note,'Downloading…')
    busy.scrollIntoView({block:'nearest'})
    heartbeat()
    try {
      const blob=await readClip(clip.url,signal,report)
      signal.throwIfAborted()
      if(!blob.size||blob.size>maxBytes) throw Error()
      const name=clip.title.replace(/[^a-zA-Z0-9 _.-]/g,'').slice(0,65).replace(/\.mp3$/i,'')||'Sound effect'
      if(save) downloadFile({blob,name:name+'.mp3'},note)
      else {
        stop()
        preparing=true
        bar.removeAttribute('value')
        status(note,'Preparing audio for the mix…')
        await add(new File([blob],name+'.mp3',{type:'audio/mpeg'}),signal)
        status(note,'Added to mix.','success')
      }
    } catch(error) {
      if(signal.reason==='timeout') status(note,'Transfer stalled. Try again.','error')
      else if(signal.aborted) status(note,'Cancelled.')
      else status(note,preparing?error.message:'Preview unavailable or too large. Try the source link.','error')
    } finally {
      clearTimeout(timer)
      if(active===controller) active=null
      busy.hidden=true
      cancel.onclick=null
      buttons.forEach(b=>b.disabled=false)
    }
  }
  function row(clip) {
    const box=document.createElement('div')
    box.innerHTML=`<strong></strong><small></small>
      <div class="row"><button>Preview</button><button>Add to mix</button><button>Download MP3</button></div>
      <p role="status"></p>
      <div class="clip-progress" hidden>
        <progress aria-label="Sound transfer"></progress><button class="cancel-clip">Cancel</button>
      </div>`
    box.querySelector('strong').textContent=clip.title
    box.querySelector('small').append(external(clip.foreign_landing_url,clip.creator||'Freesound'),' · CC0',
      clip.duration?' · '+Math.round(clip.duration/1000)+' s':'')
    const [play,mix,download]=box.querySelectorAll('button')
    play.onclick=()=>{
      pause()
      selected=clip
      preview.src=clip.url
      preview.hidden=false
      box.append(preview)
      preview.play().catch(()=>{
        if(selected===clip) status(state,'Cannot play this preview. Try another sound.','error')
      })
    }
    mix.onclick=()=>fetchClip(clip,false,box)
    download.onclick=()=>fetchClip(clip,true,box)
    return box
  }
  get('.sound-search').onsubmit=async e=>{
    e.preventDefault()
    const q=get('.sound-query').value.trim()
    if(!q) return
    stop()
    active?.abort()
    const signal=job.start()
    status(state,'Finding CC0 sounds…')
    get('.sound-search').after(preview)
    list.replaceChildren()
    try {
      const data=await lookup('https://api.openverse.org/v1/audio/?'+new URLSearchParams({q,license:'cc0',source:'freesound',page_size:12}),signal)
      signal.throwIfAborted()
      const items=data.results.filter(valid)
      list.replaceChildren(...items.map(row))
      status(state,items.length?'CC0 previews · check the source licence before reuse.':'No compatible previews. Try another search.')
    } catch {
      if(!signal.aborted||signal.reason==='timeout') status(state,'Sound search is unavailable. The built-in mixer and local files still work.','error')
    }
  }
  return {stop,cancel(){job.stop();active?.abort();stop();status(state,'')}}
}
