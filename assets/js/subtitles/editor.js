import {downloadFile,message} from '../shared/controls.js'
import {round} from '../video/model.mjs'
import {view} from './view.js'
import {preview} from './preview.js'
import {browse} from './list.js'
import {cue,parse,stamp,seconds,shift,split,merge,output,issues} from './model.mjs'
import {translate,language,routeNote} from './translate.js'

export function subtitleEditor(root) {
  const get=view(root)
  const status=get('status'),info=(text,kind)=>message(status,text,kind)
  const progress=get('busy').querySelector('progress')
  let state={rows:[],index:0,from:'en',to:'hi'},job,typing,filename
  const history=[],future=[]
  const current=()=>state.rows[state.index]
  const player=preview(get,()=>state,info,update)
  const renderList=browse(get,()=>state,select,change,info)
  const attempt=fn=>{
    try {fn()} catch(e) {info(e.message,'error')}
  }

  function update() {
    const row=current()
    if(!row) return
    player.show(row)
    get('check').textContent=issues(state.rows,player.duration)
    const duration=row.end-row.start
    const rate=Math.ceil(Math.max(Array.from(row.text).length,Array.from(row.target).length)/duration)
    get('measure').textContent=Number(duration.toFixed(3))+' s · '+rate+' characters/s'+(rate>20?' · Consider splitting this line.':'')
    get('measure').dataset.kind=rate>20?'warning':''
    get('undo').disabled=!history.length
    get('redo').disabled=!future.length
  }
  function render() {
    typing=null
    info('')
    const row=current()
    get('empty').hidden=!!row
    get('session').hidden=get('browse').hidden=!row
    if(!row) return
    get('filename').textContent=filename
    get('number').textContent=(state.index+1)+' / '+state.rows.length
    get('prev').disabled=!state.index
    get('next').disabled=get('merge').disabled=state.index===state.rows.length-1
    for(const key of ['start','end']) get(key).value=stamp(row[key])
    for(const key of ['text','target']) get(key).value=row[key]
    get('from').value=state.from
    get('to').value=state.to
    get('translate').disabled=state.from===state.to
    get('route').textContent=routeNote(state.from,state.to)
    update()
    renderList(true)
  }

  function remember() {
    history.push(state)
    if(history.length>50) history.shift()
    future.length=0
  }
  function change(patch) {
    player.pause()
    remember()
    state={...state,...patch}
    render()
  }
  function restore(from,to) {
    if(!from.length) return
    player.pause()
    to.push(state)
    state=from.pop()
    render()
  }
  get('undo').onclick=()=>restore(history,future)
  get('redo').onclick=()=>restore(future,history)
  function select(index) {
    state={...state,index}
    player.seek(current().start)
    render()
  }
  get('prev').onclick=()=>select(state.index-1)
  get('next').onclick=()=>select(state.index+1)
  get('mode').onchange=update
  for(const key of ['text','target']) {
    const field=get(key)
    field.onfocus=()=>{typing=null;player.pause()}
    field.oninput=()=>{
      if(typing!==field) remember()
      typing=field
      const rows=state.rows.slice()
      rows[state.index]={...current(),[key]:field.value}
      state={...state,rows}
      update()
      renderList()
      if(key==='text' && current().target) info('The original changed. Review its translation or translate this subtitle again.','warning')
      else info('')
    }
  }
  function splice(count,...replacement) {
    const rows=state.rows.slice()
    rows.splice(state.index,count,...replacement)
    change({rows,index:Math.min(state.index,rows.length-1)})
  }
  function retime(key,value,fromPlayer=false) {
    const row={...current(),[key]:value}
    const move=fromPlayer && key==='start' && value>=row.end
    if(move) row.end=value+(current().end-current().start)
    attempt(()=>{
      const next=cue(row.start,row.end,row.text,row.target)
      const rows=state.rows.slice()
      rows[state.index]=next
      rows.sort((a,b)=>a.start-b.start)
      change({rows,index:rows.indexOf(next)})
      if(move) info('Moved the subtitle to playback time and kept its duration.','success')
    })
    get(key).value=stamp(current()[key])
  }
  for(const key of ['start','end']) {
    get(key).onchange=e=>retime(key,seconds(e.target.value))
    get(key).onkeydown=e=>{if(e.key==='Enter') e.target.blur()}
    get('set-'+key).onclick=()=>retime(key,player.time,true)
  }
  get('add').onclick=()=>attempt(()=>{
    let start=round(player.time??current().end)
    for(const row of state.rows) {
      if(row.start<=start && start<row.end) start=row.end
    }
    const next=state.rows.find(row=>row.start>start)
    const end=next?.start>start?Math.min(start+2,next.start):start+2
    const row=cue(start,end)
    const rows=[...state.rows,row].sort((a,b)=>a.start-b.start)
    change({rows,index:rows.indexOf(row)})
    get('text').focus()
  })
  get('delete').onclick=()=>{
    if(state.rows.length>1) splice(1)
    else splice(1,cue(0,2))
  }
  get('split').onclick=()=>attempt(()=>{
    splice(1,...split(current(),player.time,get('text').selectionStart))
    info('Split at '+stamp(current().end)+'.','success')
  })
  get('merge').onclick=()=>splice(2,merge(current(),state.rows[state.index+1]))
  get('shift').onclick=()=>attempt(()=>{
    const offset=get('offset').valueAsNumber
    if(!Number.isFinite(offset) || !offset) throw Error('Enter a non-zero shift in seconds.')
    change({rows:shift(state.rows,offset)})
    get('offset').value='0'
    info('Shifted all subtitles by '+offset+' seconds.','success')
  })

  function discard() {
    return !state.rows.length || confirm('Discard these subtitles and open a new project? Download your edits first if needed.')
  }
  function open(rows,name,file,code) {
    history.length=future.length=0
    player.detach()
    const from=language(code)
    state={rows,index:0,from,to:from==='hi'?'en':'hi'}
    filename=name
    get('mode').value='source'
    get('scope').value='missing'
    get('offset').value='0'
    get('search').value=get('replacement').value=''
    render()
    if(file) player.attach(file)
  }
  function receive(rows,file,code) {
    if(job || !discard()) return false
    open(rows.map(row=>cue(row.start,row.end,row.text)),file.name,file,code)
    return true
  }
  get('clear').onclick=()=>{if(discard()) open([])}
  get('new').onclick=()=>{open([cue(0,2)],'Untitled.srt');get('text').focus()}
  get('open').onclick=get('replace').onclick=()=>get('file').click()
  async function load(file) {
    if(!file || job || !discard()) return
    await run(async signal=>{
      if(file.size>8*1024*1024) throw Error('Choose a subtitle file up to 8 MB.')
      const data=await file.arrayBuffer()
      signal.throwIfAborted()
      let text
      try {text=new TextDecoder('utf-8',{fatal:true}).decode(data)}
      catch {throw Error('Save the subtitle file as UTF-8 and reopen it.')}
      const rows=parse(text)
      open(rows,file.name)
      info('Opened '+rows.length+' subtitles. Styling and placement are omitted.','success')
    })
  }
  get('file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{
    e.preventDefault()
    const file=e.dataTransfer.files[0]
    if(!file || job) return
    if(/^(audio|video)\//.test(file.type)) {
      if(!current()) open([cue(0,2)],'Untitled.srt')
      player.attach(file)
    } else load(file)
  }

  async function run(task) {
    if(job) return
    const controller=new AbortController()
    job=controller
    player.pause()
    get('session').inert=get('browse').inert=get('empty').inert=true
    get('busy').hidden=false
    progress.removeAttribute('value')
    info('')
    try {await task(controller.signal)}
    catch(e) {
      if(controller.signal.aborted || e.name==='AbortError') info('Canceled. Your subtitles are unchanged.')
      else info(e.message || 'Could not complete the operation. Please retry.','error')
    } finally {
      get('session').inert=get('browse').inert=get('empty').inert=false
      get('busy').hidden=true
      job=null
    }
  }
  function cancel() {player.pause();job?.abort()}
  get('cancel').onclick=cancel
  for(const key of ['from','to']) get(key).onchange=e=>{
    if(state.rows.some(row=>row.target.trim()) && !confirm('Changing languages clears translations. You can undo this.')) {
      e.target.value=state[key]
      return
    }
    change({[key]:e.target.value,rows:state.rows.map(row=>({...row,target:''}))})
    get('mode').value='source'
    update()
  }
  get('translate').onclick=()=>run(async signal=>{
    const rows=await translate(root,state,get('scope').value,signal,info,progress)
    signal.throwIfAborted()
    if(!rows) return
    get('mode').value='both'
    change({rows})
    info('Translation ready. Review the wording and timings before download.','success')
  })
  for(const format of ['srt','vtt','txt']) get(format).onclick=()=>attempt(()=>{
    const mode=get('mode').value
    const language=mode==='source'?state.from:mode==='target'?state.to:state.from+'-'+state.to
    const name=filename.replace(/\.[^.]+$/,'')+'-'+language+'.'+format
    const text=output(state.rows,mode,format)
    const type=format==='vtt'?'text/vtt':'text/plain'
    downloadFile({name,blob:new Blob([text],{type:type+';charset=utf-8'})},status)
  })
  window.addEventListener('pagehide',cancel)
  return {receive,cancel}
}
