export const rate=48000
const size=480,delay=2

// RNNoise 2025.1.5 returns audio two 10 ms frames behind its input. Retain
// the dry samples across chunks and flush exactly two frames at the end.
export function processor(state,{strength,room,balance}) {
  const pending=[],frame=new Float32Array(size)
  let position=0,quiet=null,envelope=0,level=1,tail=1,hold=0
  return (input,last)=>{
    const pcm=new Int16Array(Math.max(0,input.length+pending.length*size-(last?0:delay*size)))
    const gaps=[]
    let written=0
    for(let i=0;i<input.length+(last?delay*size:0);i+=size) {
      const dry=input.slice(i,i+size)
      pending.push(dry)
      frame.fill(0)
      for(let n=0;n<dry.length;n++) frame[n]=dry[n]*32768
      const voice=state.processFrame(frame)
      if(pending.length<=delay) continue
      const source=pending.shift()
      let power=0
      for(let n=0;n<source.length;n++) power+=(frame[n]/32768)**2
      const rms=Math.sqrt(power/source.length)
      if(voice>.45 || rms>.025) hold=14
      else if(hold) hold--
      // Fade low-level room tails gradually. Keep speech attacks intact.
      tail+=((hold?1:.22)-tail)*(hold ? .85 : .12)
      envelope+=(rms-envelope)*(rms>envelope ? .22 : .008)
      if(balance && hold) {
        const target=Math.min(4,Math.max(.45,.12/Math.max(envelope,.01)))
        level+=(target-level)*(target<level ? .25 : .012)
      }
      if(!hold && rms<.006 && voice<.25) quiet??=position
      else if(quiet!==null) {gaps.push({start:quiet,end:position});quiet=null}
      for(let n=0;n<source.length;n++) {
        const mixed=source[n]*(1-strength)+frame[n]/32768*strength
        const v=mixed*level*(room?tail:1)
        const limited=Math.abs(v)>.9 && balance?Math.sign(v)*(.9+.1*Math.tanh((Math.abs(v)-.9)*10)):v
        pcm[written++]=Math.max(-32768,Math.min(32767,Math.round(limited*32768)))
      }
      position+=source.length
    }
    if(last && quiet!==null) gaps.push({start:quiet,end:position})
    return {pcm,gaps}
  }
}

// Retain 200 ms at both sides of pauses longer than one second.
export const pauseCuts=gaps=>gaps.filter(g=>g.end-g.start>rate)
  .map(g=>({start:g.start+9600,end:g.end-9600}))

export async function compact(blob,gaps) {
  const parts=[]
  let first=0
  for(const {start,end} of pauseCuts(gaps)) {
    parts.push(blob.slice(first,start*2))
    first=end*2
  }
  parts.push(blob.slice(first))
  return new Blob(parts)
}
