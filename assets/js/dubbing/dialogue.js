import {stamp,seconds,displayText} from '../subtitles/model.mjs'
import {canTranscribe,checkLine,line,voices,ready,assignVoice} from './model.mjs'
import {routeNote} from '../subtitles/translate.js'
import {round} from '../video/model.mjs'
import {clock} from '../transcription/model.mjs'

export function dialogue({get,state,video,source,invalidate,report}) {
  let index=0
  const current=()=>state.rows[index]
  const same=()=>state.from===state.to
  const label=(row,i)=>(i+1)+' · '+clock(row.start)+' · '+(row.speaker?row.speaker+' · ':'')+
    (row.text || row.target || 'New line').slice(0,58)
  function caption() {
    const t=video.currentTime
    const text=get('show').checked?state.rows.filter(row=>row.start<=t && t<row.end)
      .map(row=>displayText(row,get('mode').value)).join('\n'):''
    get('caption').textContent=text
    get('caption').hidden=!text
  }
  video.ontimeupdate=caption
  get('mode').onchange=get('show').onchange=caption

  function stats() {
    const {rows}=state
    const done=rows.filter(row=>ready(row,state))
    const fast=done.filter(row=>row.clip.fast).length
    const translated=rows.filter(row=>row.target.trim()).length
    const resume=state.cursor!==null
    get('stats').textContent=rows.length?
      [rows.length+(rows.length===1?' line':' lines'),same()?'':translated+' translated',done.length+' voiced',
        fast?fast+' fast':'',resume?'Paused at '+clock(state.cursor):''].filter(Boolean).join(' · '):
      'Create dub can transcribe, translate and speak in one go. You can also work step by step.'
    get('translate').disabled=!rows.length || translated===rows.length
    get('save').disabled=!rows.length
    get('transcribe').textContent=resume?'Resume transcription':rows.length?'Transcribe again':'Transcribe'
    get('create').textContent=resume?'Resume dub':done.length && done.length<rows.length?'Continue dub':'Create dub'
    const row=current()
    if(!row) return
    const made=ready(row,state)
    get('again').hidden=!made
    get('fit').textContent=made?row.clip.fast?'Fast delivery. Shorten this line or extend its end time.':'Voice ready.':''
    get('fit').dataset.kind=made && row.clip.fast?'warning':'success'
    get('lines').options[index].textContent=label(row,index)
    caption()
  }

  function select(i,seek=false) {
    const {rows}=state
    index=Math.max(0,Math.min(i,rows.length-1))
    get('editor').hidden=get('captions').hidden=!rows.length
    const row=current()
    if(row) {
      get('lines').selectedIndex=index
      get('prev').disabled=index===0
      get('next').disabled=index===rows.length-1
      get('start').value=stamp(row.start)
      get('end').value=stamp(row.end)
      for(const key of ['text','target','speaker']) get(key).value=row[key]
      get('override').value=row.voice
      if(seek) {video.pause();video.currentTime=row.start}
    }
    stats()
    caption()
  }

  function refresh(i=index) {
    const {from,to,voice,level,rows}=state
    const options=voices(to)
    get('from').value=from
    get('to').value=to
    get('text').lang=from
    get('target').lang=to
    get('voice').replaceChildren(...options.map(([id,name])=>new Option(name,id)))
    get('voice').value=voice
    get('override').replaceChildren(new Option('Default voice',''),...options.map(([id,name])=>new Option(name,id)))
    get('level').value=level
    get('level-value').textContent=level+'%'
    get('level').disabled=!source().rate
    get('reduce').checked=state.reduce
    get('reduce').parentElement.hidden=!source().rate
    get('level-label').textContent=state.reduce?'Background volume':'Original volume'
    get('mix-note').textContent=!source().rate?'No readable audio. Import subtitles or type the dialogue.':
      state.reduce?'Spleeter tries to keep music and effects. Some speech may remain. Long videos take more time.':
        '0% replaces all original sound. Raising it keeps both music and original speech.'
    get('route').textContent=same()?'Revoice the original dialogue without translation.':routeNote(from,to)
    get('one').hidden=get('translate').hidden=get('target').parentElement.hidden=same()
    get('transcribe').disabled=!source().rate || !canTranscribe(from)
    if(!canTranscribe(from)) get('route').textContent='Import subtitles or add lines for this spoken language.'
    for(const option of get('mode').options) option.disabled=same() && option.value!=='source'
    if(same()) get('mode').value='source'
    get('lines').replaceChildren(...rows.map((row,k)=>new Option(label(row,k),k)))
    select(i)
  }

  for(const key of ['from','to']) get(key).onchange=()=>{
    const next=get(key).value
    if(state.rows.some(r=>r.target) && !confirm('Changing languages clears the current translations. Continue?')) {
      get(key).value=state[key]
      return
    }
    invalidate()
    state[key]=next
    if(key==='to') state.voice=voices(next)[0][0]
    if(key==='from') state.cursor=null
    for(const row of state.rows) {
      row.target=''
      if(key==='to') row.voice=''
      delete row.clip
    }
    refresh()
  }
  get('voice').onchange=()=>{
    invalidate()
    state.voice=get('voice').value
    stats()
  }
  get('reduce').onchange=()=>{
    invalidate()
    state.reduce=get('reduce').checked
    if(state.reduce && !state.level) state.level=50
    refresh()
  }
  get('level').oninput=()=>{
    invalidate()
    state.level=Number(get('level').value)
    get('level-value').textContent=state.level+'%'
  }
  get('lines').onchange=()=>select(get('lines').selectedIndex,true)
  get('next').onclick=()=>select(index+1,true)
  get('prev').onclick=()=>select(index-1,true)
  get('add').onclick=()=>{
    const start=round(Math.max(0,Math.min(video.currentTime,source().duration-.2)))
    const row=line({start,end:round(Math.min(start+3,source().duration)),text:''})
    invalidate()
    state.rows.push(row)
    state.rows.sort((a,b)=>a.start-b.start)
    refresh(state.rows.indexOf(row))
    get('text').focus()
  }
  get('remove').onclick=()=>{
    if((current().text || current().target) && !confirm('Delete this line?')) return
    invalidate()
    state.rows.splice(index,1)
    refresh()
  }
  for(const key of ['start','end']) get(key).onchange=()=>{
    const row=current(),next={...row,[key]:seconds(get(key).value)}
    try {checkLine(next,source().duration,index)}
    catch(error) {get(key).value=stamp(row[key]);report(error.message,'error');return}
    invalidate()
    row[key]=next[key]
    state.rows.sort((a,b)=>a.start-b.start)
    refresh(state.rows.indexOf(row))
  }
  for(const key of ['target','text']) get(key).oninput=()=>{
    invalidate()
    current()[key]=get(key).value
    stats()
    if(key==='text' && current().target && !same()) report('Translation kept. Choose Translate line to update it.')
  }
  get('speaker').onchange=()=>{
    const row=current()
    row.speaker=get('speaker').value.trim()
    const other=state.rows.find(r=>r!==row && row.speaker && r.speaker===row.speaker)
    if(other && other.voice!==row.voice) {
      invalidate()
      row.voice=other.voice
      get('override').value=row.voice
    }
    stats()
  }
  get('override').onchange=()=>{
    invalidate()
    assignVoice(state.rows,current(),get('override').value)
    stats()
  }
  return {refresh,current}
}
