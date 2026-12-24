import {nativeRecognition} from './engines.js'
import {locale} from './languages.mjs'
import {speech} from './speech.js'

export function localVoice(lang) {
  const voices=window.speechSynthesis?.getVoices().filter(v=>v.localService && v.lang.toLowerCase().split(/[-_]/)[0]===locale[lang].split('-')[0]) || []
  return voices.find(v=>v.lang===locale[lang]) || voices[0]
}

// Tie every live audio resource to a single cancelable turn.
function listen(signal,start,limit,timeoutMessage) {
  signal.throwIfAborted()
  let cleanup
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason)
    signal.addEventListener('abort',abort,{once:true})
    const timer=setTimeout(()=>reject(Error(timeoutMessage)),limit)
    let release
    try {release=start(resolve,reject)}
    catch(e) {reject(e)}
    cleanup=()=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
      release?.()
    }
  }).finally(()=>cleanup())
}

export function sound() {
  let context,worklet
  const player=speech()

  function unlock() {
    if(!window.AudioContext) return
    try {context??=new AudioContext()} catch {return}
    if(context.state!=='running') context.resume().catch(()=>{})
  }

  function close() {
    player.close()
    context?.close().catch(()=>{})
    context=worklet=null
  }

  function browserMic(lang,signal,ready) {
    const speech=nativeRecognition(lang)
    return listen(signal,(resolve,reject)=>{
      speech.onresult=event=>resolve(event.results[0][0].transcript.trim())
      speech.onerror=event=>reject(Error(event.error==='not-allowed'?'Allow microphone access in browser settings.':'Local recognition failed. Try again or type your phrase.'))
      speech.onend=()=>resolve('')
      speech.onstart=()=>ready(()=>speech.stop())
      speech.start()
      return ()=>{speech.onresult=speech.onerror=speech.onend=speech.onstart=null;speech.abort()}
    },20000,'Listening timed out. Tap the mic to try again.')
  }

  async function capture(signal,ready) {
    const ctx=context
    if(!ctx?.audioWorklet) throw Error('This browser cannot record here. Try typing your phrase.')
    worklet??=ctx.audioWorklet.addModule(new URL('./recorder.js',import.meta.url))
    await worklet
    signal.throwIfAborted()
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}})
    const tracks=stream.getTracks()
    const chunks=[]
    let source,node,heard
    try {
      signal.throwIfAborted()
      if(ctx.state!=='running') ctx.resume().catch(()=>{})
      source=ctx.createMediaStreamSource(stream)
      node=new AudioWorkletNode(ctx,'phrase-recorder')
      heard=await listen(signal,(resolve,reject)=>{
        tracks[0].onended=()=>reject(Error('Recording was interrupted. Try again.'))
        node.onprocessorerror=()=>reject(Error('Audio capture failed. Try again.'))
        node.port.onmessage=({data})=>data.done?resolve(data.heard):chunks.push(data)
        source.connect(node)
        node.connect(ctx.destination) // The worklet outputs silence.
        ready(()=>node.port.postMessage('stop'))
      },18000,'No microphone signal. Check the input and try again.')
    } finally {
      for(const track of tracks) track.stop()
      source?.disconnect()
      node?.disconnect()
      node?.port.close()
    }
    if(!heard) return null
    return resampleSpeech(chunks,ctx.sampleRate)
  }

  async function play(lang,text,speed,signal,choice,playing) {
    const retry='Playback failed. Tap the speaker to try again.'
    const voice=choice.device
    if(voice) {
      const utterance=new SpeechSynthesisUtterance(text)
      utterance.lang=voice.lang
      utterance.voice=voice
      utterance.rate=speed
      return listen(signal,(resolve,reject)=>{
        utterance.onend=resolve
        utterance.onerror=()=>reject(Error(retry))
        speechSynthesis.speak(utterance)
        return ()=>{utterance.onend=utterance.onerror=null;speechSynthesis.cancel()}
      },120000,retry)
    }
    const ctx=context
    if(ctx?.state!=='running') throw Error(retry)
    return player.play(ctx,text,lang,choice,speed,signal,playing)
  }
  return {unlock,close,capture,browserMic,play}
}

export async function resampleSpeech(chunks,rate) {
  const count=chunks.reduce((n,chunk)=>n+chunk.length,0)
  const render=new OfflineAudioContext(1,Math.ceil(count*16000/rate),16000)
  const input=render.createBuffer(1,count,rate)
  let offset=0
  for(const chunk of chunks) {input.copyToChannel(chunk,0,offset);offset+=chunk.length}
  const audio=render.createBufferSource()
  audio.buffer=input
  audio.connect(render.destination)
  audio.start()
  return (await render.startRendering()).getChannelData(0)
}
