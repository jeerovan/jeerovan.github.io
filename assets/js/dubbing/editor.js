import {message,bytes,downloadFile,picker} from '../shared/controls.js'
import {clock} from '../transcription/model.mjs'
import {output} from '../subtitles/model.mjs'
import {view} from './view.js'
import {dialogue} from './dialogue.js'
import {initial,readScript,saveScript,ready,speechText} from './model.mjs'
import {inspect,mix,combine} from './media.js'
import {authorize} from '../separation/engine.js'
import {generate,translate,transcribe,readSamples} from './stages.js'

export function dubbingStudio(root) {
  const get=view(root),find=s=>root.querySelector(s)
  const status=find('[role=status]'),progress=find('progress'),video=find('video'),audio=find('audio')
  const state=initial()
  let media,job,context,original,dubbed,sound,result
  const report=(text,kind='')=>{
    progress.hidden=typeof kind!=='number'
    if(!progress.hidden) progress.value=kind
    message(status,text,progress.hidden?kind:'')
  }
  const editor=dialogue({get,state,video,source:()=>media,invalidate,report})
  const current=editor.current
  const confirmReplace=()=>!state.rows.length || confirm('Replace the current dialogue and dub? Save your script first if you want to keep it.')

  function player(useDub) {
    const time=video.currentTime
    video.pause()
    video.src=useDub?dubbed:original
    video.currentTime=time
    get('original').setAttribute('aria-pressed',String(!useDub))
    get('dubbed').setAttribute('aria-pressed',String(useDub))
  }
  get('original').onclick=()=>player(false)
  get('dubbed').onclick=()=>player(true)
  get('jump').onclick=()=>{
    if(video.src!==original) player(false)
    video.currentTime=current().start
    video.play().catch(()=>report('Use the player controls to start playback.'))
  }
  audio.onplay=()=>video.pause()
  video.onplay=()=>audio.pause()

  function discardVideo() {
    if(dubbed) {
      if(video.src===dubbed) player(false)
      URL.revokeObjectURL(dubbed)
      result.release()
    }
    dubbed=result=null
    get('switch').hidden=get('video').hidden=true
  }
  function invalidate() {
    discardVideo()
    if(sound) {
      audio.pause()
      URL.revokeObjectURL(audio.src)
      audio.removeAttribute('src')
      audio.load()
    }
    sound=null
    get('downloads').hidden=true
    if(!job) report('')
  }
  function clear() {
    invalidate()
    video.pause()
    video.removeAttribute('src')
    video.load()
    if(original) URL.revokeObjectURL(original)
    media?.close()
    original=media=null
    Object.assign(state,initial())
    get('session').hidden=true
    get('empty').hidden=false
  }
  get('clear').onclick=()=>{if(confirmReplace()) clear()}

  function cancel() {
    job?.abort()
    context?.close().catch(()=>{})
    context=null
    audio.pause()
    video.pause()
  }
  get('pause').hidden=true
  get('pause').onclick=cancel
  window.addEventListener('pagehide',()=>{
    cancel()
    if(result) {
      discardVideo()
      get('sizes').textContent='Audio · '+bytes(sound.blob.size)
    }
  })

  async function run(task,action='Pause') {
    if(job) return
    video.pause()
    audio.pause()
    job=new AbortController()
    const {signal}=job
    get('pause').hidden=false
    get('pause').textContent=action
    get('session').inert=get('empty').inert=true
    report('Preparing…')
    try {
      const done=await task({signal,state,media,find,report,update:invalidate})
      signal.throwIfAborted()
      report(done || '',done?'success':'')
    } catch(error) {
      if(signal.aborted || error.name==='AbortError')
        report(action==='Pause' && state.rows.length?'Paused. Completed lines are kept. Choose Create dub to continue.':'Canceled.')
      else if(error.name==='QuotaExceededError') report('Free up space for a copy of this video, then try again.','error')
      else report(error.message || 'Processing failed. Try an H.264 MP4.','error')
      if(status.dataset.kind==='error') status.scrollIntoView({block:'nearest'})
    } finally {
      context?.close().catch(()=>{})
      context=null
      job=null
      get('pause').hidden=true
      get('session').inert=get('empty').inert=false
      if(media) editor.refresh()
    }
  }

  const receive=file=>run(async({signal})=>{
    report('Checking video…')
    const next=await inspect(file,signal)
    if(!confirmReplace()) {next.close();return}
    clear()
    media=next
    original=URL.createObjectURL(file)
    video.src=original
    get('name').textContent=file.name
    get('meta').textContent=[clock(next.duration),next.width+' × '+next.height,bytes(file.size)].join(' · ')
    get('warning').textContent=!next.supported?'This browser cannot encode the required audio. You can still translate and save subtitles.':
      !next.copy?'This video format supports audio and subtitle downloads only. Try H.264 MP4 for a dubbed video.':''
    get('warning').dataset.kind='warning'
    get('empty').hidden=true
    get('session').hidden=false
    get('mode').value='source'
    editor.refresh(0)
  },'Cancel')
  picker(root,'video/*,.m4v,.mov,.mkv,.webm',receive)
  get('replace').onclick=()=>get('file').click()
  get('import').onclick=()=>get('script').click()
  get('script').onchange=()=>{
    const file=get('script').files[0]
    get('script').value=''
    if(!file) return
    run(async({signal})=>{
      if(file.size>8*1024*1024) throw Error('Choose a script or subtitle file under 8 MB.')
      const data=await file.arrayBuffer()
      signal.throwIfAborted()
      const text=new TextDecoder('utf-8',{fatal:true}).decode(data)
      const next=readScript(file.name,text,media,state)
      if(!confirmReplace()) return
      invalidate()
      Object.assign(state,next)
      if(!media.rate) {state.level=0;state.reduce=false}
      get('mode').value='source'
      editor.refresh(0)
      return 'Opened '+file.name+'.'
    },'Cancel')
  }
  get('save').onclick=()=>{
    const blob=new Blob([saveScript(state,media)],{type:'application/json'})
    if(blob.size>8*1024*1024) return report('Script too large to reopen. Save subtitles instead.','error')
    downloadFile({name:'Dialogue.json',blob},status)
  }
  for(const format of ['srt','vtt']) get(format).onclick=()=>{
    try {
      const text=output(state.rows,get('mode').value,format)
      const type=format==='srt'?'application/x-subrip':'text/vtt'
      downloadFile({name:'Dialogue.'+format,blob:new Blob([text],{type})},status)
    } catch(error) {report(error.message,'error')}
  }
  get('transcribe').onclick=()=>{
    if(state.cursor===null && !confirmReplace()) return
    run(async job=>{
      await transcribe(job)
      get('mode').value='source'
      editor.refresh(0)
      return 'Transcript ready. Check names and timing before translation.'
    })
  }
  get('translate').onclick=()=>run(async job=>{
    await translate(job)
    get('mode').value='target'
    return 'Translation ready. Check the wording before creating the dub.'
  })
  get('one').onclick=()=>{
    if(current().target && !confirm('Replace the translation for this line?')) return
    run(async job=>{
      await translate(job,current())
      return 'Line translated.'
    },'Cancel')
  }

  function preview(force) {
    run(async job=>{
      const row=current()
      context=new AudioContext()
      await context.resume()
      job.signal.throwIfAborted()
      if(!speechText(row,state)) await translate(job,row,true)
      await generate(job,row,force)
      const pcm=await readSamples(row.clip)
      job.signal.throwIfAborted()
      const node=context.createBufferSource()
      node.buffer=context.createBuffer(1,pcm.length,row.clip.rate)
      node.buffer.copyToChannel(Float32Array.from(pcm,n=>n/32768),0)
      node.connect(context.destination)
      report('Playing line…')
      await new Promise((resolve,reject)=>{
        job.signal.addEventListener('abort',()=>reject(job.signal.reason),{once:true})
        node.onended=resolve
        node.start()
      })
      return row.clip.fast?'Fast delivery. Try shortening this line.':'Preview finished.'
    },'Stop')
  }
  get('preview').onclick=()=>preview(false)
  get('again').onclick=()=>preview(true)

  get('create').onclick=()=>run(async task=>{
    if(!media.supported) throw Error('Audio encoding unavailable. Try desktop Edge or export the subtitles.')
    if(state.reduce && state.level && !sound) task.plan=await authorize(find('.sp-consent'),task.signal)
    if(!state.rows.length || state.cursor!==null) await transcribe(task,true)
    if(!state.rows.length) throw Error('Add dialogue or import subtitles first.')
    await translate(task,null,true)
    await generate(task)
    if(!state.rows.every(r=>ready(r,state))) throw Error('Review missing dialogue and try again.')
    if(!sound) {
      report('Preparing the soundtrack…')
      const mixed=await mix(task)
      task.signal.throwIfAborted()
      sound=mixed
      audio.src=URL.createObjectURL(sound.blob)
      get('downloads').hidden=false
      audio.hidden=false
      get('sizes').textContent='Audio · '+bytes(sound.blob.size)
    }
    if(media.copy && !result) {
      report('Preparing video…')
      result=await combine(task,sound)
      dubbed=URL.createObjectURL(result.blob)
      get('switch').hidden=get('video').hidden=false
      get('sizes').textContent='Video · '+bytes(result.blob.size)+' · Audio · '+bytes(sound.blob.size)
      audio.hidden=true
    }
    if(result) {
      player(true)
      video.currentTime=0
    }
    get('mode').value=state.from===state.to?'source':'target'
    get('downloads').scrollIntoView({block:'nearest'})
    const fast=state.rows.filter(r=>r.clip.fast).length
    return (result?'Dub ready.':'Audio ready.')+(fast?' Review fast lines before saving.':'')
  })
  get('video').onclick=()=>downloadFile(result,status)
  get('audio').onclick=()=>downloadFile(sound,status)
  return {cancel,receive}
}
