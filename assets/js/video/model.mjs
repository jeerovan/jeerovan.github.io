// Times in seconds, with the out point excluded.
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
export const round=n=>Math.round(n*1000)/1000
export const maxDuration=120
export const minClip=.2
export const maxClips=48
export const looks={calm:'Cinematic',beat:'Beat cut',story:'Storytelling'}
export const themes={travel:'Travel recap',birthday:'Birthday',memory:'Memories',reveal:'Before & after',plain:'Plain edit'}
export const ratios={vertical:'9:16 · Vertical',square:'1:1 · Square',feed:'4:5 · Portrait',wide:'16:9 · Landscape',source:'Original ratio'}
export const defaults={theme:'travel',look:'calm',target:15,ratio:'vertical',quality:720,fit:'blur',title:'',outro:'',
  accent:'#f8d68a',transition:'dissolve',motion:true,original:100,music:45,duck:true,bpm:0,
  offset:0,captionStyle:'dark',position:76,burn:true,transitionTime:.42,compress:false,limitMB:10}
export function project(quick=false) {
  const options=quick?{theme:'plain',ratio:'source',fit:'contain',transition:'cut',motion:false}:{}
  return {clips:[],style:{...defaults,...options},captions:[],song:null}
}
export const length=clips=>round(clips.reduce((n,c)=>n+c.duration,0))
export function timeline(clips) {
  let at=0
  return clips.map(c=>{
    const item={...c,at,end:round(at+c.duration)}
    at=item.end
    return item
  })
}
export const locate=(items,t)=>items.findIndex(c=>t<c.end)
export function dimensions({ratio,quality},first) {
  const r={vertical:9/16,square:1,feed:4/5,wide:16/9,source:first.width/first.height}[ratio]
  const short=ratio==='source'?Math.min(quality,first.width,first.height):quality
  const height=Math.min(short/Math.min(1,r),1920/Math.max(1,r))
  const even=n=>Math.max(2,Math.round(n/2)*2)
  return {width:even(height*r),height:even(height)}
}
export function clip(asset) {
  return {id:asset.id,start:0,duration:asset.duration || 3,x:.5,y:.5,locked:false,muted:false,label:''}
}
export const durationLimit=asset=>asset.duration || maxDuration

// Allocate a target fairly even when several clips are shorter than their
// share. Leave locks untouched. Never drop a selected file or freeze video.
export function arrange(state,assets,variation=0) {
  const {style,clips}=state
  const fixed=clips.filter(c=>c.locked)
  const free=clips.filter(c=>!c.locked)
  if(!free.length) return
  const min=style.look==='beat'?.36:.7
  const max=free.reduce((s,c)=>s+durationLimit(assets.get(c.id)),0)
  const floor=c=>Math.min(min,durationLimit(assets.get(c.id)))
  const minimum=free.reduce((s,c)=>s+floor(c),0)
  const budget=maxDuration-length(fixed)
  if(budget<minimum-.001) throw Error('Unlock or shorten a clip to leave room for all your media.')
  let remaining=clamp(style.target-length(fixed),minimum,Math.min(budget,max))
  const seconds=60/(style.bpm || state.song?.tempo?.bpm || 120)
  const phase=style.bpm?0:state.song?.tempo?.phase || 0
  let clock=0,left=free.length,low=minimum,high=max
  for(const c of clips) {
    if(c.locked) {clock+=c.duration;continue}
    const asset=assets.get(c.id),limit=durationLimit(asset)
    low-=floor(c)
    high-=limit
    let ideal=remaining/left
    if(style.look==='beat' && left>1) {
      const step=ideal<seconds?seconds/2:seconds
      ideal=phase+Math.round((clock+ideal-phase)/step)*step-clock
    } else if(style.look==='story' && left>1) ideal*=left===free.length?1.32:.92
    const d=clamp(ideal,Math.max(floor(c),remaining-high),Math.min(limit,remaining-low))
    c.duration=round(d)
    const spare=Math.max(0,limit-c.duration)
    const moment=asset.moments?.[variation%asset.moments.length] ?? .5
    c.start=asset.duration?round(clamp(moment*asset.duration-c.duration/2,0,spare)):0
    clock+=c.duration
    remaining-=c.duration
    left--
  }
}

export function split(clips,index,local) {
  if(clips.length>=maxClips) throw Error('This edit already has 48 clips.')
  const c=clips[index],at=round(local)
  if(at<minClip || c.duration-at<minClip-.0001) throw Error('Move the playhead at least 0.2 seconds from either end.')
  clips.splice(index,1,{...c,duration:at,locked:true},{...c,duration:round(c.duration-at),start:round(c.start+at),locked:true})
}

export function readStyle(text) {
  const data=JSON.parse(text)
  if(data.type!=='Jeerovan video style 1') throw Error('Choose a saved video style.')
  const style=data.style
  const result={}
  for(const [k,values] of Object.entries({theme:themes,look:looks,ratio:ratios,transition:{cut:1,dissolve:1,wipe:1,compare:1},
    fit:{fill:1,blur:1,contain:1},captionStyle:{dark:1,light:1,highlight:1}})) {
    if(typeof style[k]!=='string' || !Object.hasOwn(values,style[k])) throw Error('Invalid style choice.')
    result[k]=style[k]
  }
  if(typeof style.motion!=='boolean' || !/^#[a-f0-9]{6}$/i.test(style.accent) ||
    !Number.isInteger(style.position) || style.position<15 || style.position>85) throw Error('Invalid style settings.')
  return {...result,motion:style.motion,accent:style.accent,position:style.position}
}
export function styleFile(style) {
  const data={type:'Jeerovan video style 1',style}
  data.style=readStyle(JSON.stringify(data))
  return JSON.stringify(data,null,2)
}

function parseClock(value) {
  const match=value.match(/^(?:(\d{1,2}):)?(\d\d):(\d\d)[.,](\d{3})$/)
  if(!match || +match[2]>=60 || +match[3]>=60) return NaN
  return Number(match[1] || 0)*3600+Number(match[2])*60+Number(match[3])+Number(match[4])/1000
}
// Whisper returns segment times. Break long segments into editable lines
// and estimate their boundaries in proportion to the amount of text.
export function speechCues(chunks,duration) {
  const cues=[]
  for(const [i,chunk] of chunks.entries()) {
    const text=chunk.text?.trim().replace(/\s+/g,' ')
    const [from,to]=chunk.timestamp || []
    if(!text || !Number.isFinite(from)) continue
    const start=round(Math.max(0,from,cues.at(-1)?.end || 0))
    const end=round(Math.min(duration,to??chunks[i+1]?.timestamp?.[0]??duration))
    if(!Number.isFinite(end) || end<=start) continue
    const chars=Array.from(text)
    let offset=0,at=start
    while(offset<chars.length) {
      let next=Math.min(chars.length,offset+72)
      if(next<chars.length) {
        const space=chars.lastIndexOf(' ',next)
        if(space>offset+32) next=space+1
      }
      const until=round(start+(end-start)*next/chars.length)
      if(until>at) cues.push({start:at,end:until,text:chars.slice(offset,next).join('').trim()})
      offset=next
      at=until
    }
  }
  if(!cues.length) throw Error('No timed speech found. Try choosing the spoken language or enter text manually.')
  if(cues.length>250) throw Error('Too many captions. Try a shorter clip.')
  return cues
}

export function parseCaptions(text) {
  const list=[]
  for(const block of text.trim().replace(/\r/g,'').split(/\n\s*\n/)) {
    if(/^WEBVTT\b/.test(block)) continue
    const lines=block.split('\n')
    if(!lines[0].includes('-->')) lines.shift()
    const [a,b]=(lines.shift() || '').split(/\s+-->\s+/)
    const start=parseClock(a || ''),end=parseClock((b || '').split(' ')[0])
    const title=lines.join(' ').trim()
    if(!Number.isFinite(start+end) || end<=start || !title || title.length>240 || end>maxDuration || list.length>=250)
      throw Error('Use SRT or WebVTT with up to 250 short captions within two minutes.')
    list.push({start:round(start),end:round(end),text:title})
  }
  if(!list.length) throw Error('No captions found.')
  return list.sort((a,b)=>a.start-b.start)
}
export function subtitles(captions,duration=maxDuration,format='srt') {
  const vtt=format==='vtt'
  const stamp=s=>{
    const ms=Math.round(s*1000)
    const hours=String(Math.floor(ms/3600000)).padStart(2,'0')
    return hours+new Date(ms).toISOString().slice(13,23).replace('.',vtt?'.':',')
  }
  const visible=captions.filter(c=>c.start<duration && c.text.trim())
  if(!visible.length) throw Error('Add caption text within the video before saving subtitles.')
  const body=visible.sort((a,b)=>a.start-b.start).map((c,i)=>{
    let text=c.text.trim().replace(/\n\s*\n/g,'\n')
    if(vtt) text=text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    return `${i+1}\n${stamp(c.start)} --> ${stamp(Math.min(c.end,duration))}\n${text}\n`
  }).join('\n')
  return vtt?'WEBVTT\n\n'+body:body
}
