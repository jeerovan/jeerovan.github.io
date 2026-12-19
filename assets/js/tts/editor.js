import {message,downloadFile,bytes} from '../shared/controls.js'
import {voiceOptions,downloadable,required} from '../translator/languages.mjs'
import {speech} from '../translator/speech.js'
import {greeting} from '../translator/previews.mjs'
import {inventory,size} from '../translator/packs.js'
import {languageLoader} from '../translator/library.js'
import {time} from '../audio/timeline.mjs'
import {subtitles} from '../video/model.mjs'
import {newPart,read,save,phrases,maxParts,fileLimit} from './model.mjs'
import {render,encode} from './render.js'
import {view} from './view.js'

const choice=part=>downloadable(part.lang,part.voice)
const characters=text=>{
  let count=0
  for(const symbol of text) count++
  return count
}

export function speechStudio(root,sendAudio) {
  const get=view(root),find=s=>root.querySelector(s)
  const voice=speech(),ensure=languageLoader(find,voice)
  const status=find('[role=status]'),audio=find('audio'),field=get('text')
  const report=text=>message(status,text)
  let parts=[newPart()],index=0,job,context,result,info
  const current=()=>parts[index]
  const hasText=()=>parts.some(part=>part.text.trim())
  const canReplace=()=>!hasText() || confirm('Replace the current script and its narration? Save any changes you want to keep first.')

  function showSize() {
    const {pack}=choice(current())
    const type=pack==='neural'?'Mithi neural voice':pack.startsWith('piper-')?'Piper neural voice':'Basic voice'
    const missing=info && required(pack).reduce((n,key)=>n+info[key].missing,0)
    get('size').textContent=type+(!info?'':missing?' · '+size(missing)+' to download':' · Available on this device')
  }
  async function refresh() {
    info=await inventory().catch(()=>null)
    showSize()
  }

  function count() {
    const n=characters(current().text)
    get('count').textContent=n.toLocaleString()+(n===1?' character':' characters')
    get('total').textContent=parts.length>1?parts.reduce((sum,p)=>sum+characters(p.text),0).toLocaleString()+' total':''
    get('generate').disabled=!hasText()
    get('remove').disabled=parts.length===1 && !field.value
  }
  function invalidate() {
    report('')
    if(!result) return
    audio.pause()
    URL.revokeObjectURL(audio.src)
    audio.removeAttribute('src')
    audio.load()
    result=null
    get('output').hidden=true
  }

  function select(i) {
    index=i
    const part=current(),last=i===parts.length-1
    const tabs=get('tabs')
    tabs.replaceChildren(...parts.map((item,k)=>{
      const button=document.createElement('button')
      button.textContent='Part '+(k+1)
      button.title=item.text.slice(0,80)
      if(k===i) button.setAttribute('aria-current','true')
      button.onclick=()=>{select(k);field.focus()}
      return button
    }))
    const active=tabs.children[i]
    tabs.scrollLeft+=active.getBoundingClientRect().left-tabs.getBoundingClientRect().left
    get('label').textContent='Part '+(i+1)+' text'
    get('earlier').hidden=get('later').hidden=parts.length===1
    get('earlier').disabled=i===0
    get('later').disabled=last
    get('add').disabled=parts.length>=maxParts
    field.value=part.text
    field.lang=part.lang
    get('voice').replaceChildren(...voiceOptions(part.lang,false).map(([id,label])=>new Option(label,id)))
    for(const key of ['lang','voice','speed','pause']) get(key).value=part[key]
    get('pause').parentElement.hidden=last
    count()
    showSize()
  }
  function changePosition(to) {
    invalidate()
    parts.splice(to,0,parts.splice(index,1)[0])
    select(to)
  }
  get('earlier').onclick=()=>changePosition(index-1)
  get('later').onclick=()=>changePosition(index+1)
  get('add').onclick=()=>{
    invalidate()
    parts.splice(index+1,0,{...current(),text:''})
    select(index+1)
    field.focus()
  }
  get('remove').onclick=()=>{
    if(current().text && !confirm('Delete part '+(index+1)+'?')) return
    invalidate()
    parts.splice(index,1)
    if(!parts.length) parts=[newPart()]
    select(Math.min(index,parts.length-1))
  }
  field.oninput=()=>{
    invalidate()
    current().text=field.value
    get('tabs').children[index].title=field.value.slice(0,80)
    count()
  }
  get('lang').onchange=()=>{
    invalidate()
    const lang=get('lang').value
    const options=voiceOptions(lang,false)
    current().lang=lang
    if(!options.some(([id])=>id===current().voice)) current().voice=options[0][0]
    select(index)
  }
  for(const key of ['voice','speed','pause']) get(key).onchange=()=>{
    invalidate()
    current()[key]=key==='voice'?get(key).value:Number(get(key).value)
    showSize()
  }

  function replace(next) {
    if(!canReplace()) return false
    invalidate()
    parts=next
    select(0)
    return true
  }
  function downloadText(name,text,type) {
    downloadFile({name,blob:new Blob([text],{type})},status)
  }
  get('save').onclick=()=>{
    const name='Narration.json',blob=new Blob([save(parts)],{type:'application/json'})
    if(blob.size>fileLimit(name)) return message(status,'This script exceeds '+bytes(fileLimit(name))+'. Save it in smaller sections.','error')
    downloadFile({name,blob},status)
  }
  get('open').onclick=()=>get('file').click()
  get('file').onchange=()=>{
    const file=get('file').files[0]
    get('file').value=''
    if(!file) return
    run(async signal=>{
      const limit=fileLimit(file.name)
      if(file.size>limit) throw Error('Choose a file no larger than '+bytes(limit)+'.')
      const data=await file.arrayBuffer()
      signal.throwIfAborted()
      let text
      try {text=new TextDecoder('utf-8',{fatal:true}).decode(data)}
      catch {throw Error('Save the text as UTF-8 and try again.')}
      if(replace(read(file.name,text))) report(/\.(srt|vtt)$/i.test(file.name)?
        'Imported subtitle text. Narration will use new timings.':'Opened '+file.name+'.')
    })
  }

  function cancel() {
    audio.pause()
    job?.abort()
    voice.close()
    context?.close().catch(()=>{})
    context=null
  }
  get('stop').onclick=cancel
  async function run(action) {
    if(job) return
    audio.pause()
    job=new AbortController()
    const {signal}=job
    get('controls').inert=get('output').inert=true
    get('stop').hidden=false
    report('Preparing…')
    try {await action(signal)}
    catch(error) {
      voice.close()
      if(signal.aborted || error.name==='AbortError') report('Canceled.')
      else message(status,error.message || 'Could not generate speech. Try a shorter script.','error')
    } finally {
      context?.close().catch(()=>{})
      context=null
      job=null
      get('controls').inert=get('output').inert=false
      get('stop').hidden=true
      refresh()
    }
  }
  get('preview').onclick=()=>run(async signal=>{
    const part=current(),selected=choice(part)
    const phrase=phrases(part).next().value || greeting[part.lang]
    context=new AudioContext()
    await context.resume()
    signal.throwIfAborted()
    await ensure([selected.pack],signal,report)
    report('Preparing voice…')
    await voice.play(context,phrase,part.lang,selected,part.speed,signal,()=>report('Playing preview…'))
    report('Preview finished.')
  })
  get('generate').onclick=()=>run(async signal=>{
    const empty=parts.findIndex(p=>phrases(p).next().done)
    if(empty!==-1) {
      select(empty)
      throw Error('Enter words or numbers in part '+(empty+1)+' or delete it.')
    }
    await ensure(parts.map(p=>choice(p).pack),signal,report)
    const narration=await render(parts,voice,signal,report)
    const wav=await encode(narration,'wav',false,signal,report)
    signal.throwIfAborted()
    invalidate()
    result={...narration,wav}
    audio.src=URL.createObjectURL(wav.blob)
    get('duration').textContent=time(result.buffer.length)+' · WAV · '+bytes(wav.blob.size)
    get('zip').hidden=parts.length===1
    get('output').hidden=false
    message(status,'Narration ready.','success')
    get('output').scrollIntoView({block:'nearest'})
  })
  for(const key of ['mp3','zip']) get(key).onclick=()=>run(async signal=>{
    const file=await encode(result,'mp3',key==='zip',signal,report)
    signal.throwIfAborted()
    downloadFile(file,status)
  })
  get('wav').onclick=()=>downloadFile(result.wav,status)
  get('srt').onclick=()=>downloadText('Narration.srt',subtitles(result.captions,Infinity),'application/x-subrip')
  get('edit').onclick=()=>sendAudio(new File([result.wav.blob],result.wav.name,{type:'audio/wav'}))

  select(0)
  return {cancel,refresh,receive:text=>!job && replace([{...newPart(),text}])}
}
