import {Input,ALL_FORMATS,BlobSource,AudioBufferSink} from '../../vendor/mediabunny-1.66.8/mediabunny.min.mjs'
import {decode} from '../audio/recording.js'
import {cutPoint,spokenRegions} from './model.mjs'

export async function inspect(file,signal) {
  if(!file.size) throw Error('This file is empty. Choose an audio or video recording.')
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  let silent=false
  try {
    const track=await input.getPrimaryAudioTrack()
    const video=await input.getPrimaryVideoTrack()
    if(!track && video) silent=true
    if(!track || !await track.canDecode()) throw Error()
    const first=await track.getFirstTimestamp()
    const origin=video?Math.min(first,await video.getFirstTimestamp()):first
    const duration=await track.computeDuration()-origin
    const rate=await track.getSampleRate()
    if(!Number.isFinite(duration) || duration<=0 || rate<8000 || rate>192000) throw Error()
    signal.throwIfAborted()
    return {file,video:!!video,duration,origin,rate,parts:()=>new AudioBufferSink(track).buffers(first),
      close:()=>input.dispose()}
  } catch {
    input.dispose()
    signal.throwIfAborted()
    if(silent) throw Error('This video has no audio track. Choose a video with speech.')
    // Native Web Audio can read some recordings even without WebCodecs.
    const buffer=await decode(file,signal)
    return {file,video:file.type.startsWith('video/'),duration:buffer.duration,origin:0,
      rate:buffer.sampleRate,parts:()=>[{buffer,timestamp:0}],close(){}}
  }
}

async function downsample(data,rate) {
  if(rate===16000) return data.slice()
  const context=new OfflineAudioContext(1,Math.max(1,Math.round(data.length*16000/rate)),16000)
  const source=context.createBufferSource()
  source.buffer=context.createBuffer(1,data.length,rate)
  source.buffer.copyToChannel(data,0)
  source.connect(context.destination)
  source.start()
  return (await context.startRendering()).getChannelData(0).slice()
}

// Keep only the current region of uncompressed mono sound in memory. Map each
// packet by its presentation time so gaps and delayed video audio stay in sync.
export async function* windows(media,signal) {
  const {rate,duration,origin}=media
  const samples=new Float32Array(28*rate)
  let start=0,used=0
  async function* take(count) {
    const regions=spokenRegions(samples.subarray(0,count),rate)
    for(const [from,to] of regions) {
      signal.throwIfAborted()
      const audio=await downsample(samples.subarray(from,to),rate)
      yield {offset:(start+from)/rate,duration:(to-from)/rate,audio}
    }
    signal.throwIfAborted()
    if(!regions.length) yield {offset:start/rate,duration:count/rate,audio:null}
    start+=count
    used-=count
    samples.copyWithin(0,count)
    samples.fill(0,used)
  }
  for await(const {buffer,timestamp} of media.parts()) {
    signal.throwIfAborted()
    if(buffer.sampleRate!==rate) throw Error('This recording changes sample rate. Convert it to WAV and try again.')
    const position=Math.round((timestamp-origin)*rate)
    if(position>=Math.ceil(duration*rate)) break
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
    let i=Math.max(0,start-position)
    while(i<buffer.length) {
      const index=position+i-start
      if(index>=samples.length) {
        used=samples.length
        yield* take(cutPoint(samples,rate))
        continue
      }
      const count=Math.min(buffer.length-i,samples.length-index)
      for(let j=0;j<count;j++) {
        let sum=0
        for(const c of channels) sum+=c[i+j]
        samples[index+j]=sum/channels.length
      }
      i+=count
      used=Math.max(used,index+count)
      if(used===samples.length) yield* take(cutPoint(samples,rate))
    }
  }
  const tail=Math.min(used,Math.ceil(duration*rate)-start)
  if(tail>0) yield* take(tail)
  if(!start) throw Error('No readable sound was found. Try another recording.')
}
