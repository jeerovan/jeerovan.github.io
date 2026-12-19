import {bytes,downloadFile,message} from '../shared/controls.js'
import {view} from './view.js'
import {rate,frames,length,range,divide,split,snap,checkClips,time,parseTime,clamp} from './timeline.mjs'
import {peaks,waveform} from './wave.js'
import {player} from './playback.js'
import {decode,example,budget} from './recording.js'
import {exportAudio} from './export.js'
import {trackList} from './tracks.js'
import {mixPlan,balance} from './mix.js'

const minimum=frames(.01)
const playLabels={play:'▶ Selection',listen:'▶ Full edit',here:'▶ From here',joins:'▶ Hear joins'}
const initial=buffer=>({clips:[{start:0,end:buffer.length,name:'Clip 1'}],from:0,to:buffer.length,cursor:0})

export function audioCutter(root) {
  root.classList.add('audio-cutter')
  root.innerHTML=view()
  const get=id=>root.querySelector('#au-'+id)
  const pick=root.querySelector('[data-pick]')
  const loadStatus=get('loading').querySelector('span'),saveStatus=get('saving').querySelector('span')
  const error=text=>message(get('error'),text,'error')
  const tracks=[]
  let job,buffer,graph,state,stem,playing,position,active,undo,redo,multi=false
  const mixer=trackList(get,tracks,activate,stop,clearMessages)
  const total=()=>length(state.clips)
  const duration=()=>state.to-state.from
  const source=()=>({...state,buffer,graph})
  const wave=waveform(get,source,select,seek,stop)
  const sound=player(t=>{
    if(playing==='mix') return mixer.cursor(t)
    state.cursor=position(t)
    wave.cursor()
  },stop)
  get('less').ariaLabel='Zoom out'
  get('more').ariaLabel='Zoom in'
  function stop() {
    sound.stop()
    if(playing) {
      if(playing==='mix') mixer.cursor(null)
      get(playing).textContent=playing==='mix'?'▶ Play mix':playLabels[playing]
      playing=null
      if(buffer) flags()
    }
  }
  function flags() {
    get('undo').disabled=!undo.length
    get('redo').disabled=!redo.length
    get('keep').disabled=get('remove').disabled=duration()===total()
    get('joins').hidden=state.clips.length<2
    get('zip').disabled=state.clips.length<2
    get('split').disabled=state.cursor<=0 || state.cursor>=total()
    get('here').disabled=playing!=='here' && state.cursor>total()-minimum
    get('duration').textContent=time(duration())
    get('total').textContent=time(total())
    get('from').value=time(state.from)
    get('to').value=time(state.to)
    get('cursor').value=time(state.cursor)
    for(const el of get('clips').children) {
      const selected=+el.dataset.start===state.from && +el.dataset.end===state.to
      el.classList.toggle('selected',selected)
    }
  }
  function clearMessages() {
    message(saveStatus,'')
    error('')
  }
  function valid() {
    if(root.querySelector('[aria-invalid=true]')) {
      error('Correct the highlighted time first.')
      return false
    }
    return true
  }
  function clearInvalid() {
    for(const field of root.querySelectorAll('[aria-invalid=true]')) {
      if(field!==get('offset')) field.removeAttribute('aria-invalid')
    }
    clearMessages()
  }
  function select(from,to,edge='both') {
    stop()
    clearInvalid()
    from=clamp(from,0,total()-minimum)
    to=clamp(to,from+minimum,total())
    if(edge!=='preset' && get('snap').checked) {
      if(edge!=='to') from=clamp(snap(buffer,state.clips,from),0,to-minimum)
      if(edge!=='from') to=clamp(snap(buffer,state.clips,to),from+minimum,total())
    }
    Object.assign(state,{from,to,cursor:edge==='to'?to:from})
    flags()
    wave.render()
  }
  function seek(frame) {
    stop()
    clearInvalid()
    state.cursor=get('snap').checked?snap(buffer,state.clips,frame):frame
    flags()
    wave.cursor()
  }
  function display() {
    clearInvalid()
    renderClips()
    mixer.render(active)
    flags()
    wave.fit()
  }
  function replaceEdit(next) {
    stop()
    if(!valid()) return
    try {checkClips(next.clips)} catch(e) {error(e.message);return}
    undo.push(state)
    if(undo.length>60) undo.shift()
    redo.length=0
    active.state=state=next
    display()
  }
  function edit(clips,cursor=0) {
    replaceEdit({clips,cursor,from:0,to:length(clips)})
  }
  function history(src,dest) {
    if(!src.length) return
    stop()
    dest.push(state)
    active.state=state=src.pop()
    display()
  }
  function renderClips() {
    get('count').textContent='Clips · '+state.clips.length
    let offset=0
    const rows=state.clips.map((clip,i)=>{
      const start=offset,end=start+clip.end-clip.start
      offset=end
      const li=document.createElement('li')
      li.dataset.start=start
      li.dataset.end=end
      const label=document.createElement('input')
      label.value=clip.name
      label.maxLength=60
      label.ariaLabel='Clip '+(i+1)+' name'
      label.onchange=()=>{
        const name=label.value.trim() || 'Clip '+(i+1)
        label.value=name
        if(name===state.clips[i].name) return
        undo.push(state)
        if(undo.length>60) undo.shift()
        redo.length=0
        active.state=state={...state,clips:state.clips.map((part,k)=>k===i?{...part,name}:part)}
        flags()
        message(saveStatus,'')
      }
      li.append(label)
      const action=(title,description,fn,disabled=false)=>{
        const b=document.createElement('button')
        b.textContent=title
        b.ariaLabel=description
        b.title=description
        b.disabled=disabled
        b.onclick=fn
        li.append(b)
      }
      action(time(start)+' – '+time(end),'Select clip '+(i+1),()=>{
        select(start,end)
        wave.fit()
      })
      function move(delta) {
        const copy=state.clips.slice()
        copy.splice(i+delta,0,copy.splice(i,1)[0])
        const from=length(copy.slice(0,i+delta))
        replaceEdit({clips:copy,from,to:from+end-start,cursor:from})
      }
      action('↑','Move clip '+(i+1)+' up',()=>move(-1),i===0)
      action('↓','Move clip '+(i+1)+' down',()=>move(1),i===state.clips.length-1)
      action('×','Delete clip '+(i+1),()=>edit(state.clips.filter((_,k)=>k!==i)),state.clips.length===1)
      return li
    })
    get('clips').replaceChildren(...rows)
  }
  get('undo').onclick=()=>history(undo,redo)
  get('redo').onclick=()=>history(redo,undo)
  get('reset').onclick=()=>{clearInvalid();replaceEdit(initial(buffer))}
  get('keep').onclick=()=>edit(range(state.clips,state.from,state.to))
  get('remove').onclick=()=>edit([...range(state.clips,0,state.from),...range(state.clips,state.to,total())],state.from)
  get('split').onclick=()=>{
    const clips=split(state.clips,state.cursor)
    if(clips.length===state.clips.length) return error('Move the playhead inside a clip to split it.')
    edit(clips,state.cursor)
  }
  get('divide').onclick=()=>{
    try {edit(divide(state.clips,frames(+get('interval').value)))}
    catch(e) {error(e.message)}
  }
  get('all').onclick=()=>{select(0,total());wave.fit()}
  get('ring').onclick=()=>{
    const start=Math.min(state.from,Math.max(0,total()-frames(30)))
    select(start,Math.min(total(),start+frames(30)),'preset')
    get('zoom-range').click()
  }

  for(const id of ['from','to','cursor']) {
    const field=get(id)
    field.onfocus=()=>{stop();field.select()}
    field.onkeydown=e=>{if(e.key==='Enter') field.blur()}
    field.onchange=()=>{
      try {
        const t=parseTime(field.value)
        const value=field.value===time(total())?total():t
        if(value>total()) throw Error('Enter a time within the edit.')
        if(id==='cursor') return seek(value)
        const from=id==='from'?value:state.from,to=id==='to'?value:state.to
        if(to-from<minimum) throw Error('The end must be at least 10 ms after the start.')
        select(from,to,id)
      } catch(e) {
        field.setAttribute('aria-invalid','true')
        error(e.message)
      }
    }
  }
  function settings() {
    const fadeIn=get('fade-in').valueAsNumber,fadeOut=get('fade-out').valueAsNumber
    if(![fadeIn,fadeOut].every(v=>Number.isInteger(v) && v>=0 && v<=5000))
      throw Error('Choose fade times from 0 to 5,000 ms.')
    return {fadeIn,fadeOut,format:get('format').value,kbps:+get('bitrate').value}
  }
  function quality() {
    const mp3=get('format').value==='mp3'
    get('bitrate').parentElement.hidden=!mp3
    get('quality').textContent=mp3?'MP3 is re-encoded at 44.1 kHz. Encoder padding can add a few milliseconds.':
      'WAV saves the edited samples at 44.1 kHz without lossy compression.'
  }
  quality()
  get('format').onchange=quality
  for(const id of ['fade-in','fade-out','loop','snap','format','bitrate']) {
    get(id).oninput=()=>{
      stop()
      clearMessages()
      if(id==='fade-in' || id==='fade-out') {
        const value=get(id).valueAsNumber
        if(Number.isInteger(value) && value>=0 && value<=5000) active[id==='fade-in'?'fadeIn':'fadeOut']=value
      }
    }
  }
  async function play(id) {
    const same=playing===id
    stop()
    if(same || !valid()) return
    clearMessages()
    const {clips,from,to}=state
    const start=id==='play'?from:id==='here'?state.cursor:0
    let parts=range(clips,start,id==='play'?to:total())
    position=t=>start+t
    if(id==='joins') {
      // Audition up to a second on each side of every splice.
      let offset=0
      const windows=[]
      for(const c of clips.slice(0,-1)) {
        offset+=c.end-c.start
        const a=Math.max(0,offset-rate),b=Math.min(total(),offset+rate)
        if(windows.length && windows.at(-1).end>=a) windows.at(-1).end=b
        else windows.push({start:a,end:b})
      }
      parts=windows.flatMap(w=>range(clips,w.start,w.end))
      position=t=>{
        for(const w of windows) {
          if(t<w.end-w.start) return w.start+t
          t-=w.end-w.start
        }
        return windows.at(-1).end
      }
    }
    try {
      playing=id
      get(id).textContent='■ Stop'
      await sound.start(buffer,parts,settings(),get('loop').checked)
    } catch(e) {stop();error(e.message)}
  }
  for(const id of Object.keys(playLabels)) get(id).onclick=()=>play(id)
  function busy(type) {
    get('cancel-save').hidden=type!=='save'
    get('cancel-load').hidden=type!=='load' && type!=='mix'
    get('tools').inert=get('source').inert=!!type
  }
  function cancel() {
    sound.close()
    stop()
    if(job) {
      job.abort()
      job=null
      message(loadStatus,'')
      message(saveStatus,'')
      busy()
    }
  }
  get('cancel-save').onclick=get('cancel-load').onclick=cancel
  function ready(loaded) {
    get('editor').hidden=get('clear').hidden=get('add').hidden=get('file-info').hidden=!loaded
    get('welcome').hidden=get('example').hidden=loaded
    get('mixer').hidden=get('mix-export').hidden=!multi
    get('clear').textContent=tracks.length>1?'Remove track':'Clear'
    pick.textContent=loaded?'Replace track':'Choose audio'
    pick.classList.toggle('primary',!loaded)
    get('source').classList.toggle('loaded',loaded)
    clearMessages()
  }
  function activate(track) {
    stop()
    active=track
    buffer=track.buffer
    graph=track.graph
    state=track.state
    undo=track.undo
    redo=track.redo
    stem=track.name.replace(/\.[^.]+$/,'') || 'Audio'
    get('name').textContent=track.name
    get('meta').textContent=track.meta
    get('fade-in').value=track.fadeIn
    get('fade-out').value=track.fadeOut
    ready(true)
    display()
  }
  get('clear').onclick=()=>{
    cancel()
    message(loadStatus,'')
    const index=tracks.indexOf(active)
    tracks.splice(index,1)
    if(tracks.length) return activate(tracks[Math.min(index,tracks.length-1)])
    multi=false
    buffer=graph=state=undo=redo=active=null
    mixer.render(null)
    get('clips').replaceChildren()
    get('name').textContent=get('meta').textContent=stem=''
    ready(false)
    pick.focus()
  }
  async function open(files,replace=false) {
    if(job || !files.length) return
    stop()
    job=new AbortController()
    const {signal}=job
    busy('load')
    const added=[]
    let available=budget()
    try {
      for(const track of tracks) {
        if(!replace || track!==active) available-=track.memory
      }
      for(const file of files) {
        message(loadStatus,'Opening track '+(added.length+1)+' of '+files.length+'…')
        const decoded=file?await decode(file,signal,available):example()
        const memory=decoded.length*decoded.numberOfChannels*4
        available-=memory
        if(available<0) throw Error('These tracks need too much memory. Choose shorter recordings.')
        message(loadStatus,'Drawing waveform…')
        const data=await peaks(decoded,signal)
        signal.throwIfAborted()
        let peak=0
        for(const value of data) peak=Math.max(peak,value)
        added.push({name:file?.name || 'Bell melody',buffer:decoded,graph:data,peak,memory,
          meta:[time(decoded.length),decoded.numberOfChannels===1?'Mono':'Stereo',file?bytes(file.size):'Sample'].join(' · '),
          start:0,volume:1,muted:false,fadeIn:5,fadeOut:5,state:initial(decoded),undo:[],redo:[]})
      }
      // Only replace the previous recording after every new file has opened.
      if(replace && active) {
        const index=tracks.indexOf(active)
        const {start,volume,muted,fadeIn,fadeOut}=active
        Object.assign(added[0],{start,volume,muted,fadeIn,fadeOut})
        tracks.splice(index,1,...added)
      } else tracks.push(...added)
      multi ||= tracks.length>1
      activate(added[0])
      message(loadStatus,'')
    } catch(e) {
      if(!signal.aborted) message(loadStatus,e.message,'error')
    } finally {if(!signal.aborted) {job=null;busy()}}
  }
  const input=get('source').querySelector('input'),extra=get('more-files')
  for(const field of [input,extra]) {
    field.accept='audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac,.opus,.webm'
    field.onchange=()=>{
      open([...field.files],field===input && !!active)
      field.value=''
    }
  }
  pick.onclick=()=>{input.multiple=!active;input.click()}
  get('add').onclick=()=>extra.click()
  get('source').ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'}
  get('source').ondrop=e=>{e.preventDefault();open([...e.dataTransfer.files])}
  get('example').onclick=()=>open([null])

  async function prepare(signal,status) {
    const plan=mixPlan(tracks)
    const progress=p=>message(status,'Checking mix levels · '+p+'%')
    progress(0)
    await balance(plan,signal,progress)
    signal.throwIfAborted()
    return plan
  }
  get('mix').onclick=async()=>{
    const same=playing==='mix'
    stop()
    if(same || job || !valid()) return
    job=new AbortController()
    const {signal}=job
    busy('mix')
    clearMessages()
    try {
      settings()
      await sound.resume()
      signal.throwIfAborted()
      const plan=await prepare(signal,loadStatus)
      message(loadStatus,'')
      playing='mix'
      get('mix').textContent='■ Stop mix'
      await sound.mix(plan,get('loop').checked)
    } catch(e) {
      if(!signal.aborted) {
        stop()
        message(loadStatus,e.message,'error')
      }
    } finally {if(!signal.aborted) {job=null;busy()}}
  }
  for(const id of ['save','joined','zip','combined']) get(id).onclick=async()=>{
    stop()
    if(job || !valid()) return
    clearMessages()
    const clips=id==='save'?range(state.clips,state.from,state.to):state.clips
    job=new AbortController()
    const {signal}=job
    busy('save')
    try {
      const config=settings()
      const mix=id==='combined'?await prepare(signal,saveStatus):null
      const progress=p=>message(saveStatus,'Encoding '+config.format.toUpperCase()+' · '+p+'%')
      progress(0)
      const name=mix?'Audio-mix':id==='zip'?stem:stem+(id==='save'?'-selection':'-edit')
      const file=await exportAudio({buffer,clips,mix,settings:config,name,separate:id==='zip'},signal,progress)
      signal.throwIfAborted()
      downloadFile(file,saveStatus)
    } catch(e) {
      if(!signal.aborted) message(saveStatus,e.message,'error')
    } finally {if(!signal.aborted) {job=null;busy()}}
  }
  ready(false)
  busy()
  return {cancel,receive:files=>open(Array.isArray(files)?files:[files])}
}
