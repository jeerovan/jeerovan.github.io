import {bytes,downloadFile,message,picker} from '../shared/controls.js'
import {frames,rate,time} from '../audio/timeline.mjs'
import {safeName} from '../audio/export.js'
import {budget} from '../audio/recording.js'
import {zip} from '../favicon/zip.js'
import {inspectModels,clearModels,authorize} from './engine.js'
import {inspect,selection,split,playback,levels,encode} from './audio.js'
import {view,trackView} from './view.js'
import {vocalCleanup} from './cleanup.js'

export function audioSeparator(root,sendAudio) {
  const get=view(root),audio=root.querySelector('audio')
  const status=root.querySelector('[role=status]'),progress=root.querySelector('progress')
  let media,job,four=false,result,original=false,solo=-1,resume=false
  const player=playback((position,playing)=>{
    get('play').textContent=playing?'Pause':'Play'
    get('seek').value=position
    if(result) get('clock').textContent=time(Math.min(position,result.length))+' / '+time(result.length)
  })
  audio.onplay=player.stop
  const cleanup=vocalCleanup(get,player,(start,end)=>{
    player.seek(start)
    original=false
    solo=0
    adjust()
    play(end)
  })
  const report=(text,fraction)=>{
    progress.hidden=typeof fraction!=='number'
    if(!progress.hidden) progress.value=fraction
    message(status,text,progress.hidden?fraction:'')
  }

  async function refresh() {
    try {
      const {total,entries,missing}=await inspectModels()
      get('models').textContent=total?'Local AI · '+bytes(total)+' to download':'Separation models available on this device'
      get('remove').hidden=missing.size===entries.length
    } catch(error) {get('models').textContent=error.message}
  }
  function cancel() {
    resume=false
    job?.abort()
    audio.pause()
    player.close()
  }
  get('cancel').onclick=cancel
  window.addEventListener('pagehide',cancel)
  async function run(action) {
    if(job) return
    audio.pause()
    player.stop()
    job=new AbortController()
    const {signal}=job
    for(const key of ['body','results','empty','remove']) get(key).inert=true
    get('cancel').hidden=false
    report('Preparing…')
    try {await action(signal)}
    catch(error) {
      if(signal.aborted || error.name==='AbortError') report('Canceled.')
      else {
        report(error.message || 'Could not process this recording. Try a shorter selection.','error')
        status.scrollIntoView({block:'nearest'})
      }
    } finally {
      job=null
      for(const key of ['body','results','empty','remove']) get(key).inert=false
      get('cancel').hidden=progress.hidden=true
      refresh()
    }
  }
  get('remove').onclick=()=>run(async()=>{
    await clearModels()
    report('Separation models removed.','success')
  })

  function invalidate() {
    resume=false
    cleanup.reset()
    player.seek(0)
    result=null
    get('results').hidden=true
    get('tracks').replaceChildren()
    report('')
  }
  function clear() {
    invalidate()
    if(media) {
      audio.pause()
      URL.revokeObjectURL(audio.src)
      audio.removeAttribute('src')
      audio.load()
      media.close()
      media=null
    }
    get('body').hidden=true
    get('empty').hidden=false
  }
  get('clear').onclick=clear
  get('change').onclick=()=>root.querySelector('input[type=file]').click()
  const range=()=>selection(get('start').value,get('end').value,media.duration)
  function editRange() {
    invalidate()
    try {
      const {start,end}=range()
      if(end<=start) throw Error('Enter a longer selection.')
      const span=end-start
      get('range').textContent=time(span)+' · '+bytes(span*8*(four?4:2))+' working audio'
      get('split').disabled=get('preview').disabled=false
    } catch(error) {
      get('range').textContent=error.message
      get('split').disabled=get('preview').disabled=true
    }
  }
  function reset() {
    get('start').value=time(0)
    get('end').value=time(frames(media.duration))
    editRange()
  }
  get('reset').onclick=reset
  for(const key of ['start','end']) {
    get(key).oninput=editRange
    get('mark-'+key).onclick=()=>{
      get(key).value=time(frames(audio.currentTime))
      editRange()
    }
  }
  for(const key of ['two','four']) get(key).onclick=()=>{
    if(four===(key==='four')) return
    four=key==='four'
    get('two').setAttribute('aria-pressed',String(!four))
    get('four').setAttribute('aria-pressed',String(four))
    editRange()
  }
  picker(root,'audio/*,video/*,.mp3,.m4a,.wav,.flac,.ogg,.mp4,.webm,.mov,.mkv',file=>run(async signal=>{
    const next=await inspect(file,signal)
    clear()
    media=next
    audio.src=URL.createObjectURL(file)
    get('name').textContent=file.name
    get('meta').textContent=time(frames(media.duration))+' · '+bytes(file.size)
    get('empty').hidden=true
    get('body').hidden=false
    reset()
  }))

  const gains=()=>levels(result.tracks,solo,original)
  function adjust() {
    player.adjust(gains())
    const karaoke=result.tracks.every((t,i)=>t.muted===(i===0) && t.volume===1)
    get('original').setAttribute('aria-pressed',String(original))
    get('mix').setAttribute('aria-pressed',String(!original && solo<0))
    for(const [i,track] of result.tracks.entries()) {
      const row=get('tracks').children[i]
      row.querySelector('[data-mute]').setAttribute('aria-pressed',String(track.muted))
      row.querySelector('[data-solo]').setAttribute('aria-pressed',String(!original && solo===i))
      row.querySelector('input').value=Math.round(track.volume*100)
      row.querySelector('output').textContent=Math.round(track.volume*100)+'%'
      row.classList.toggle('muted',!gains()[i])
    }
    get('note').textContent=original?'Listening to the original recording.':solo>=0?'Listening to '+result.tracks[solo].name+' only.':
      karaoke?'Karaoke mix · vocals muted.':gains().some(Boolean)?'Listening to the current mix.':'All tracks are silent. Unmute one or reset levels.'
  }
  function monitor(which) {
    original=which==='original'
    solo=-1
    if(which==='karaoke' || which==='reset-mix')
      result.tracks.forEach((track,i)=>{track.muted=which==='karaoke' && i===0;track.volume=1})
    adjust()
  }
  for(const key of ['mix','original','karaoke','reset-mix']) get(key).onclick=()=>monitor(key)
  function play(end=result.length) {
    audio.pause()
    player.play(result.tracks,end,gains()).catch(()=>{player.stop();report('Playback unavailable. Check audio permissions.','error')})
  }
  get('play').onclick=()=>player.playing()?player.stop():play()
  get('seek').oninput=()=>{
    resume ||= player.playing()
    player.seek(Number(get('seek').value))
  }
  get('seek').onchange=()=>{
    if(resume) play()
    resume=false
  }
  function trackControls(track,i) {
    const row=trackView(track)
    row.querySelector('[data-solo]').onclick=()=>{
      original=false
      solo=solo===i?-1:i
      adjust()
    }
    row.querySelector('[data-mute]').onclick=()=>{
      track.muted=!track.muted
      monitor('mix')
    }
    row.querySelector('input').oninput=e=>{
      track.volume=+e.target.value/100
      if(track.volume) track.muted=false
      monitor('mix')
    }
    row.querySelector('[data-save]').onclick=()=>save('single',i)
    return row
  }
  function process(preview) {
    run(async signal=>{
      let {start,end}=range()
      if(preview) {
        const position=frames(audio.currentTime)
        if(position>=start && position<end) start=Math.min(position,Math.max(start,end-rate*10))
        end=Math.min(end,start+rate*10)
      }
      const plan=await authorize(root.querySelector('.sp-consent'),signal)
      const {tracks,suggestions}=await split(media,plan,{start,end,four,signal,report})
      signal.throwIfAborted()
      // Keep the levels the listener chose during preview for the full export.
      if(result) tracks.forEach((track,i)=>{
        track.volume=result.tracks[i].volume
        track.muted=result.tracks[i].muted
      })
      const preset=result?'mix':'karaoke'
      result={tracks,length:end-start,preview}
      get('tracks').replaceChildren(...tracks.map(trackControls))
      get('results').hidden=false
      get('title').textContent=preview?'Preview':'Separated tracks'
      get('interval').textContent=time(start)+' – '+time(end)
      get('seek').max=result.length
      player.seek(0)
      cleanup.show(tracks,suggestions,start,result.length)
      monitor(preset)
      report(preview?'Preview ready. Choose Separate tracks for the full selection.':'Tracks ready.','success')
      get('results').scrollIntoView({block:'start'})
    })
  }
  get('preview').onclick=()=>process(true)
  get('split').onclick=()=>process(false)

  function save(kind,index) {
    run(async signal=>{
      const {tracks,length,preview}=result
      const name=safeName(media.file.name.replace(/\.[^.]+$/,'')).slice(0,56)+(preview?'-preview':'')
      const format=kind==='edit'?'wav':get('format').value
      const render=(levels,label)=>encode(tracks,length,levels,name+'-'+label,format,signal,report)
      const stem=i=>render(levels(tracks,i,false),tracks[i].key)
      if(kind==='mix' || kind==='single') {
        const file=await (kind==='mix'?render(levels(tracks,-1,false),'mix'):stem(index))
        signal.throwIfAborted()
        downloadFile(file,status)
        return
      }
      if(kind==='edit' && length*8*tracks.length>budget()) throw Error('Choose a shorter selection to fit all tracks in Audio Cutter.')
      if(kind==='zip' && tracks.length*length*(format==='wav'?4:24000/rate)>budget()/3)
        throw Error('This ZIP needs too much memory. Try MP3, a shorter selection or save tracks individually.')
      const files=[],entries={}
      for(const [i,track] of tracks.entries()) {
        const file=await stem(i)
        signal.throwIfAborted()
        if(kind==='edit') files.push(new File([file.blob],track.name+'.wav',{type:'audio/wav'}))
        else entries[track.name+'.'+format]=new Uint8Array(await file.blob.arrayBuffer())
      }
      signal.throwIfAborted()
      if(kind==='edit') {report('');sendAudio(files)}
      else downloadFile({name:name+'-tracks.zip',blob:zip(entries)},status)
    })
  }
  get('download').onclick=()=>save('mix')
  get('zip').onclick=()=>save('zip')
  get('edit').onclick=()=>save('edit')
  refresh()
  return {cancel,refresh}
}
