import {Input,ALL_FORMATS,BlobSource,AudioBufferSink} from '../../vendor/mediabunny-1.66.8/mediabunny.min.mjs'
import {rate,frames,parseTime,time} from '../audio/timeline.mjs'
import {decode} from '../audio/recording.js'
import {exportAudio,safeName} from '../audio/export.js'
import {names,stems} from './files.mjs'
import {separate} from './engine.js'
import {findPassages} from './spectrum.mjs'

export async function inspect(file,signal) {
  if(!file.size) throw Error('Choose a non-empty audio or video file.')
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)})
  try {
    const track=await input.getPrimaryAudioTrack()
    if(!track || !await track.canDecode()) throw Error()
    const origin=await track.getFirstTimestamp()
    const duration=await track.computeDuration()-origin
    if(!Number.isFinite(duration) || duration<.05) throw Error()
    signal.throwIfAborted()
    return {file,duration,origin,close:()=>input.dispose(),
      parts:(start,end)=>new AudioBufferSink(track).buffers(origin+start,origin+end)}
  } catch {
    input.dispose()
    signal.throwIfAborted()
    const buffer=await decode(file,signal)
    return {file,duration:buffer.duration,origin:0,close(){},parts:()=>[{buffer,timestamp:0}]}
  }
}

export function selection(from,to,duration) {
  const length=frames(duration)
  // The displayed end is rounded to milliseconds. Keep the final samples.
  const start=parseTime(from),end=to===time(length)?length:parseTime(to)
  if(start<0 || start>=end || end>length+frames(.001))
    throw Error('Keep the start and end inside the recording, with the start before the end.')
  return {start,end:Math.min(end,length)}
}

// Store float samples as immutable blobs. Preview and encoding read short ranges,
// so long recordings do not require all tracks in decoded audio buffers at once.
export async function split(media,plan,options) {
  const keys=options.four?stems:['vocals','instrumental']
  const tracks=keys.map(key=>({key,name:names[key],volume:1,muted:false,parts:[[],[]],peak:0,wave:new Float32Array(180)}))
  const backing=tracks.at(-1)
  backing.combined=new Float32Array(backing.wave.length)
  const width=(options.end-options.start)/180
  const evidence=[]
  for await(const {channels,offset,scores} of separate(media,plan,{...options,scan:true})) {
    evidence.push(...scores)
    for(const [i,track] of tracks.entries()) {
      for(const [c,pcm] of channels[i].entries()) {
        track.parts[c].push(new Blob([pcm]))
        for(let n=0;n<pcm.length;n++) {
          const value=Math.abs(pcm[n]),bar=Math.floor((offset+n)/width)
          if(value>track.wave[bar]) track.wave[bar]=value
          if(value>track.peak) track.peak=value
          if(track===backing) {
            // Reserve headroom for any accepted passage, and for the original mix.
            const sum=pcm[n]+channels[0][c][n]
            const combined=Math.abs(sum)
            if(combined>track.combined[bar]) track.combined[bar]=combined
            if(combined>track.peak) track.peak=combined
            if(options.four) track.peak=Math.max(track.peak,Math.abs(sum+channels[1][c][n]+channels[2][c][n]))
          }
        }
      }
    }
  }
  const output=tracks.map(({parts,...track})=>({...track,channels:parts.map(data=>new Blob(data))}))
  output.at(-1).vocals=output[0].channels
  return {tracks:output,suggestions:findPassages(evidence,options.end-options.start)}
}

// Read the unmodified tracks. Apply the same envelope in both directions so
// playback, individual saves, mixes and Audio Cutter all receive the same edit.
export async function samples(track,offset,count) {
  const read=channels=>Promise.all(channels.map(async blob=>
    new Float32Array(await blob.slice(offset*4,(offset+count)*4).arrayBuffer())))
  const audio=await read(track.channels)
  const ranges=track.moves?.filter(({start,end})=>start<offset+count && end>offset)
  if(!ranges?.length) return audio
  const voice=track.vocals?await read(track.vocals):audio
  const fade=frames(.02)
  for(const {start,end} of ranges) {
    for(let n=Math.max(start,offset);n<Math.min(end,offset+count);n++) {
      const i=n-offset
      const amount=Math.min(1,(n-start)/fade,(end-n)/fade)
      for(let c=0;c<2;c++) audio[c][i]+=(track.vocals?1:-1)*amount*voice[c][i]
    }
  }
  return audio
}

export function levels(tracks,solo,original) {
  return tracks.map((track,i)=>original?1:solo>=0?Number(i===solo):track.muted?0:track.volume)
}

export async function encode(tracks,length,gains,name,format,signal,progress) {
  if(!gains.some(Boolean)) throw Error('Unmute at least one track and raise its volume.')
  const read=async(offset,count)=>{
    const out=[new Float32Array(count),new Float32Array(count)]
    for(const [i,track] of tracks.entries()) {
      if(!gains[i]) continue
      signal.throwIfAborted()
      const pcm=await samples(track,offset,count)
      for(let c=0;c<2;c++) for(let n=0;n<count;n++) out[c][n]+=pcm[c][n]*gains[i]
    }
    return out
  }
  // One shared gain keeps individual exports in balance and unchanged parts
  // identical after cleanup. Check louder custom mixes for additional clipping.
  let peak=Math.max(1,...tracks.map(track=>track.peak))
  if(tracks.reduce((sum,t,i)=>sum+t.peak*gains[i],0)>peak) {
    for(let offset=0;offset<length;offset+=rate*4) {
      progress('Checking levels…',offset/length)
      const block=await read(offset,Math.min(rate*4,length-offset))
      for(const pcm of block) for(let n=0;n<pcm.length;n++) peak=Math.max(peak,Math.abs(pcm[n]))
    }
  }
  return exportAudio({name:safeName(name),read,mix:{channels:2,total:length,scale:1/peak},
    settings:{format,kbps:192}},signal,n=>progress('Encoding '+format.toUpperCase()+' · '+n+'%',n/100))
}

export function playback(update) {
  let context,id=0,nodes=[],gains=[],timer,t0,position=0
  const playing=()=>!!gains.length
  function stop() {
    // A stop can arrive before the first block is ready or during its lead-in.
    if(t0!==undefined) position=Math.max(position,Math.round((context.currentTime-t0)*rate))
    t0=undefined
    id++
    cancelAnimationFrame(timer)
    for(const node of nodes) {node.onended=null;node.stop();node.disconnect()}
    for(const gain of gains) gain.disconnect()
    gains=[];nodes=[]
    update(position,false)
  }
  function seek(n) {stop();position=n;update(n,false)}
  function adjust(values) {
    gains.forEach((node,i)=>node.gain.setTargetAtTime(values[i],context.currentTime,.01))
  }
  async function play(tracks,length,values) {
    if(playing()) stop()
    if(position>=length) position=0
    const token=++id
    context??=new AudioContext()
    await context.resume()
    if(id!==token) return
    gains=tracks.map((_,i)=>{
      const node=context.createGain()
      node.gain.value=values[i]
      node.connect(context.destination)
      return node
    })
    let next=position,loading=false
    async function schedule() {
      loading=true
      const count=Math.min(rate*5,length-next)
      const data=await Promise.all(tracks.map(t=>samples(t,next,count)))
      if(id!==token) return
      if(next===position) t0=context.currentTime+.05-position/rate
      const when=t0+next/rate
      for(const [i,channels] of data.entries()) {
        const node=context.createBufferSource()
        node.buffer=context.createBuffer(2,count,rate)
        channels.forEach((pcm,c)=>node.buffer.copyToChannel(pcm,c))
        node.connect(gains[i])
        nodes.push(node)
        node.onended=()=>{node.disconnect();nodes=nodes.filter(n=>n!==node)}
        node.start(when)
      }
      next+=count
      loading=false
    }
    await schedule()
    if(id!==token) return
    function tick() {
      if(token!==id) return
      const at=Math.max(position,Math.floor((context.currentTime-t0)*rate))
      if(at>=length) {seek(0);return}
      update(at,true)
      if(!loading && next<length && next-at<rate*2) schedule().catch(()=>{if(token===id) stop()})
      timer=requestAnimationFrame(tick)
    }
    tick()
  }
  return {stop,seek,play,playing,adjust,close(){stop();context?.close().catch(()=>{});context=null}}
}
