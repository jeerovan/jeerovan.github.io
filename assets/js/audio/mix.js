import {length,fades,gain} from './timeline.mjs'

export const endOf=track=>track.start+length(track.state.clips)
export const audible=track=>!track.muted && track.volume>0

// Place edited clips in project time. No copies of the original audio are
// retained here, and silence between tracks does not need an audio buffer.
export function mixPlan(tracks) {
  const parts=[]
  let channels=1,total=0
  const included=tracks.filter(audible)
  if(!included.length) throw Error('Unmute a track and raise its volume to hear it in the mix.')
  for(const track of included) {
    const {buffer,volume}=track
    channels=Math.max(channels,buffer.numberOfChannels)
    let at=track.start
    for(const {start,end} of track.state.clips) {
      const size=end-start
      parts.push({buffer,at,start,size,volume,envelope:fades(size,track)})
      at+=size
    }
    total=Math.max(total,at)
  }
  return {included,parts,channels,total,scale:1}
}

export function mixBlock(plan,offset,count) {
  const output=Array.from({length:plan.channels},()=>new Float32Array(count))
  for(const {buffer,at,start,size,volume,envelope} of plan.parts) {
    const first=Math.max(offset,at),last=Math.min(offset+count,at+size)
    if(first>=last) continue
    for(let ch=0;ch<plan.channels;ch++) {
      // Centre mono sources in a stereo mix.
      const input=buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1))
      const out=output[ch]
      for(let i=first;i<last;i++) {
        out[i-offset]+=input[start+i-at]*volume*gain(i-at,size,envelope)
      }
    }
  }
  return output
}

// One constant adjustment for the entire recording preserves relative levels
// and avoids clipping without making quieter passages louder.
export async function balance(plan,signal,progress) {
  if(plan.included.reduce((sum,track)=>sum+track.volume*track.peak,0)<=1) return
  let peak=1,last=performance.now()
  for(let i=0;i<plan.total;i+=65536) {
    signal.throwIfAborted()
    const block=mixBlock(plan,i,Math.min(65536,plan.total-i))
    for(const channel of block) for(let n=0;n<channel.length;n++) peak=Math.max(peak,Math.abs(channel[n]))
    if(performance.now()-last>32) {
      progress(Math.floor(i*100/plan.total))
      await new Promise(resolve=>setTimeout(resolve,0))
      last=performance.now()
    }
  }
  plan.scale=1/peak
}
