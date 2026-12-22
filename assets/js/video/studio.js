import {message,bytes,downloadFile} from '../shared/controls.js'
import {example} from '../audio/recording.js'
import {project,clip,round,length,clamp,timeline,arrange,maxDuration,maxClips} from './model.mjs'
import {outputPlan} from './compression.mjs'
import {openAsset,still,smallDevice} from './media.js'
import {compatibility} from './export.js'
import {player} from './player.js'
import {bindSpeech} from './speech.js'
import {bindClips,bindDesign,bindSound,bindCaptions,bindDownloads} from './actions.js'

const clock=t=>Math.floor(t/60)+':'+(Math.floor(t*10)%600/10).toFixed(1).padStart(4,'0')
const duplicate=s=>({...s,style:{...s.style},clips:s.clips.map(c=>({...c})),captions:s.captions.map(c=>({...c}))})

export async function studio(root,get,status) {
  const problem=await compatibility(720,1280,false)
  if(problem) throw Error(problem)
  const soundIssue=await compatibility(720,1280,true)
  const assets=new Map(),past=[],future=[]
  const panels=root.querySelectorAll('[data-panel]'),looks=root.querySelectorAll('[data-look]')
  const monitor=get('canvas'),strip=get('strip')
  const budget=(smallDevice()?110:230)*1024*1024
  let state=project(),index=0,time=0,cue=0,task=null,variation=0,mode='reel',editing=null
  const info=(text='',kind='')=>message(status,text,kind)
  const error=text=>{
    info(text,'error')
    if(status.getBoundingClientRect().bottom<0) status.scrollIntoView({block:'nearest'})
  }
  const item=()=>state.clips[index]
  const asset=()=>assets.get(item().id)
  const dims=()=>outputPlan(state,assets)
  const currentStart=()=>length(state.clips.slice(0,index))
  const playerUI=player(get,assets,(position,i)=>{
    time=position
    if(index!==i) {index=i;selection()}
    clockUI()
  },error)
  function panel(key) {
    for(const el of panels) el.setAttribute('aria-pressed',String(el.dataset.panel===key))
    for(const el of root.querySelectorAll('[data-pane]')) el.hidden=el.dataset.pane!==key
  }
  panels.forEach(button=>button.onclick=()=>panel(button.dataset.panel))
  function releaseUnused() {
    // The same decoded song is shared by many edits. Retain at most two
    // distinct recordings, including the one in the current project.
    const music=new Set()
    if(state.song) music.add(state.song.buffer)
    for(let i=past.length-1;i>=0;i--) {
      if(past[i].song) music.add(past[i].song.buffer)
      if(music.size>2) {past.splice(0,i+1);break}
    }
    const used=new Set([state,...past,...future].flatMap(s=>s.clips.map(c=>c.id)))
    for(const [id,a] of assets) if(!used.has(id)) {
      a.input?.dispose()
      if(a.frame) a.frame.width=a.frame.height=1
      assets.delete(id)
    }
  }
  function pending(active) {
    get('work').inert=active
    get('start').inert=active
    get('cancel').hidden=!active
    root.querySelector('progress').hidden=!active
    root.setAttribute('aria-busy',String(active))
  }
  function cancel() {
    playerUI.stop()
    if(task) {
      task.abort()
      info('Canceled. Your edit is unchanged.')
    }
  }
  get('cancel').onclick=cancel
  async function run(label,action) {
    if(task) return
    playerUI.stop()
    const controller=task=new AbortController()
    const progress=root.querySelector('progress')
    progress.removeAttribute('value')
    const report=v=>{if(!controller.signal.aborted) progress.value=v}
    info(label)
    pending(true)
    try {
      const result=await action(controller.signal,report)
      controller.signal.throwIfAborted()
      if(result?.blob) {
        downloadFile(result,status)
        if(status.dataset.kind==='success') info((result.note || 'Download started')+' · '+bytes(result.blob.size),'success')
      } else info(result || '','success')
    } catch(e) {if(!controller.signal.aborted) error(e.message || 'Could not complete this edit. Try another file.')}
    finally {
      task=null
      pending(false)
      if(status.dataset.kind==='error' && status.getBoundingClientRect().bottom<0)
        status.scrollIntoView({block:'nearest'})
    }
  }

  function clockUI() {
    const total=length(state.clips)
    get('time').max=total
    get('time').value=time
    get('clock').textContent=clock(time)+' / '+clock(total)
  }
  function selection() {
    const a=asset(),c=item()
    for(const [i,el] of Array.from(strip.children).entries()) el.setAttribute('aria-pressed',String(i===index))
    const button=strip.children[index]
    if(button.offsetLeft<strip.scrollLeft || button.offsetLeft+button.offsetWidth>strip.scrollLeft+strip.clientWidth)
      strip.scrollLeft=button.offsetLeft-(strip.clientWidth-button.offsetWidth)/2
    get('filename').textContent=a.name
    get('source').textContent=a.width+' × '+a.height+(a.duration?' · '+a.duration+' s · '+bytes(a.file.size):'')
    get('earlier').disabled=index===0
    get('later').disabled=index===state.clips.length-1
    get('remove').disabled=state.clips.length===1
    get('trim').hidden=!a.duration
    get('still').hidden=!!a.duration
    get('in').value=c.start
    get('out').value=round(c.start+c.duration)
    get('in').max=get('out').max=a.duration || 120
    const room=round((a.duration || 0)-c.duration)
    get('moment').parentElement.hidden=room<=0
    get('moment').max=Math.max(0,room)
    get('moment').value=c.start
    get('moment-value').textContent=c.duration+' s clip'
    get('hold').value=c.duration
    get('muted').parentElement.hidden=!a.sound
    get('pauses').hidden=!a.sound
    get('label').value=c.label
    for(const k of ['locked','muted']) get(k).checked=c[k]
    for(const k of ['x','y']) {
      get(k).value=Math.round(c[k]*100)
      get(k+'-value').textContent=get(k).value+'%'
    }
  }
  function captionUI() {
    cue=clamp(cue,0,Math.max(0,state.captions.length-1))
    const c=state.captions[cue]
    get('cue-panel').hidden=!c
    if(!c) return
    const total=length(state.clips)
    const outside=state.captions.some(v=>v.end>total)
    get('cue-info').hidden=!outside
    get('cue').replaceChildren(...state.captions.map((v,i)=>new Option((i+1)+' · '+clock(v.start)+' '+v.text.slice(0,24),i)))
    get('cue').value=cue
    get('cue-start').value=c.start
    get('cue-end').value=c.end
    get('cue-text').value=c.text
  }
  function controls() {
    const {style,song}=state
    for(const [key,value] of Object.entries(style)) {
      const el=get(key)
      if(!el) continue
      if(el.type==='checkbox') el.checked=value
      else if(el.value!==String(value)) el.value=value
      if(el.type==='range') get(key+'-value').textContent=value+'%'
    }
    looks.forEach(el=>el.setAttribute('aria-pressed',String(style.look===el.dataset.look)))
    get('compare-note').hidden=style.transition!=='compare'
    get('burn-note').hidden=style.burn
    const bpm=style.bpm || song?.tempo?.bpm
    get('track').textContent=(song?song.name+' · '+clock(song.buffer.duration)+' · ':'')+
      (bpm?bpm+' BPM'+(style.bpm?'':' estimated'):'Steady 120 BPM fallback')+
      (song && song.buffer.duration-style.offset<length(state.clips)?'. Music ends before the final frame.':'')
    get('song-panel').hidden=get('forget').hidden=!song
    get('song').textContent=song?'Replace music':'Add music'
    get('extract').disabled=!song && !state.clips.some(c=>assets.get(c.id).sound)
    get('count').textContent=state.clips.length+(state.clips.length===1?' clip':' clips')
    get('duration').textContent=length(state.clips)+' seconds'
    const size=dims()
    get('limit-settings').hidden=!style.compress
    get('limit-note').textContent=!style.compress?'':size.error ||
      'Up to '+size.width+' × '+size.height+' · '+Math.round(size.rate/1000)+' kbps video. A smaller limit can reduce detail. We check the final size before download.'
    get('export').disabled=!!size.error
    get('size').textContent=size.width+' × '+size.height
    get('undo').disabled=!past.length
    get('redo').disabled=!future.length
    updateSpeech()
    captionUI()
  }
  function render() {
    const total=length(state.clips)
    time=clamp(time,0,total)
    const current=timeline(state.clips).findIndex(c=>time<c.end)
    index=current<0?state.clips.length-1:current
    const scroll=strip.scrollLeft
    strip.replaceChildren(...state.clips.map((c,i)=>{
      const a=assets.get(c.id),button=document.createElement('button'),img=new Image()
      img.src=a.thumb
      img.alt=''
      button.title=a.name
      button.setAttribute('aria-label','Clip '+(i+1)+', '+a.name+', '+c.duration+' seconds'+(c.locked?', kept':''))
      button.append(img,(c.locked?'• ':'')+round(c.duration)+'s')
      button.onclick=()=>{
        index=i
        seek(currentStart()+Math.min(.55,c.duration/2))
        panel('clips')
      }
      return button
    }))
    strip.scrollLeft=scroll
    controls()
    selection()
    clockUI()
    playerUI.seek(state,time)
  }
  function seek(t) {
    time=clamp(t,0,length(state.clips))
    const i=timeline(state.clips).findIndex(c=>time<c.end)
    index=i<0?state.clips.length-1:i
    selection()
    clockUI()
    playerUI.seek(state,time)
  }
  function edit(change,focus=null,field=null) {
    playerUI.stop()
    const next=duplicate(state)
    try {
      change(next,next.clips[index])
      if(length(next.clips)>maxDuration || next.clips.length>maxClips)
        throw Error('Keep the edit within 48 clips and two minutes. Shorten a clip or choose a shorter reel.')
      if(!field || editing!==field) {
        past.push(state)
        if(past.length>32) past.shift()
      }
      editing=field
      future.length=0
      state=next
      releaseUnused()
      if(focus!==null) {
        index=clamp(focus,0,state.clips.length-1)
        time=currentStart()
      }
      info()
      render()
      return true
    } catch(e) {
      error(e.message)
      controls()
      selection()
      return false
    }
  }
  root.addEventListener('focusout',()=>editing=null)
  function history(from,to) {
    if(!from.length) return
    playerUI.stop()
    to.push(state)
    state=from.pop()
    index=clamp(index,0,state.clips.length-1)
    time=currentStart()
    editing=null
    info()
    render()
  }
  get('undo').onclick=()=>history(past,future)
  get('redo').onclick=()=>history(future,past)

  let pendingMix
  function receiveMix(buffer) {
    const song={name:'Ambient mix',buffer}
    if(!state.clips.length) {
      pendingMix=song
      info('Ambient mix ready. Choose photos or a video to use it as background music.')
    } else {
      if(state.song&&!confirm('Replace the current music with your ambient mix?')) return
      if(edit(s=>{s.song=song;s.style.offset=s.style.bpm=0})) panel('sound')
    }
  }
  function start(next,tab) {
    if(pendingMix) {
      next.song=pendingMix
      pendingMix=null
    }
    state=next
    index=time=cue=variation=0
    get('start').hidden=true
    get('work').hidden=false
    panel(tab)
    render()
  }
  function reset() {
    if(!confirm('Clear this edit and its history? Your original files will stay on your device.')) return
    playerUI.close()
    past.length=future.length=0
    state=project()
    releaseUnused()
    strip.replaceChildren()
    monitor.width=1
    get('work').hidden=true
    get('start').hidden=false
    info()
    get('reel').focus()
  }
  get('reset').onclick=reset
  function open(files,type) {
    if(!files.length) return
    run('Opening local media…',async(signal,report)=>{
      if(files.length>maxClips || (type==='add' && files.length+state.clips.length>maxClips))
        throw Error('Choose up to 48 photos and clips in total.')
      let room=budget-Array.from(assets.values()).reduce((n,a)=>n+a.bytes,0)
      const imports=[]
      try {
        for(const file of files) {
          signal.throwIfAborted()
          let a
          try {a=await openAsset(file,signal,room)} catch(e) {throw Error(file.name+' — '+e.message)}
          imports.push(clip(a))
          assets.set(a.id,a)
          room-=a.bytes
          if(room<0) throw Error('Too much media for this device. Try fewer or smaller items.')
          if(type==='quick' && !a.track) throw Error('Choose a video, or use Make a reel for photographs.')
          report(imports.length/files.length)
        }
        signal.throwIfAborted()
        if(type==='reel' || type==='quick') {
          const next=project(type==='quick')
          next.clips=imports
          if(type==='reel') arrange(next,assets)
          else next.style.quality=1080
          start(next,type==='reel'?'reel':'clips')
        } else {
          const ok=edit((s,c)=>{
            if(type==='replace') {
              const replacement=imports[0]
              replacement.duration=Math.min(c.duration,assets.get(replacement.id).duration || c.duration)
              s.clips[index]={...c,id:replacement.id,start:0,duration:replacement.duration,locked:true}
            } else s.clips.push(...imports)
          },type==='replace'?index:state.clips.length)
          if(!ok) throw Error(status.textContent)
        }
        return soundIssue || (type==='reel'?'Your first cut is ready. Try another pace or select a shot to fine-tune it.':'')
      } finally {releaseUnused()}
    })
  }
  get('files').onchange=e=>{
    const list=Array.from(e.target.files)
    e.target.value=''
    open(list,mode)
  }
  const mediaTypes=get('files').accept
  for(const key of ['quick','reel','add','replace']) get(key).onclick=()=>{
    mode=key
    get('files').accept=key==='quick'?'video/*,.mov,.mkv':mediaTypes
    get('files').multiple=key==='reel' || key==='add'
    get('files').click()
  }
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{
    e.preventDefault()
    const files=Array.from(e.dataTransfer.files)
    open(files,state.clips.length?'add':files.length===1 && files[0].type.startsWith('video/')?'quick':'reel')
  }
  get('example').onclick=()=>{
    const next=project()
    for(const poster of root.querySelectorAll('.vm-film canvas')) {
      const a=still(poster,'Coast '+(assets.size+1))
      assets.set(a.id,a)
      next.clips.push(clip(a))
    }
    next.song={name:'Coastal bells',buffer:example(),tempo:{bpm:120,phase:0}}
    Object.assign(next.style,{title:'The coast road',target:12,fit:'fill'})
    start(next,'reel')
    info('Example with four original prints and music.')
  }
  get('time').oninput=e=>seek(+e.target.value)
  get('play').onclick=()=>playerUI.play(state,time)
  get('guides').onchange=e=>get('guide').hidden=get('guide-info').hidden=!e.target.checked

  const api={root,get,status,assets,info,error,panel,run,edit,seek,currentStart,asset,item,dims,
    get state(){return state},get time(){return time},get index(){return index},
    get cue(){return cue},set cue(n){cue=n},vary(){return ++variation},captionUI}
  bindClips(api)
  bindDesign(api)
  bindSound(api)
  const updateSpeech=bindSpeech(api)
  bindCaptions(api)
  bindDownloads(api)
  pending(false)
  info(soundIssue)
  return {receiveMix,cancel(){cancel();playerUI.close()}}
}
