import {round,subtitles} from '../video/model.mjs'

export function stamp(value) {
  const ms=Math.round(value*1000)
  const pad=x=>String(x).padStart(2,'0')
  return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+
    pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
}

export function seconds(input) {
  const m=input.trim().match(/^(?:(?:(\d+):)?(\d{1,2}):)?(\d+)(?:[.,](\d{1,3}))?$/)
  if(!m || +m[2]>=60 || (m[2]!=null && +m[3]>=60)) return NaN
  return round(Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3])+Number('0.'+(m[4]||0)))
}

export function cue(start,end,text='',target='') {
  if(!Number.isFinite(start+end) || start<0 || round(end)<=round(start) || end>359999.999)
    throw Error('Use a start time of zero or later and an end time after it, below 100 hours.')
  return {start:round(start),end:round(end),text,target}
}

function plain(text) {
  return text.replace(/<\/?(?:b|i|s|u|font|ruby|rt|c|v|lang)(?:[.\s][^<>]*)?>|<\d\d:(?:\d\d:)?\d\d\.\d{3}>/gi,'')
    .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,key)=>({amp:'&',lt:'<',gt:'>',nbsp:' ',lrm:'\u200e',rlm:'\u200f'})[key])
}

export function parse(text) {
  const rows=[]
  const data=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim()
  const vtt=/^WEBVTT(?:\s|$)/.test(data)
  for(const block of data.split(/\n(?:[ \t]*\n)+/)) {
    if(vtt && /^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue
    const lines=block.split('\n')
    if(!lines[0].includes('-->')) lines.shift()
    const times=lines.shift()?.trim().match(/^(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/)
    const body=plain(lines.join('\n')).trim()
    if(!times || !body || lines.some(line=>/^\s*[\d:.,]+\s*-->/.test(line)))
      throw Error('Check subtitle '+(rows.length+1)+'. Use an SRT or WebVTT file with a blank line between entries.')
    try {rows.push(cue(seconds(times[1]),seconds(times[2]),body))}
    catch {throw Error('Check the start and end times for subtitle '+(rows.length+1)+'.')}
  }
  if(!rows.length) throw Error('No subtitles found. Choose an SRT or WebVTT file.')
  return rows.sort((a,b)=>a.start-b.start)
}

export function shift(rows,offset) {
  return rows.map(row=>cue(row.start+offset,row.end+offset,row.text,row.target))
}

function divide(text,ratio,caret) {
  const chars=Array.from(text)
  let position=Math.round(chars.length*ratio)
  if(caret>0 && caret<text.length) position=Array.from(text.slice(0,caret)).length
  else {
    let best=Infinity
    for(let i=1;i<chars.length-1;i++) {
      const distance=Math.abs(i-chars.length*ratio)
      if(/\s/.test(chars[i]) && distance<best) {position=i;best=distance}
    }
  }
  return [chars.slice(0,position).join('').trim(),chars.slice(position).join('').trim()]
}

export function split(row,playhead,caret) {
  const {start,end}=row
  if(end-start<.2) throw Error('Lengthen the subtitle to at least 0.2 seconds before splitting it.')
  const time=round(playhead>start+.05 && playhead<end-.05?playhead:(start+end)/2)
  const ratio=(time-start)/(end-start)
  const [a,b]=divide(row.text,ratio,caret)
  const [c,d]=divide(row.target,ratio)
  return [cue(start,time,a,c),cue(time,end,b,d)]
}

export function merge(a,b) {
  const join=k=>[a[k],b[k]].filter(Boolean).join('\n')
  return cue(Math.min(a.start,b.start),Math.max(a.end,b.end),join('text'),join('target'))
}

export function displayText(row,mode) {
  if(mode==='target') return row.target.trim()
  if(mode==='both') return [row.text.trim(),row.target.trim()].filter(Boolean).join('\n')
  return row.text.trim()
}

export function output(rows,mode,format) {
  const list=rows.map((row,i)=>{
    if(mode!=='source' && !row.target.trim()) throw Error('Translation missing at subtitle '+(i+1)+'. Translate it or export the original.')
    if(mode!=='target' && !row.text.trim()) throw Error('Subtitle '+(i+1)+' is empty. Fill it in or delete it.')
    return {...row,text:displayText(row,mode)}
  })
  if(format==='txt') return list.map(r=>r.text).join('\n\n')
  return subtitles(list,Infinity,format)
}

export function issues(rows,duration) {
  let lastEnd=0,overlap=0,late=0
  for(const row of rows) {
    if(row.start<lastEnd) overlap++
    if(row.end>duration+.05) late++
    lastEnd=Math.max(lastEnd,row.end)
  }
  return [overlap?overlap+' overlapping':'',late?late+' beyond media duration':''].filter(Boolean).join(' · ')
}
