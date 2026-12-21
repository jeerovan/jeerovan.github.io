import {rate} from '../noise/model.mjs'

// 20 ms per peak. Keep quiet runs intact across the 10 second reads.
export async function analyze(pcm,signal) {
  const span=rate/50,peaks=[],gaps=[]
  let quiet
  for(let start=0;start<pcm.size/2;start+=10*rate) {
    signal.throwIfAborted()
    const block=new Int16Array(await pcm.slice(2*start,2*(start+10*rate)).arrayBuffer())
    for(let i=0;i<block.length;i+=span) {
      const end=Math.min(block.length,i+span)
      let peak=0,power=0
      for(let k=i;k<end;k++) {
        peak=Math.max(peak,Math.abs(block[k]))
        power+=block[k]*block[k]
      }
      peaks.push(peak)
      if(power<(end-i)*200**2) quiet??=start+i
      else if(quiet!==undefined) {
        gaps.push({start:quiet,end:start+i})
        quiet=undefined
      }
    }
  }
  if(quiet!==undefined) gaps.push({start:quiet,end:pcm.size/2})
  return {peaks,gaps}
}

// Store bookmarks in original samples, even when listening to shortened audio.
export function project(sample,cuts) {
  let offset=0
  for(const {start,end} of cuts) {
    if(sample<start) break
    offset+=Math.min(end,sample)-start
  }
  return sample-offset
}

export function originalPosition(sample,cuts) {
  for(const {start,end} of cuts) {
    if(sample<start) break
    sample+=end-start
  }
  return sample
}

export function waveform(canvas,peaks,progress,markers=[]) {
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,w,h)
  const step=8,count=w/step
  for(let i=0;i<count;i++) {
    const from=Math.floor(peaks.length*i/count),to=Math.ceil(peaks.length*(i+1)/count)
    let peak=0
    for(let n=from;n<to;n++) peak=Math.max(peak,peaks[n])
    const size=Math.max(3,Math.sqrt(peak/32768)*(h-12))
    ctx.fillStyle=peak>=32760?'#963b31':i/count<=progress?'#205448':'#859986'
    ctx.fillRect(step*i,(h-size)/2,5,size)
  }
  ctx.fillStyle='#963b31'
  for(const at of markers) ctx.fillRect(at*(w-3),0,3,h)
  if(progress<1) {
    ctx.fillStyle='#153d34'
    ctx.fillRect(progress*w,0,3,h)
  }
}
