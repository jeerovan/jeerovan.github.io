import {phrases} from './phrases.mjs'

export function microphone({submit,meter,fail}){
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)
    throw Error('Open this page over HTTPS or localhost to use your microphone.')
  if(!window.AudioContext||!window.AudioWorkletNode)
    throw Error('Microphone processing is unavailable in this browser.')
  const ctx=new AudioContext()
  // Start audio in the button gesture, before waiting on any model downloads.
  const running=ctx.resume().catch(()=>{})
  const buffer=phrases(ctx.sampleRate,submit)
  let track,source,node,closed=false,paused=false
  async function start(signal){
    await running
    signal.throwIfAborted()
    if(ctx.state!=='running') throw Error('Microphone audio is paused. Tap Start listening to try again.')
    await ctx.audioWorklet.addModule(new URL('./microphone.js',import.meta.url))
    signal.throwIfAborted()
    const input=await navigator.mediaDevices.getUserMedia({
      video:false,audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}
    })
    if(closed||signal.aborted){
      input.getTracks().forEach(t=>t.stop())
      throw new DOMException('Cancelled','AbortError')
    }
    track=input.getAudioTracks()[0]
    track.onended=()=>fail('Microphone disconnected. Check the input and try again.')
    source=ctx.createMediaStreamSource(input)
    node=new AudioWorkletNode(ctx,'live-microphone')
    node.onprocessorerror=()=>fail('Recording stopped unexpectedly. Please try again.')
    node.port.onmessage=({data})=>{
      if(!paused&&!closed) meter(buffer.push(data))
    }
    source.connect(node)
    node.connect(ctx.destination)
  }
  function pause(value){
    if(!track||closed||value===paused) return
    paused=value
    track.enabled=!value
    if(value){
      meter(0)
      buffer.flush()
    }
  }
  function close(finish=false){
    if(closed) return
    closed=true
    if(track){track.onended=null;track.stop()}
    node?.port.close()
    node?.disconnect()
    source?.disconnect()
    ctx.close().catch(()=>{})
    meter(0)
    if(finish) buffer.flush()
  }
  return {start,pause,close}
}
