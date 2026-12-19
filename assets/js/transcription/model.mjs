import {round,subtitles} from '../video/model.mjs'

// Language tokens in the pinned Whisper Tiny generation_config.json.
export const languages='af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu haw ha he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh'.split(' ')

export function clock(seconds) {
  const t=Math.floor(seconds)
  const pad=n=>String(n).padStart(2,'0')
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(pad).join(':')
}

// Segment timestamps are relative to the current window. Whisper can leave the
// last one open, particularly when speech continues across a window boundary.
export function segments(chunks,offset,duration) {
  const list=[]
  for(const [i,chunk] of chunks.entries()) {
    const text=chunk.text?.trim().replace(/\s+/g,' ')
    if(!text) continue
    const [a,b]=chunk.timestamp || []
    const start=Math.max(list.at(-1)?.end || round(offset),round(offset+(a??0)))
    const end=round(offset+Math.min(duration,b??chunks[i+1]?.timestamp?.[0]??duration))
    if(Number.isFinite(start+end) && end>start) list.push({start,end,text,speaker:''})
  }
  return list
}

export function transcript(rows,format) {
  const lines=rows.filter(row=>row.text.trim()).map(row=>{
    const speaker=row.speaker?.trim()
    const text=(speaker?speaker+': ':'')+row.text.trim()
    return {...row,text}
  })
  if(!lines.length) return ''
  if(format==='srt' || format==='vtt') return subtitles(lines,Infinity,format)
  return lines.map(row=>(format==='timed'?'['+clock(row.start)+'] ':'')+row.text).join('\n')
}

// Choose the quietest 100 ms late in the window. Prefer the later gap on ties.
export function cutPoint(data,rate) {
  const size=Math.round(rate/10)
  let best=Infinity,cut=26*rate
  for(let from=20*rate;from+size<=27*rate;from+=size) {
    let power=0
    for(let i=from;i<from+size;i++) power+=data[i]*data[i]
    if(power<=best) {best=power;cut=from+Math.floor(size/2)}
  }
  return cut
}

// Whisper sometimes assigns speech after long silence to the start of its
// input. Keep a short lead-in and keep each region's original sample offset.
export function spokenRegions(samples,rate) {
  const regions=[]
  const pad=Math.round(rate*.2)
  let first,last,active=0
  function flush() {
    if(active>=rate*.025) regions.push([Math.max(0,first-pad),Math.min(samples.length,last+pad+1)])
    active=0
  }
  for(let i=0;i<samples.length;i++) {
    if(Math.abs(samples[i])<=.003) continue
    if(active && i-last>rate*1.5) flush()
    if(!active) first=i
    active++
    last=i
  }
  flush()
  return regions
}
