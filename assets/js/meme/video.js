import {motionSize} from './output.js'
import {paint} from './render.js'
import {openVideo,release,seek} from '../gif/media.js'

export function videoType(type,sound) {
  if (!window.MediaRecorder?.isTypeSupported || !HTMLCanvasElement.prototype.captureStream) return
  const codecs=type==='mp4' ? ['avc1.42001f','avc1.42E01E'] : ['vp9','vp8']
  const audio=type==='mp4'?'mp4a.40.2':'opus'
  return codecs.map(c=>'video/'+type+';codecs='+c+(sound?','+audio:'')).find(v=>MediaRecorder.isTypeSupported(v))
}

function delay(ms,signal) {
  return new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(signal.reason)}
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},ms)
    signal.addEventListener('abort',cancel,{once:true})
  })
}
// Record the composited sequence in real time. Stop on tab suspension instead of
// handing back a short or silent video after the browser throttles timers.
export async function record(s,assets,{type,sound,volume,matte,limit},signal,progress) {
  const mimeType=videoType(type,!!sound)
  if(!mimeType) throw new Error('This recording format is unavailable. Choose GIF or another video format.')
  const size=motionSize(s),{frames}=size
  const width=Math.max(2,size.width&~1),height=Math.max(2,size.height&~1)
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  paint(canvas,s,assets,frames,0,matte)
  const manual=!!window.CanvasCaptureMediaStreamTrack?.prototype.requestFrame
  const stream=canvas.captureStream(manual?0:30)
  const track=stream.getVideoTracks()[0]
  const chunks=[]
  let context,recorder,source,video,total=0,failed=false
  const visibility=()=>{if(document.hidden) failed=true}
  document.addEventListener('visibilitychange',visibility)
  try {
    if (sound) {
      context=new AudioContext()
      await context.resume()
      source=context.createBufferSource()
      try {source.buffer=await context.decodeAudioData(await sound.file.arrayBuffer())}
      catch {throw new Error('Cannot decode this audio. Choose a separate sound file or mute the export.')}
      const gain=context.createGain(),dest=context.createMediaStreamDestination()
      gain.gain.value=volume/100
      source.connect(gain).connect(dest)
      stream.addTrack(dest.stream.getAudioTracks()[0])
      source.playbackRate.value=sound.panel?.speed || 1
      source.loop=sound.panel?.loop || false
      source.loopStart=sound.panel?.start || 0
      source.loopEnd=sound.panel?.end || source.buffer.duration
      if(source.loopStart>=source.buffer.duration) throw new Error('The audio starts after the track ends.')
    }
    signal.throwIfAborted()
    recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:4000000})
    const ended=new Promise(resolve=>{
      recorder.onerror=()=>{failed=true;resolve()}
      recorder.onstop=resolve
      recorder.ondataavailable=e=>{total+=e.data.size;if(total<=limit) chunks.push(e.data)}
    })
    recorder.start(500)
    if (source) {
      const when=context.currentTime+(sound.panel?.offset || 0)
      if (source.loop) source.start(when,source.loopStart)
      else source.start(when,source.loopStart,Math.max(.001,source.loopEnd-source.loopStart))
    }
    const start=performance.now()
    for(let i=0;i<frames.length;i++) {
      signal.throwIfAborted()
      if (failed || total>limit || recorder.state!=='recording') break
      paint(canvas,s,assets,frames,i,matte)
      track.requestFrame?.()
      progress(i+1,frames.length,'Recording · keep this tab visible')
      await delay(Math.max(0,start+frames[i].start+frames[i].delay-performance.now()),signal)
    }
    // Include the hold time of the last frame in the recorded timestamps.
    if(!failed && total<=limit && recorder.state==='recording') {
      paint(canvas,s,assets,frames,frames.length-1,matte)
      track.requestFrame?.()
      await delay(50,signal)
    }
    if(recorder.state==='recording') recorder.stop()
    await ended
    signal.throwIfAborted()
    if (failed || !total) throw new Error('Recording was interrupted. Keep this tab open or use GIF.')
    if (total>limit) throw new Error('Video exceeds the size limit. Shorten the animation or raise the limit.')
    const blob=new Blob(chunks,{type:'video/'+type})
    const head=new DataView(await blob.slice(0,8).arrayBuffer())
    if(type==='mp4'?head.getUint32(4)!==0x66747970:head.getUint32(0)!==0x1a45dfa3) throw new Error('The browser returned a different video format.')
    video=await openVideo(blob,signal)
    if (video.videoWidth!==width || video.videoHeight!==height || Math.abs(video.duration-s.duration)>.45) throw new Error('The recorded dimensions or duration changed. Try a smaller video or GIF.')
    await seek(video,Math.max(0,video.duration-.15),signal)
    if(sound) {
      let audio
      try {audio=await context.decodeAudioData(await blob.arrayBuffer())}
      catch {throw new Error('Unable to verify the audio track. Try another format or mute the video.')}
      signal.throwIfAborted()
      if(Math.abs(audio.duration-video.duration)>.45) throw new Error('Audio and video lengths differ. Try another format or mute the video.')
    }
    return {blob,width,height}
  } finally {
    document.removeEventListener('visibilitychange',visibility)
    if (recorder && recorder.state!=='inactive') recorder.stop()
    stream.getTracks().forEach(t=>t.stop())
    context?.close()
    release(video)
    canvas.width=1
  }
}
