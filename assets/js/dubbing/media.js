import {Input,ALL_FORMATS,BlobSource,AudioBufferSink,AudioBufferSource,canEncodeAudio,
  EncodedPacketSink,EncodedVideoPacketSource,EncodedAudioPacketSource,Output,Mp4OutputFormat,
  WebMOutputFormat,BufferTarget,StreamTarget} from '../../vendor/mediabunny-1.66.8/mediabunny.min.mjs'
import {round} from '../video/model.mjs'
import {checkDuration} from './model.mjs'
import {readSamples} from './stages.js'
import {separate} from '../separation/engine.js'
import {rate} from '../audio/timeline.mjs'

const inputFor=file=>new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
const hz=48000
const codecSettings={numberOfChannels:2,sampleRate:hz,bitrate:128000}
const format=media=>media.webm?new WebMOutputFormat():new Mp4OutputFormat({fastStart:false})

export async function inspect(file,signal) {
  if(!file.size) throw Error('This file is empty. Choose a video.')
  const input=inputFor(file)
  try {
    const video=await input.getPrimaryVideoTrack()
    if(!video) throw Error('Choose a video file. Try an H.264 MP4.')
    const start=await video.getFirstTimestamp()
    const audio=await input.getPrimaryAudioTrack()
    const first=audio?await audio.getFirstTimestamp():start
    const origin=Math.min(first,start)
    const duration=round(checkDuration(await video.computeDuration()-origin))
    const codec=await video.getCodec()
    const webm=['vp8','vp9','av1'].includes(codec) && !/\.mp4$/i.test(file.name)
    const sound=webm?'opus':'aac'
    const rate=audio && await audio.canDecode()?await audio.getSampleRate():0
    const rotation=await video.getRotation()
    const supported=await canEncodeAudio(sound,codecSettings).catch(()=>false)
    const width=await video.getDisplayWidth(),height=await video.getDisplayHeight()
    signal.throwIfAborted()
    return {file,video,origin,duration,codec,webm,sound,rate,rotation,width,height,supported,
      copy:format({webm}).getSupportedVideoCodecs().includes(codec) && !(webm && rotation),
      parts:(offset=0,end=duration)=>first>=origin+end?[].values():
        new AudioBufferSink(audio).buffers(Math.max(first,origin+offset),origin+end),close:()=>input.dispose()}
  } catch(error) {input.dispose();throw error}
}

async function* background({media,plan,signal,report}) {
  for await(const {channels,length,offset} of separate(media,plan,{signal,report})) {
    const buffer=new AudioBuffer({length,sampleRate:rate,numberOfChannels:2})
    channels[1].forEach((pcm,i)=>buffer.copyToChannel(pcm,i))
    yield {buffer,timestamp:media.origin+offset/rate}
  }
}

// Mix at presentation timestamps. Keep only a single source packet and the
// active lines in memory, including when there are long stretches of silence.
async function* blocks(task) {
  const {media,state,signal,plan}=task
  const lines=state.rows.slice().sort((a,b)=>a.start-b.start)
  const original=plan?background(task):state.level && media.rate?media.parts():null
  let packet=original?(await original.next()).value:null
  const active=new Map()
  const frames=Math.round(media.duration*hz)
  let index=0
  try {
    for(let base=0;base<frames;base+=hz*2) {
      signal.throwIfAborted()
      const length=Math.min(hz*2,frames-base)
      const buffer=new AudioBuffer({length,sampleRate:hz,numberOfChannels:2})
      const left=buffer.getChannelData(0),right=buffer.getChannelData(1)
      while(packet) {
        const data=packet.buffer
        const start=Math.round((packet.timestamp-media.origin)*hz)
        const end=start+Math.round(data.duration*hz)
        if(start>=base+length) break
        const a=data.getChannelData(0),b=data.numberOfChannels>1?data.getChannelData(1):a
        for(let n=Math.max(base,start);n<Math.min(base+length,end);n++) {
          const pos=(n-start)*data.sampleRate/hz,k=Math.min(a.length-1,Math.floor(pos))
          left[n-base]=(a[k]+((a[k+1]??a[k])-a[k])*(pos-k))*state.level/100
          right[n-base]=(b[k]+((b[k+1]??b[k])-b[k])*(pos-k))*state.level/100
        }
        if(end>base+length) break
        packet=(await original.next()).value
      }
      while(index<lines.length && lines[index].start*hz<base+length) {
        const row=lines[index++]
        active.set(row,await readSamples(row.clip))
      }
      for(const [row,samples] of active) {
        const start=Math.round(row.start*hz)
        const end=start+Math.round(samples.length*hz/row.clip.rate)
        for(let n=Math.max(base,start);n<Math.min(base+length,end);n++) {
          const pos=(n-start)*row.clip.rate/hz,k=Math.floor(pos)
          const value=(samples[k]+((samples[k+1]??samples[k])-samples[k])*(pos-k))/32768
          left[n-base]+=value
          right[n-base]+=value
        }
        if(end<=base+length) active.delete(row)
      }
      for(let i=0;i<length;i++) {
        left[i]=Math.max(-1,Math.min(1,left[i]))
        right[i]=Math.max(-1,Math.min(1,right[i]))
      }
      yield buffer
    }
  } finally {await original?.return?.()}
}

export async function mix(task,stream=blocks(task)) {
  const {media,signal,report}=task
  const target=new BufferTarget()
  const out=new Output({format:format(media),target})
  const track=new AudioBufferSource({codec:media.sound,bitrate:codecSettings.bitrate})
  out.addAudioTrack(track)
  await out.start()
  let seconds=0
  try {
    for await(const buffer of stream) {
      signal.throwIfAborted()
      await track.add(buffer)
      seconds+=buffer.duration
      report('Mixing audio…',seconds/media.duration)
    }
    signal.throwIfAborted()
    await out.finalize()
    return {blob:new Blob([target.buffer],{type:media.webm?'audio/webm':'audio/mp4'}),name:'Dub.'+(media.webm?'webm':'m4a')}
  } catch(error) {await out.cancel().catch(()=>{});throw error}
}

async function destination(media,bytes) {
  if(bytes<=64*1024*1024) {
    const target=new BufferTarget()
    return {target,finish:()=>new Blob([target.buffer],{type:media.webm?'video/webm':'video/mp4'}),release(){}}
  }
  const folder=await navigator.storage?.getDirectory?.()
  if(!folder) throw Error('This browser cannot stream a large export to local storage. Save the audio and subtitles or use desktop Edge.')
  const name='jeerovan-dub-'+crypto.randomUUID()+'.'+(media.webm?'webm':'mp4')
  const file=await folder.getFileHandle(name,{create:true})
  const release=()=>folder.removeEntry(name).catch(()=>{})
  try {
    const stream=await file.createWritable()
    return {target:new StreamTarget(stream,{chunked:true}),finish:()=>file.getFile(),release}
  } catch(error) {await release();throw error}
}

async function copy(track,source,offset,signal,progress) {
  const decoderConfig=await track.getDecoderConfig()
  let first=true
  for await(const packet of new EncodedPacketSink(track).packets()) {
    signal.throwIfAborted()
    await source.add(offset?packet.clone({timestamp:packet.timestamp-offset}):packet,first?{decoderConfig}:undefined)
    first=false
    if(progress && packet.type==='key') progress(packet.timestamp-offset)
  }
  source.close()
}

async function verify(blob,media) {
  const input=inputFor(blob)
  try {
    const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack()
    if(!video || !audio || await video.getDisplayWidth()!==media.width || await video.getDisplayHeight()!==media.height ||
      Math.abs(await video.computeDuration()-media.duration)>.125 || Math.abs(await audio.computeDuration()-media.duration)>.125)
      throw Error('Could not verify the exported video size or track lengths. Save the audio and subtitles separately.')
  } finally {input.dispose()}
}

// Remux compressed tracks rather than rendering a 90-minute canvas timeline.
export async function combine({media,signal,report},sound) {
  const input=inputFor(sound.blob)
  let dest,out
  try {
    dest=await destination(media,media.file.size+sound.blob.size)
    out=new Output({format:format(media),target:dest.target})
    const video=new EncodedVideoPacketSource(media.codec)
    const audio=new EncodedAudioPacketSource(media.sound)
    out.addVideoTrack(video,{rotation:media.rotation})
    out.addAudioTrack(audio)
    const track=await input.getPrimaryAudioTrack()
    await out.start()
    await Promise.all([copy(media.video,video,media.origin,signal,t=>report('Copying video…',t/media.duration)),
      copy(track,audio,0,signal)])
    signal.throwIfAborted()
    await out.finalize()
    const blob=await dest.finish()
    await verify(blob,media)
    signal.throwIfAborted()
    return {blob,name:'Dubbed.'+(media.webm?'webm':'mp4'),release:dest.release}
  } catch(error) {
    await out?.cancel().catch(()=>{})
    await dest?.release()
    throw error
  } finally {input.dispose()}
}
