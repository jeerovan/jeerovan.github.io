import {inspect as inspectAudio} from '../separation/audio.js'
import {inspect as inspectVideo,mix,combine} from '../dubbing/media.js'
import {windowSamples} from '../audio/window.js'
import {waveHeader} from '../audio/wave.mjs'
import {exportAudio,safeName} from '../audio/export.js'
import {withWorker} from '../shared/local.js'
import {compact,rate} from './model.mjs'

export const files=[['runtime',4827304,'e6958293a0118bf9860cb2753332f7562531cc987c914552c426cd7d7180a63e',
  'https://cdn.jsdelivr.net/npm/@shiguredo/rnnoise-wasm@2025.1.5/dist/rnnoise.js']]

export async function inspect(file,signal) {
  let video
  if(file.type.startsWith('video/') || /\.(mp4|webm|mkv|m4v|mov)$/i.test(file.name)) {
    try {video=await inspectVideo(file,signal)} catch {signal.throwIfAborted()}
  }
  if(video && !video.rate) {
    video.close()
    throw Error('This video has no readable audio track.')
  }
  const media=video || await inspectAudio(file,signal)
  if(media.duration>5400) {media.close();throw Error('Choose a recording up to 90 minutes long.')}
  media.label=safeName(file.name.replace(/\.[^.]+$/,'')).slice(0,60)+'-enhanced'
  return media
}

async function readBlock(media,pos,end,total,signal) {
  if(media.pcm) return samples(media.pcm,pos,end-pos)
  // Include the packet crossing either boundary, even on a seek into AAC.
  const first=Math.max(0,pos-4800)
  const [window]=await windowSamples(media,first,Math.min(total,end+4800),signal,rate,1)
  return window.subarray(pos-first,end-first)
}

export async function enhance(media,settings,{runtime},signal,report) {
  const total=Math.round(media.duration*rate),chunks=[],gaps=[]
  await withWorker(new URL('./worker.js',import.meta.url),signal,async send=>{
    report('Starting RNNoise…')
    await send({runtime,settings},[runtime])
    for(let pos=0;pos<total;pos+=rate*10) {
      const end=Math.min(pos+rate*10,total)
      const input=await readBlock(media,pos,end,total,signal)
      const result=await send({pcm:input,last:end===total},[input.buffer])
      chunks.push(new Blob([result.pcm]))
      gaps.push(...result.gaps)
      report('Cleaning voice · '+Math.round(100*end/total)+'%',end/total)
    }
  })
  signal.throwIfAborted()
  const pcm=new Blob(chunks)
  if(pcm.size!==total*2) throw Error('The audio duration changed unexpectedly.')
  return {pcm,gaps}
}

export async function audioFile(media,result,shorten) {
  const pcm=shorten?await compact(result.pcm,result.gaps):result.pcm
  const file=new File([waveHeader(pcm.size/2,1,rate),pcm],media.label+'.wav',{type:'audio/wav'})
  return {file,pcm,duration:pcm.size/2/rate}
}

async function samples(pcm,start,count) {
  const bytes=await pcm.slice(start*2,(start+count)*2).arrayBuffer()
  return Float32Array.from(new Int16Array(bytes),value=>value/32768)
}
export function mp3(media,pcm,signal,report,kbps=128) {
  return exportAudio({name:media.label,settings:{format:'mp3',kbps,sampleRate:rate},
    mix:{channels:1,total:pcm.size/2,scale:1},read:async(start,count)=>[await samples(pcm,start,count)]},
    signal,n=>report('Encoding MP3 · '+n+'%',n/100))
}
async function* stereo(pcm,signal) {
  for(let start=0;start<pcm.size/2;start+=rate*2) {
    signal.throwIfAborted()
    const data=await samples(pcm,start,rate*2)
    const buffer=new AudioBuffer({numberOfChannels:2,sampleRate:rate,length:data.length})
    for(let c=0;c<2;c++) buffer.copyToChannel(data,c)
    yield buffer
  }
}
export async function videoFile(media,pcm,signal,report) {
  const task={media,signal,report}
  const sound=await mix(task,stereo(pcm,signal))
  const result=await combine(task,sound)
  return {...result,name:media.label+(media.webm?'.webm':'.mp4')}
}
