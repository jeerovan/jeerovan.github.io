import {localTool,button,slider} from '../shared/local.js'
import {picker,downloadFile,bytes} from '../shared/controls.js'
import {clock} from '../transcription/model.mjs'
import {record} from '../transcription/record.js'
import {files,inspect,enhance,audioFile,mp3,videoFile} from './media.js'
import {pauseCuts} from './model.mjs'

export function noiseEditor(root,send) {
  const tool=localTool(root,{key:'noise',files,hosts:'jsDelivr',model:'RNNoise',
    prompt:'Start with a recording',formats:'Drop an audio or video file here · Up to 90 minutes',
    extra:button('record','Record voice'),stop:()=>audio.pause(),
    body:`<div class="local-panel">
      <audio controls preload="metadata" aria-label="Voice preview"></audio>
      <div class="row" data-local="compare" hidden>${button('original','Original')}${button('clean','Enhanced')}</div>
      ${slider('strength','Noise reduction',85)}
      <div class="row">
        <label><input type="checkbox" data-local="balance" checked> Balance voice volume</label>
        <label><input type="checkbox" data-local="room"> Reduce room tails</label>
      </div>
      <p class="hint">For speech and interviews. Music and soft words can be affected. Try a lower strength if speech sounds muffled.</p>
      <div class="row">${button('enhance','Enhance voice',true)}</div>
    </div>
    <div class="local-panel" data-local="results" hidden>
      <h2>Enhanced recording</h2>
      <label><input type="checkbox" data-local="shorten"> Shorten pauses longer than 1 second</label>
      <p class="hint" data-local="detail"></p>
      <div class="row">${button('wav','Save WAV',true)}${button('mp3','Save MP3')}${button('video','Save video')}</div>
      <div class="row">${button('audio','Edit in Audio Cutter')}${button('transcription','Transcribe')}${button('dubbing','Open in Dubbing Studio')}</div>
    </div>`})
  const {get,run,report,status}=tool,audio=root.querySelector('audio')
  const recording=document.createElement('div')
  recording.className='row'
  recording.hidden=true
  recording.innerHTML=`<span data-local="elapsed"></span>${button('stop','Stop recording')}`
  root.querySelector('.local-job').prepend(recording)
  let media,source,result,rendered,clean,video
  function preview(enhanced) {
    const url=enhanced?clean:source
    if(!url || url===audio.src) return
    const resume=!audio.paused,position=get('shorten').checked?0:audio.currentTime
    audio.pause()
    audio.src=url
    audio.currentTime=position || 0
    if(resume) audio.play().catch(()=>{})
    for(const id of ['original','clean']) get(id).setAttribute('aria-pressed',String((id==='clean')===enhanced))
  }
  function invalidate() {
    preview(false)
    if(clean) URL.revokeObjectURL(clean)
    clean=rendered=result=null
    video?.release()
    video=null
    get('results').hidden=get('compare').hidden=true
    report('')
  }
  function clear() {
    audio.pause()
    invalidate()
    audio.removeAttribute('src')
    audio.load()
    if(source) URL.revokeObjectURL(source)
    media?.close()
    media=source=null
    get('shorten').checked=false
    get('body').hidden=true
    get('empty').hidden=false
  }
  async function load(file,signal) {
    const next=await inspect(file,signal)
    if(signal.aborted) {next.close();signal.throwIfAborted()}
    clear()
    media=next
    source=URL.createObjectURL(file)
    preview(false)
    get('name').textContent=file.name
    get('meta').textContent=clock(media.duration)+' · '+bytes(file.size)
    get('empty').hidden=true
    get('body').hidden=false
    return ''
  }
  picker(root,'audio/*,video/*,.m4a,.wav,.mp3,.flac,.ogg,.mp4,.mov,.webm,.mkv',file=>run(signal=>load(file,signal)))
  get('clear').onclick=clear
  get('original').onclick=()=>preview(false)
  get('clean').onclick=()=>preview(true)
  for(const key of ['strength','balance','room']) get(key).oninput=invalidate
  get('record').hidden=!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
  get('record').onclick=()=>run(async signal=>{
    recording.hidden=false
    get('elapsed').textContent='Waiting for microphone…'
    get('stop').disabled=true
    try {
      const file=await record(get,signal)
      signal.throwIfAborted()
      return await load(file,signal)
    } finally {recording.hidden=true}
  })

  async function render(signal) {
    const shorten=get('shorten').checked
    const next=await audioFile(media,result,shorten)
    signal.throwIfAborted()
    if(clean) URL.revokeObjectURL(clean)
    rendered=next
    clean=URL.createObjectURL(next.file)
    preview(true)
    get('results').hidden=get('compare').hidden=false
    get('video').hidden=get('dubbing').hidden=!media.copy || !media.supported || shorten
    get('detail').textContent=clock(next.duration)+' · 48 kHz mono · '+bytes(next.file.size)+' WAV'+
      (shorten?' · '+(media.duration-next.duration).toFixed(1)+' s removed. Keep full timing for video.':
        media.video && get('video').hidden?' · This video format supports audio export only.':'')
    return 'Enhanced audio ready.'
  }
  get('shorten').onchange=()=>{audio.pause();run(render)}
  get('enhance').onclick=()=>run(async signal=>{
    audio.pause()
    const assets=await tool.load(signal)
    const settings={strength:+get('strength').value/100,balance:get('balance').checked,room:get('room').checked}
    const next=await enhance(media,settings,assets,signal,report)
    invalidate()
    result=next
    get('shorten').disabled=!pauseCuts(result.gaps).length
    get('shorten').checked=false
    return render(signal)
  })
  get('wav').onclick=()=>downloadFile({name:rendered.file.name,blob:rendered.file},status)
  get('mp3').onclick=()=>run(async signal=>{
    const file=await mp3(media,rendered.pcm,signal,report)
    signal.throwIfAborted()
    downloadFile(file,status)
  })
  for(const key of ['audio','transcription','video','dubbing']) get(key).onclick=()=>run(async signal=>{
    audio.pause()
    if(key==='audio'||key==='transcription') {
      await send(key,rendered.file)
    } else {
      video??=await videoFile(media,result.pcm,signal,report)
      signal.throwIfAborted()
      if(key==='video') return downloadFile(video,status)
      await send(key,new File([video.blob],video.name,{type:video.blob.type}))
    }
    return ''
  })
  window.addEventListener('pagehide',()=>{video?.release();video=null})
  return tool
}
