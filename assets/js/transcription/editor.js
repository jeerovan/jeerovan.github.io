import {bytes,message,picker,downloadFile} from '../shared/controls.js'
import {cacheInfo,cacheName,totalBytes} from '../video/speech-files.mjs'
import {openRecognizer} from '../video/recognition.js'
import {clock,segments,transcript} from './model.mjs'
import {view,entries} from './view.js'
import {record} from './record.js'

export function transcriptionEditor(root,sendText,sendSubtitles) {
  const get=view(root),status=get('status'),progress=root.querySelector('progress')
  const info=(text,kind)=>message(status,text,kind)
  const ready=window.Worker && window.WebAssembly && crypto.subtle && AbortSignal.timeout
  const canRecord=!!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
  const draft=entries(get,play)
  let source,player,url,job,cached=false,refreshId=0

  async function refresh() {
    const id=++refreshId
    const saved=await cacheInfo()
    if(id!==refreshId) return
    cached=saved===totalBytes
    get('model').textContent=!ready?'Transcription needs a current browser on HTTPS or localhost.':
      cached?'Whisper Tiny is saved in this browser. Check the transcript for errors.':
      'Whisper Tiny · '+bytes(totalBytes-saved)+' download from Hugging Face and jsDelivr when you transcribe. Audio stays on this device.'
    get('forget').hidden=!saved
    sync()
  }
  function sync() {
    const recording=job?.kind==='record'
    get('recording').hidden=!recording
    get('empty').hidden=!!source || recording
    get('source').hidden=!source
    get('progress').hidden=!job || recording
    for(const key of ['language','clear','replace','forget','record']) get(key).disabled=!!job
    root.querySelector('[data-pick]').disabled=!!job
    get('start').disabled=!!job || !source || !ready
    get('subtitles').disabled=!!job
    get('start').textContent=!cached?'Download & transcribe':draft.rows.length?'Transcribe again':'Transcribe'
  }
  function cancel() {
    player?.pause()
    if(!job) return
    job.controller.abort()
    job=null
    info(draft.rows.length?'Stopped. You can still edit or save the entries shown.':'Canceled.')
    sync()
    refresh()
  }
  async function run(kind,task) {
    if(job) return
    const controller=new AbortController(),{signal}=controller
    job={kind,controller}
    progress.removeAttribute('value')
    info('')
    sync()
    try {await task(signal)}
    catch(e) {
      if(!signal.aborted) info(e.name==='NotAllowedError'?'Microphone permission was denied. Allow access or choose a file.':
        e.name==='NotFoundError'?'No microphone found. Connect one or choose a file.':
        e.message || 'Could not process this recording. Try a different file.','error')
    } finally {
      if(job?.controller===controller) {
        job=null
        sync()
        refresh()
      }
    }
  }

  function clear() {
    if(player) {
      player.pause()
      player.ontimeupdate=player.onerror=null
      player.removeAttribute('src')
      player.load()
      URL.revokeObjectURL(url)
      player.remove()
      player=null
    }
    source?.close()
    source=null
    draft.clear()
    get('saved').textContent=''
    info('')
    sync()
  }
  function play(time) {
    player.currentTime=time
    player.play().catch(()=>info('Playback failed. Check that your browser can play this file.','error'))
  }
  get('rewind').onclick=()=>player.currentTime=Math.max(0,player.currentTime-5)
  get('speed').onchange=()=>player.playbackRate=Number(get('speed').value)
  const discard=()=>!draft.rows.length || confirm('Discard this transcript and its edits?')
  get('clear').onclick=()=>{if(discard()) clear()}
  get('replace').onclick=()=>root.querySelector('[type=file]').click()

  async function load(file,signal) {
    info('Reading recording…')
    const {inspect}=await import('./media.js')
    signal.throwIfAborted()
    const next=await inspect(file,signal)
    if(signal.aborted) {next.close();return}
    clear()
    source=next
    get('name').textContent=file.name
    get('details').textContent=clock(source.duration)+' audio · '+bytes(file.size)
    player=document.createElement(source.video?'video':'audio')
    player.controls=true
    player.playsInline=true
    player.preload='metadata'
    player.onerror=()=>info('Preview unavailable. You can still try transcribing this file.','warning')
    player.ontimeupdate=()=>draft.highlight(player.currentTime)
    player.src=url=URL.createObjectURL(file)
    player.defaultPlaybackRate=player.playbackRate=Number(get('speed').value)
    get('player').replaceChildren(player)
  }
  function receive(file) {
    if(!job && discard()) run('load',signal=>load(file,signal))
  }
  picker(root,'audio/*,video/*,.mp3,.m4a,.wav,.ogg,.flac,.mp4,.mov,.mkv,.webm',receive)
  get('record').hidden=!canRecord
  get('record').onclick=()=>run('record',async signal=>{
    get('elapsed').textContent='Waiting for microphone…'
    get('stop').disabled=true
    const file=await record(get,signal)
    signal.throwIfAborted()
    job.kind='load'
    sync()
    await load(file,signal)
  })
  get('discard').onclick=get('cancel').onclick=cancel
  get('forget').onclick=()=>{
    if(!confirm('Remove the saved Whisper model shared with Video Maker and Translator? Your transcript will stay here.')) return
    run('forget',async signal=>{
      await caches.delete(cacheName)
      if(!signal.aborted) info('Removed saved speech files.')
    })
  }

  async function transcribe(signal) {
    player.pause()
    const {windows}=await import('./media.js')
    const language=get('language').value
    const media=source
    let session,started=false
    info('Checking audio…')
    try {
      for await(const {audio,offset,duration} of windows(media,signal)) {
        signal.throwIfAborted()
        if(audio) {
          if(!session) {
            info(cached?'Loading Whisper Tiny…':'Downloading and verifying Whisper Tiny…')
            session=await openRecognizer({offline:cached,signal,info,progress:n=>progress.value=n})
            signal.throwIfAborted()
          }
          info('Transcribing '+clock(offset)+' – '+clock(offset+duration)+' of '+clock(media.duration)+'…')
          progress.value=offset/media.duration
          const chunks=await session.transcribe(audio,language)
          signal.throwIfAborted()
          const list=segments(chunks,offset,duration)
          if(list.length) {
            if(!started) {draft.clear();get('saved').textContent='';started=true}
            draft.append(list)
          }
        }
        progress.value=(offset+duration)/media.duration
      }
      if(!started) throw Error(session?'No speech recognized. Check the language or try a clearer recording.':
        'This recording sounds silent. Choose a file with audible speech.')
      info('Transcription complete. Check names and timing before sharing.','success')
    } finally {session?.close()}
  }
  get('start').onclick=()=>{
    if(!draft.rows.length || confirm('Replace this transcript when new text is ready?')) run('transcribe',transcribe)
  }
  const saved=get('saved')
  const text=()=>transcript(draft.rows,get('times').checked?'timed':'txt')
  const empty=()=>message(saved,'Enter some text in the transcript first.','warning')
  get('subtitles').onclick=async()=>{
    const rows=draft.rows.filter(row=>row.text.trim()).map(row=>({...row,text:transcript([row],'txt')}))
    if(!rows.length) return empty()
    try {await sendSubtitles(rows,source.file,get('language').value)}
    catch(e) {message(saved,e.message || 'Could not open the subtitle editor.','error')}
  }
  get('copy').onclick=async()=>{
    const value=text()
    if(!value) return empty()
    try {await navigator.clipboard.writeText(value);message(saved,'Copied the transcript.','success')}
    catch {message(saved,'Clipboard unavailable. Download the text instead.','error')}
  }
  get('words').onclick=()=>{
    const value=transcript(draft.rows,'txt')
    if(value) sendText('words',value)
    else empty()
  }
  for(const button of root.querySelectorAll('[data-format]')) button.onclick=()=>{
    const format=button.dataset.format
    const value=format==='txt'?text():transcript(draft.rows,format)
    if(!value) return empty()
    const name=(source.file.name.replace(/\.[^.]*$/,'') || 'Recording')+'-transcript.'+format
    const type=format==='vtt'?'text/vtt':'text/plain'
    downloadFile({name,blob:new Blob([value],{type:type+';charset=utf-8'})},saved)
  }
  window.addEventListener('pagehide',cancel)
  refresh()
  return {cancel,refresh,receive}
}
