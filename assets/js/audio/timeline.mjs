// All ranges use integer sample frames. The end belongs to the next clip.
export const rate=44100
export const maxClips=100
export const frames=seconds=>Math.round(seconds*rate)
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
export const length=clips=>clips.reduce((sum,c)=>sum+c.end-c.start,0)
const two=n=>String(n).padStart(2,'0')
export function time(frame) {
  const ms=Math.round(frame*1000/rate)
  return two(Math.floor(ms/60000))+':'+two(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
}
export function parseTime(text) {
  const parts=text.trim().split(':')
  if(parts.length>3 || !/^\d+(?:\.\d{1,3})?$/.test(parts.at(-1)) ||
    parts.slice(0,-1).some(v=>!/^\d+$/.test(v)) || parts.slice(1).some(v=>+v>=60))
    throw Error('Enter seconds or a time such as 01:23.450.')
  return frames(parts.reduce((total,x)=>total*60+Number(x),0))
}
export function range(clips,from,to) {
  const out=[]
  let offset=0
  for(const clip of clips) {
    const start=Math.max(clip.start,clip.start+from-offset)
    const end=Math.min(clip.end,clip.start+to-offset)
    if(end>start) out.push({...clip,start,end})
    offset+=clip.end-clip.start
    if(offset>=to) break
  }
  return out
}
export function split(clips,at) {
  let offset=0
  return clips.flatMap(clip=>{
    const cut=clip.start+at-offset
    offset+=clip.end-clip.start
    return cut>clip.start && cut<clip.end?
      [{...clip,end:cut},{...clip,start:cut,name:(clip.name.slice(0,54)+' (2)')}]:[clip]
  })
}
export function divide(clips,interval) {
  if(!Number.isSafeInteger(interval) || interval<=0) throw Error('Choose a positive split interval.')
  if(Math.ceil(length(clips)/interval)>maxClips) throw Error('Choose a longer interval for up to '+maxClips+' clips.')
  const out=[]
  let offset=0
  for(const clip of clips) {
    for(let start=clip.start;start<clip.end;) {
      const end=Math.min(clip.end,start+interval-offset%interval)
      out.push({start,end,name:'Clip '+(out.length+1)})
      offset+=end-start
      start=end
    }
  }
  return out
}
export function checkClips(clips) {
  if(!clips.length) throw Error('Keep some audio in the edit.')
  if(clips.length>maxClips) throw Error('Use up to '+maxClips+' clips per edit.')
  if(clips.some(c=>c.end-c.start<frames(.01))) throw Error('Keep each clip at least 10 ms long.')
  return clips
}

// Choose a nearby sign change on the first channel, preferring low amplitude
// across both channels. Do not move an existing join or cross it.
export function snap(buffer,clips,position) {
  let offset=0
  for(const clip of clips) {
    const size=clip.end-clip.start
    if(position>offset && position<offset+size) {
      const mid=position-offset+clip.start,window=frames(.005)
      const a=buffer.getChannelData(0),b=buffer.numberOfChannels===2?buffer.getChannelData(1):a
      let best=mid,score=Infinity
      for(let i=Math.max(clip.start+1,mid-window);i<=Math.min(mid+window,clip.end-1);i++) {
        if(a[i-1]*a[i]>0) continue
        const weight=Math.abs(i-mid)/window+Math.abs(a[i])+Math.abs(b[i])
        if(weight<score) {score=weight;best=i}
      }
      return position+best-mid
    }
    offset+=size
  }
  return position
}

export function fades(size,settings) {
  const up=frames(settings.fadeIn/1000),down=frames(settings.fadeOut/1000)
  const scale=Math.min(1,(size-1)/Math.max(1,up+down))
  return [Math.floor(up*scale),Math.floor(down*scale)]
}
export function gain(i,size,[up,down]) {
  if(i<up) return i/up
  if(i>=size-down) return (size-1-i)/down
  return 1
}
