import {languages,voiceOptions,whisperCode} from '../translator/languages.mjs'
import {languages as recognition} from '../transcription/model.mjs'
import {supported} from '../tts/model.mjs'
import {cue,parse} from '../subtitles/model.mjs'

export const limit=90*60
export const canTranscribe=lang=>recognition.includes(whisperCode(lang))
export const voices=lang=>voiceOptions(lang,false)
export const initial=()=>({from:'en',to:'hi',voice:voices('hi')[0][0],level:0,reduce:false,cursor:null,rows:[]})
export const line=row=>({...cue(row.start,row.end,row.text,row.target),speaker:row.speaker || '',voice:row.voice || ''})
export const speechText=(row,state)=>state.from===state.to?row.text.trim():row.target.trim()
export const voiceId=(row,state)=>row.voice || state.voice
export const ready=(row,state)=>row.clip?.key===clipKey(row,state)
export const clipKey=(row,state)=>JSON.stringify([state.to,voiceId(row,state),speechText(row,state),Math.round(1000*(row.end-row.start))])

export function checkDuration(duration) {
  if(!Number.isFinite(duration) || duration<=0) throw Error('Cannot read the video duration.')
  if(duration>limit) throw Error('Choose a video up to 90 minutes long.')
  return duration
}

export function checkLine(row,duration,i) {
  if(!Number.isFinite(row.start) || !Number.isFinite(row.end) || row.start<0 || row.end<=row.start || row.end>duration)
    throw Error('Check the start and end of line '+(i+1)+'. Keep both times inside the video.')
}

export function saveScript(state,media) {
  const {from,to,voice,level,cursor,rows}=state
  return JSON.stringify({type:'jeerovan-dub',version:1,duration:media.duration,from,to,voice,level,reduce:state.reduce,cursor,
    rows:rows.map(({start,end,text,target,speaker,voice})=>({start,end,text,target,speaker,voice}))})
}

export function readScript(name,text,media,state) {
  if(!/\.json$/i.test(name)) {
    const rows=parse(text).map(line)
    rows.forEach((row,i)=>checkLine(row,media.duration,i))
    return {...state,rows,cursor:null}
  }
  let data
  const invalid=()=>Error('Choose a valid script saved by Dubbing Studio.')
  try {data=JSON.parse(text)} catch {throw invalid()}
  if(data?.type!=='jeerovan-dub' || data.version!==1 || !Array.isArray(data.rows)) throw invalid()
  if(data.duration!==media.duration) throw Error('This script has a different duration. Open the original video first.')
  const {from,to,voice,level,cursor,reduce=false}=data
  if(!languages.includes(from) || !supported.includes(to) || !Number.isFinite(level) || level<0 || level>100 ||
    typeof reduce!=='boolean' ||
    cursor!==null && (!Number.isFinite(cursor) || cursor<0 || cursor>media.duration)) throw invalid()
  const allowed=new Set(voices(to).map(([id])=>id))
  if(!allowed.has(voice)) throw invalid()
  const rows=data.rows.map((row,i)=>{
    if(!row || ![row.text,row.target,row.speaker].every(v=>typeof v==='string') ||
      row.voice!=='' && !allowed.has(row.voice)) throw invalid()
    checkLine(row,media.duration,i)
    return line(row)
  })
  return {from,to,voice,level,reduce,cursor,rows}
}

export function assignVoice(rows,row,voice) {
  const name=row.speaker.trim()
  for(const other of rows) if(other===row || name && other.speaker.trim()===name) other.voice=voice
}
