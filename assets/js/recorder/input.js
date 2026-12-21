import {rate} from '../noise/model.mjs'

function microphone(deviceId,signal) {
  if(!navigator.mediaDevices?.getUserMedia) throw Error('Open Voice Recorder over HTTPS or localhost to use the microphone.')
  const audio={channelCount:1,noiseSuppression:false}
  if(deviceId) audio.deviceId={exact:deviceId}
  return new Promise((resolve,reject)=>{
    const cancel=()=>reject(signal.reason)
    signal.addEventListener('abort',cancel,{once:true})
    navigator.mediaDevices.getUserMedia({audio}).then(stream=>{
      signal.removeEventListener('abort',cancel)
      if(signal.aborted) closeStream(stream)
      else resolve(stream)
    },error=>{
      signal.removeEventListener('abort',cancel)
      const message={
        NotAllowedError:'Microphone access denied. Allow it in site settings and try again.',
        NotFoundError:'No microphone found. Connect one and try again.',
        OverconstrainedError:'The selected microphone is unavailable. Choose another input.',
        NotReadableError:'Microphone unavailable. Close other apps using it and try again.'
      }[error.name]
      reject(Error(message||'Could not open the microphone. Check your browser permissions.'))
    })
  })
}
const closeStream=stream=>stream.getTracks().forEach(track=>track.stop())

export async function inputs(select,signal) {
  if(!navigator.mediaDevices?.enumerateDevices) return
  const list=await navigator.mediaDevices.enumerateDevices()
  signal?.throwIfAborted()
  const selected=select.value
  const devices=list.filter(d=>d.kind==='audioinput' && d.deviceId && d.deviceId!=='default')
  select.replaceChildren(new Option('System default',''),...devices.map((d,i)=>new Option(d.label||'Microphone '+(i+1),d.deviceId)))
  if(devices.some(d=>d.deviceId===selected)) select.value=selected
}

export async function allowInputs(select,signal) {
  const stream=await microphone('',signal)
  try {await inputs(select,signal)}
  finally {closeStream(stream)}
}

export async function listen(device,signal,packet,finished) {
  if(!window.AudioWorkletNode||!window.AudioContext) throw Error('Use a current browser over HTTPS or localhost for recording.')
  const context=new AudioContext({sampleRate:rate})
  let stream,node,timeout,reason='',stopping=false,closed=false
  function close() {
    if(closed) return
    closed=true
    clearTimeout(timeout)
    signal.removeEventListener('abort',close)
    if(stream) closeStream(stream)
    if(node) {node.port.close();node.disconnect()}
    context.close().catch(()=>{})
  }
  function done() {
    if(closed) return
    close()
    finished(reason)
  }
  function stop(note='') {
    if(stopping||closed) return
    stopping=true
    reason=note
    node.port.postMessage('stop')
    closeStream(stream)
    // A suspended audio thread may not reply after a phone call or device loss.
    timeout=setTimeout(()=>{
      reason=reason||'Audio stopped responding. Kept the last complete block.'
      done()
    },1200)
  }
  signal.addEventListener('abort',close,{once:true})
  try {
    const resumed=context.resume()
    stream=await microphone(device,signal)
    signal.throwIfAborted()
    await Promise.all([resumed,context.audioWorklet.addModule(new URL('./capture-worklet.js',import.meta.url))])
    signal.throwIfAborted()
    const track=stream.getAudioTracks()[0]
    if(track.readyState==='ended') throw Error('Microphone disconnected. Try again.')
    node=new AudioWorkletNode(context,'voice-input',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]})
    node.port.onmessage=({data})=>{
      if(closed) return
      if(data.done) done()
      else packet(data)
    }
    node.onprocessorerror=()=>{reason='Recording interrupted. Kept the last complete block.';done()}
    track.onended=()=>stop('Microphone disconnected. Check the saved recording.')
    context.onstatechange=()=>{
      if(['interrupted','suspended'].includes(context.state)) stop('Recording interrupted. Check the saved recording.')
    }
    context.createMediaStreamSource(stream).connect(node).connect(context.destination)
    return {stop,pause:paused=>node.port.postMessage(paused?'pause':'resume')}
  } catch(e) {close();throw e}
}
