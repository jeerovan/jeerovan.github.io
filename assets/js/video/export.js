import {Input,BlobSource,MP4,Output,Mp4OutputFormat,BufferTarget,CanvasSource,CanvasSink,
  AudioBufferSource,canEncodeVideo,canEncodeAudio} from '../../vendor/mediabunny-1.66.8/mediabunny.min.mjs'
import {audioRate,videoRate} from './compression.mjs'

export const fps=30
export async function compatibility(width,height,audio,bitrate=videoRate(width,height)) {
  if(!window.isSecureContext) return 'Open this tool over HTTPS or localhost to create videos.'
  if(!window.VideoEncoder || !await canEncodeVideo('avc',{width,height,bitrate,frameRate:fps}))
    return 'This browser cannot encode H.264 at this size. Try a smaller size or another device.'
  if(audio && (!window.AudioEncoder || !await canEncodeAudio('aac',{sampleRate:48000,numberOfChannels:2,bitrate:audioRate})))
    return 'This browser cannot encode AAC. Choose silent output or try another device.'
  return ''
}

// Inspect the finalized container, including actual samples near both ends.
export async function verify(blob,{width,height,duration,audio},signal) {
  const input=new Input({source:new BlobSource(blob),formats:[MP4]})
  try {
    const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack()
    if(!v || !!a!==!!audio || await v.getDisplayWidth()!==width || await v.getDisplayHeight()!==height)
      throw Error('The saved video does not match the selected tracks or size.')
    for(const track of [v,a].filter(Boolean)) {
      signal.throwIfAborted()
      const end=await track.computeDuration()
      if(Math.abs(end-duration)>.125) throw Error('The saved track length changed. Try a shorter edit.')
    }
    const sink=new CanvasSink(v,{width:120,poolSize:1})
    for(const time of [0,Math.max(0,duration-1/fps)]) {
      signal.throwIfAborted()
      const frame=await sink.getCanvas(time)
      if(!frame || Math.abs(frame.timestamp-time)>.1) throw Error('Could not verify the first and last frames.')
    }
  } finally {input.dispose()}
}

function audioBlock(source,start,stop) {
  const block=new AudioBuffer({numberOfChannels:2,length:stop-start,sampleRate:48000})
  for(let ch=0;ch<2;ch++) block.copyToChannel(source.getChannelData(ch).subarray(start,stop),ch)
  return block
}

// Render one frame at a time, awaiting the encoder before advancing. Keep audio
// within half a second of the current frame instead of queuing an entire track.
export async function encode({width,height,duration,draw,audio,bitrate=videoRate(width,height)},signal,progress=()=>{}) {
  const problem=await compatibility(width,height,!!audio,bitrate)
  if(problem) throw Error(problem)
  signal.throwIfAborted()
  const count=Math.round(duration*fps)
  if(!Number.isFinite(count) || count<1 || count>fps*120) throw Error('Choose a duration between one frame and two minutes.')
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d',{alpha:false})
  const target=new BufferTarget()
  const out=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target})
  const video=new CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:1})
  out.addVideoTrack(video,{frameRate:fps})
  const sound=audio?new AudioBufferSource({codec:'aac',bitrate:audioRate}):null
  if(sound) out.addAudioTrack(sound)
  let samples=0
  try {
    await out.start()
    for(let i=0;i<count;i++) {
      signal.throwIfAborted()
      await draw(ctx,i/fps,i)
      signal.throwIfAborted()
      await video.add(i/fps,1/fps)
      if(sound && ((i+1)%15===0 || i+1===count)) {
        const stop=(i+1)*48000/fps
        await sound.add(audioBlock(audio,samples,stop))
        samples=stop
      }
      if(i%6===0) {
        progress(i/count)
        await new Promise(resolve=>setTimeout(resolve,0))
      }
    }
    video.close()
    sound?.close()
    signal.throwIfAborted()
    await out.finalize()
    signal.throwIfAborted()
    const blob=new Blob([target.buffer],{type:'video/mp4'})
    await verify(blob,{width,height,duration:count/fps,audio},signal)
    signal.throwIfAborted()
    progress(1)
    return blob
  } finally {
    if(out.state==='started') await out.cancel().catch(()=>{})
    canvas.width=canvas.height=1
  }
}
