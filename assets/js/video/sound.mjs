import {clamp,round,timeline,length,minClip} from './model.mjs'

function energy(buffer,start,count) {
  let sum=0,n=0
  for(let ch=0;ch<buffer.numberOfChannels;ch++) {
    const data=buffer.getChannelData(ch)
    for(let i=start;i<Math.min(data.length,start+count);i+=4) {sum+=data[i]*data[i];n++}
  }
  return Math.sqrt(sum/Math.max(1,n))
}

// Find a repeating pulse in increases in volume, then its phase. This is a
// timing suggestion. Low-confidence input keeps a steady editable tempo.
export function detectTempo(buffer,offset=0) {
  const step=Math.round(buffer.sampleRate/100),peaks=[]
  let last=0,power=0
  for(let pos=Math.floor(offset*buffer.sampleRate);pos<buffer.length && peaks.length<3000;pos+=step) {
    const value=energy(buffer,pos,step)
    const delta=Math.max(0,value-last)
    peaks.push(delta)
    power+=delta*delta
    last=value
  }
  if(peaks.length<180 || power<.001) return null
  let best=0,period=50
  for(let lag=33;lag<=92;lag++) {
    let sum=0
    for(let i=lag;i<peaks.length;i++) sum+=peaks[i]*peaks[i-lag]
    if(sum>best) {best=sum;period=lag}
  }
  if(best/power<.12) return null
  const bins=new Float32Array(period)
  peaks.forEach((v,i)=>bins[i%period]+=v)
  return {bpm:Math.round(6000/period),phase:bins.indexOf(Math.max(...bins))/100}
}

export function trimPauses(c,buffer,threshold,gap,pad) {
  const result=[],rate=buffer.sampleRate,step=Math.round(rate*.02)
  let from=0,silent=null
  const add=to=>{
    if(to-from>=minClip) result.push({...c,start:round(c.start+from),duration:round(to-from),locked:true})
  }
  for(let i=0;i*step/rate<c.duration;i++) {
    const time=i*step/rate
    if(energy(buffer,Math.floor(c.start*rate)+i*step,step)<10**(threshold/20)) {
      silent??=time
    } else if(silent!==null) {
      if(time-silent>=gap && time-silent>2*pad) {
        if(silent>from) add(silent+pad)
        from=time-pad
      }
      silent=null
    }
  }
  add(silent!==null && c.duration-silent>=gap?Math.min(c.duration,silent+pad):c.duration)
  return result
}

function source(ctx,buffer,at,start,duration,gain) {
  const clip=ctx.createBufferSource(),level=ctx.createGain()
  clip.buffer=buffer
  clip.connect(level).connect(ctx.destination)
  level.gain.value=gain
  clip.start(at,start,duration)
  return level.gain
}
export async function mix(state,assets,signal,rate=48000) {
  const {style,song,clips}=state,total=length(clips)
  const parts=timeline(clips).filter(c=>!c.muted && style.original && assets.get(c.id).sound)
  const music=song && style.music>0
  if(!parts.length && !music) return null
  const context=new OfflineAudioContext(2,Math.ceil(total*rate),rate)
  for(const c of parts) {
    const gain=style.original/100
    const env=source(context,assets.get(c.id).sound,c.at,c.start,c.duration,gain)
    env.setValueAtTime(0,c.at)
    env.linearRampToValueAtTime(gain,c.at+.005)
    env.setValueAtTime(gain,c.end-.005)
    env.linearRampToValueAtTime(0,c.end)
  }
  if(music) {
    const base=style.music/100,buffer=song.buffer
    const env=source(context,buffer,0,style.offset,total,base)
    const end=Math.min(total,buffer.duration-style.offset)
    if(style.duck) {
      let active=false
      for(let pos=0;pos<end;pos+=.05) {
        const c=parts.find(v=>v.at<=pos && pos<v.end)
        let audible=false
        if(c) {
          const audio=assets.get(c.id).sound
          audible=energy(audio,Math.round((c.start+pos-c.at)*audio.sampleRate),audio.sampleRate*.05)>.025
        }
        if(active!==audible) env.setTargetAtTime(base*(audible?.25:1),pos,audible?.03:.25)
        active=audible
      }
    }
    env.setTargetAtTime(0,Math.max(0,end-.25),.055)
  }
  signal.throwIfAborted()
  const output=await context.startRendering()
  signal.throwIfAborted()
  let peak=1
  for(let ch=0;ch<2;ch++) {
    const samples=output.getChannelData(ch)
    for(let i=0;i<samples.length;i++) peak=Math.max(peak,Math.abs(samples[i]))
  }
  if(peak>1) for(let ch=0;ch<2;ch++) {
    const samples=output.getChannelData(ch)
    for(let i=0;i<samples.length;i++) samples[i]=clamp(samples[i]/peak,-1,1)
  }
  return output
}
