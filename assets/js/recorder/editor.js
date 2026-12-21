import {localTool} from '../shared/local.js'
import {bytes} from '../shared/controls.js'
import {clock} from '../transcription/model.mjs'
import {files} from '../noise/media.js'
import {rate} from '../noise/model.mjs'
import {inputs,allowInputs,listen} from './input.js'
import {openLibrary} from './storage.js'
import {workspace,library,bookmarks} from './view.js'
import {waveform} from './wave.mjs'
import {player} from './player.js'

export function voiceRecorder(root,send) {
  let capture,meta,db,position=0,parts=[],live=[],saved=Promise.resolve(),canSave=false,paused=false
  const tool=localTool(root,{key:'recorder',model:'RNNoise for optional cleanup',files,hosts:'jsDelivr',cacheKey:'noise',workspace,
    stop:()=>{capture?.stop();audio.pause()}})
  const {get,run,report}=tool
  const audio=root.querySelector('audio')
  get('remove').title='Remove the noise reduction model shared with Noise Remover'
  const playback=player(tool,audio,send,duration=>{
    timer(Math.round(duration*rate))
    labels()
  })
  const available=!!(navigator.mediaDevices?.getUserMedia&&window.AudioWorkletNode&&window.AudioContext)
  const storageHint='Originals and bookmarks are saved in this browser. Download a copy before clearing site data.'
  const noStorage='Local saving unavailable. Download your recording before leaving.'
  function timer(sample) {
    const el=get('time')
    el.firstChild.data=clock(sample/rate)
    el.lastChild.textContent='.'+Math.floor(sample/(rate/10))%10
  }
  function mode() {
    const active=!!capture,ready=playback.ready()
    get('title').hidden=get('mark').hidden=!active&&!ready
    get('device').hidden=get('start').hidden=active||ready
    get('new').hidden=get('play').hidden=!ready
    get('stop').hidden=get('pause').hidden=get('liveHint').hidden=!active
    get('list').inert=active
    root.querySelector('.local-model').hidden=active
    get('state').dataset.live=active
    get('start').disabled=get('devices').disabled=!available
    if(!available) get('device').hidden=true
    if(!active&&!ready) {
      timer(0)
      waveform(get('wave'),[],1)
      get('state').textContent=available?'Ready to record':'Microphone unavailable'
      get('detail').textContent='48 kHz · Mono'
      get('level').textContent='Up to 90 min'
      if(!available) report('Open this page in a current browser over HTTPS or localhost to record.','error')
    }
    labels()
  }
  function labels() {
    bookmarks(get,meta?.marks||[],playback.position,playback.ready()?playback.jump:null,refreshMarks=>{
      save()
      if(refreshMarks) labels()
    })
    playback.draw()
  }
  function reset() {
    playback.clear()
    meta=null
    parts=[];live=[];position=0
    get('name').value=''
    mode()
  }
  const discard=()=>!meta||canSave||confirm('This recording is only in this tab. Discard it without saving a copy?')

  async function usage() {
    try {
      const {quota,usage}=await navigator.storage.estimate()
      get('usage').textContent=bytes(Math.max(0,quota-usage))+' available to browser'
    } catch {get('usage').textContent=''}
  }
  async function list() {
    if(!db) return
    try {
      const records=await db.list()
      library(get('list'),records,meta?.id,open,remove)
      if(!meta||canSave) get('storage').textContent=storageHint
      usage()
    } catch {get('storage').textContent=noStorage}
  }
  function save(pcm) {
    if(!meta?.samples||!canSave) return
    const item=meta
    saved=db.save(item,pcm).then(()=>{
      if(meta===item&&!capture) return list()
    }).catch(error=>{
      if(meta!==item) return
      canSave=false
      get('storage').textContent=noStorage
      const note=error?noStorage:'The saved recording changed in another tab. Download your copy before leaving.'
      if(capture) capture.stop(note)
      else {report(note,'warning');list()}
    })
  }
  function open(item) {
    if(!discard()) return
    run(async signal=>{
      report('Opening recording…')
      const pcm=await db.load(item,signal)
      signal.throwIfAborted()
      meta=item;canSave=true
      get('name').value=meta.name
      try {await playback.load(item,pcm,signal)}
      finally {mode();await list()}
      return item.complete?'':'Recovered the last saved audio. The end may be missing.'
    })
  }
  function remove(item) {
    if(!confirm('Delete “'+item.name+'” and its bookmarks from this browser?')) return
    run(async()=>{
      await saved
      await db.remove(item.id)
      if(meta?.id===item.id) reset()
      await list()
      return 'Recording deleted.'
    })
  }
  function packet(data) {
    position=data.position
    timer(position)
    if(data.pcm) {
      meta.samples=position
      meta.parts++
      parts.push(new Blob([data.pcm]))
      save(data.pcm)
      get('detail').textContent=bytes(position*2+44)+' · '+(canSave?'Autosaving':'In this tab')
    } else if(data.paused!==undefined) {
      paused=data.paused
      get('pause').disabled=false
      get('pause').textContent=paused?'Resume':'Pause'
      get('state').textContent=paused?'Paused':'Recording'
      get('state').dataset.live=!paused
    } else {
      live.push(data.peak)
      if(live.length>160) live.shift()
      waveform(get('wave'),live,1)
      get('level').textContent=data.peak>=32760?'Clipping':data.peak?Math.round(20*Math.log10(data.peak/32768))+' dB':'Silent'
    }
  }
  function finish(note) {
    capture=null
    const pcm=new Blob(parts)
    parts=[]
    if(!pcm.size) {
      reset()
      report(note||'No audio captured. Record for a little longer.','error')
      return
    }
    run(async signal=>{
      report('Saving recording…')
      await saved
      meta.complete=true
      save()
      await saved
      try {
        await playback.load(meta,pcm,signal)
        if(note) report(note,'warning')
        else if(!canSave) report(noStorage,'warning')
        else return position>=5400*rate?'90 minute limit reached. Recording saved.':''
      } finally {mode()}
    })
  }
  get('devices').onclick=()=>run(async signal=>{
    report('Allow microphone access to list inputs…')
    await allowInputs(get('mic'),signal)
    return 'Choose an input, then press Record.'
  })
  get('start').onclick=()=>run(async signal=>{
    report('Waiting for microphone…')
    const next=await listen(get('mic').value,signal,packet,finish)
    signal.throwIfAborted()
    capture=next
    const now=new Date()
    const date=now.toLocaleDateString(undefined,{day:'numeric',month:'short'})
    const name='Voice '+date+' '+now.toTimeString().slice(0,8).replaceAll(':','-')
    meta={id:crypto.randomUUID(),created:now.getTime(),name,marks:[],samples:0,parts:0,complete:false}
    canSave=!!db
    paused=false
    get('name').value=meta.name
    get('pause').textContent='Pause'
    get('stop').disabled=get('pause').disabled=false
    get('state').textContent='Recording'
    get('detail').textContent=canSave?'Autosaving':'In this tab'
    get('level').textContent='Listening…'
    mode()
    inputs(get('mic')).catch(()=>{})
    return canSave?'':noStorage
  })
  get('pause').onclick=()=>{
    get('pause').disabled=true
    capture.pause(!paused)
  }
  get('stop').onclick=()=>{
    get('stop').disabled=get('pause').disabled=true
    capture.stop()
  }
  get('name').onchange=()=>{
    get('name').value=meta.name=get('name').value.trim()||meta.name
    save()
  }
  get('mark').onclick=()=>{
    meta.marks.push({sample:capture?position:playback.sample(),name:'Bookmark '+(meta.marks.length+1)})
    meta.marks.sort((a,b)=>a.sample-b.sample)
    labels()
    save()
  }
  get('new').onclick=()=>{
    if(!discard()) return
    reset();report('');refresh()
  }
  function refresh() {
    tool.refresh()
    if(!capture) {
      inputs(get('mic')).catch(()=>{})
      list()
    }
  }
  mode()
  window.addEventListener('beforeunload',event=>{
    if(meta&&!canSave) {
      event.preventDefault()
      event.returnValue=true
    }
  })
  inputs(get('mic')).catch(()=>{})
  openLibrary().then(store=>{db=store;list()}).catch(()=>{get('storage').textContent=noStorage})
  return {refresh,cancel:tool.cancel}
}
