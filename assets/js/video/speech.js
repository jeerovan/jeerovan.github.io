import {bytes} from '../shared/controls.js'
import {length,speechCues} from './model.mjs'
import {mix} from './sound.mjs'
import {cacheName,cacheInfo,totalBytes} from './speech-files.mjs'

function deviceIssue() {
  if(!window.Worker || !window.WebAssembly || !crypto.subtle || !AbortSignal.timeout)
    return 'Automatic captions need a browser with WebAssembly, workers and secure downloads.'
  if(navigator.deviceMemory<=2 || navigator.hardwareConcurrency<2)
    return 'Try a device with more memory and at least two processor cores, or import subtitles below.'
  return ''
}
async function speechTrack(state,assets,signal) {
  const buffer=await mix({...state,song:null},assets,signal,16000)
  if(!buffer) throw Error('Unmute a clip with speech first.')
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1)
  const samples=new Float32Array(buffer.length)
  let voiced=0
  for(let i=0;i<samples.length;i++) {
    samples[i]=(left[i]+right[i])/2
    if(Math.abs(samples[i])>.003) voiced++
  }
  if(voiced<640) throw Error('The clips sound silent. Check the clip volume or enter captions manually.')
  return samples
}
function recognize(samples,language,offline,signal,info,report) {
  signal.throwIfAborted()
  const worker=new Worker(new URL('./speech-worker.js',import.meta.url),{type:'module'})
  let cancel
  return new Promise((resolve,reject)=>{
    cancel=()=>reject(signal.reason)
    signal.addEventListener('abort',cancel,{once:true})
    worker.onerror=()=>reject(Error('Could not start speech recognition. Try a different device or import subtitles.'))
    worker.onmessage=({data})=>{
      if(data.error) reject(Error(data.error))
      if(data.progress) report(.7*data.progress)
      if(data.stage) info(data.stage)
      if(data.ready) {
        report(.78)
        info('Transcribing on this device. Longer clips can take a few minutes…')
        worker.postMessage({samples,language},[samples.buffer])
      }
      if(data.chunks) resolve(data.chunks)
    }
    worker.postMessage({offline})
  }).finally(()=>{
    worker.terminate()
    signal.removeEventListener('abort',cancel)
  })
}

export function bindSpeech(api) {
  const {get,assets,run,edit,seek,info}=api
  const issue=deviceIssue(),button=get('transcribe')
  let ready=false
  async function refresh() {
    const saved=await cacheInfo()
    ready=saved===totalBytes
    get('clear-model').hidden=!saved
    get('model-status').textContent=ready?'Speech model saved in this browser. No additional model download needed.':
      'Optional '+bytes(totalBytes)+' download from Hugging Face and jsDelivr. '+(saved?bytes(saved)+' saved. ':'')+
      'The browser can save these files for reuse. Your audio stays on this device.'
    button.textContent=ready?'Generate captions':'Download & generate'
  }
  refresh()
  function update() {
    const sound=api.state.style.original && api.state.clips.some(c=>!c.muted && assets.get(c.id).sound)
    const note=issue || (!sound?'Choose a video with audible speech. Added music is excluded.':
      api.state.captions.length?'Generating replaces current captions. Undo restores them.':'Uses the original clip sound and skips added music.')
    get('speech-note').textContent=note
    button.disabled=!!issue || !sound
  }
  get('clear-model').onclick=()=>run('Removing speech files…',async()=>{
    await caches.delete(cacheName)
    await refresh()
    return 'Removed the saved speech model. Your captions are unchanged.'
  })
  button.onclick=()=>run('Preparing clip audio…',async(signal,report)=>{
    try {
      const samples=await speechTrack(api.state,assets,signal)
      info(ready?'Loading the saved model…':'Downloading and verifying the speech model…')
      const chunks=await recognize(samples,get('language').value,ready,signal,info,report)
      signal.throwIfAborted()
      const list=speechCues(chunks,length(api.state.clips))
      api.cue=0
      edit(s=>s.captions=list)
      seek(list[0].start)
      return 'Generated '+list.length+(list.length===1?' caption.':' captions.')+' Check the text and timing before export.'
    } finally {refresh()}
  })
  return update
}
