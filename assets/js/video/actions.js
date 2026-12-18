import {decode} from '../audio/recording.js'
import {exportAudio} from '../audio/export.js'
import {round,length,clamp,arrange,split,maxDuration,minClip,parseCaptions,subtitles,styleFile,readStyle} from './model.mjs'
import {copyMP4,canvas,smallDevice} from './media.js'
import {encode} from './export.js'
import {retryRate} from './compression.mjs'
import {renderer} from './render.js'
import {mix,detectTempo,trimPauses} from './sound.mjs'

const numeric=el=>{
  if(el.value==='' || !el.validity.valid) throw Error('Enter a value between '+el.min+' and '+el.max+'.')
  return +el.value
}
function pick(get,id,fileId,handler) {
  get(id).onclick=()=>get(fileId).click()
  get(fileId).onchange=e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(file) handler(file)
  }
}

export function bindClips(api) {
  const {get,asset,edit,currentStart,error,info}=api
  get('earlier').setAttribute('aria-label','Move clip earlier')
  get('later').setAttribute('aria-label','Move clip later')
  for(const [key,delta] of [['earlier',-1],['later',1]]) get(key).onclick=()=>{
    const i=api.index
    edit(s=>s.clips.splice(i+delta,0,...s.clips.splice(i,1)),i+delta)
  }
  get('remove').onclick=()=>edit(s=>s.clips.splice(api.index,1),api.index)
  get('split').onclick=()=>edit(s=>split(s.clips,api.index,api.time-currentStart()),api.index+1)
  function trim(from,to) {
    edit((_,c)=>{
      const start=from??numeric(get('in')),end=to??numeric(get('out'))
      if(start<0 || end>asset().duration || round(end-start)<minClip)
        throw Error('Keep at least 0.2 seconds within this clip.')
      Object.assign(c,{start:round(start),duration:round(end-start),locked:true})
    },api.index)
  }
  get('in').onchange=get('out').onchange=()=>trim()
  get('moment').oninput=e=>{
    // Slip the source under the existing cut without moving adjacent clips.
    edit((_,c)=>{c.start=round(+e.target.value);c.locked=true},null,e.target)
  }
  get('full').onclick=()=>trim(0,asset().duration)
  get('set-in').onclick=()=>trim(round(api.item().start+api.time-currentStart()),null)
  get('set-out').onclick=()=>trim(null,round(api.item().start+api.time-currentStart()))
  get('hold').onchange=e=>edit((_,c)=>{c.duration=numeric(e.target);c.locked=true},api.index)
  for(const key of ['locked','muted']) get(key).oninput=e=>edit((_,c)=>c[key]=e.target.checked)
  get('label').oninput=e=>edit((_,c)=>c.label=e.target.value,null,e.target)
  for(const key of ['x','y']) get(key).oninput=e=>edit((_,c)=>c[key]=+e.target.value/100,null,e.target)
  const canvas=get('canvas')
  let drag
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return
    const {width:w,height:h}=canvas.getBoundingClientRect()
    const a=asset(),scale=(api.state.style.fit==='fill'?Math.max:Math.min)(w/a.width,h/a.height)
    drag={id:e.pointerId,fromX:e.clientX,fromY:e.clientY,x:api.item().x,y:api.item().y,dx:w-a.width*scale,dy:h-a.height*scale}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId) return
    edit((_,c)=>{
      if(Math.abs(drag.dx)>1) c.x=clamp(drag.x+(e.clientX-drag.fromX)/drag.dx,0,1)
      if(Math.abs(drag.dy)>1) c.y=clamp(drag.y+(e.clientY-drag.fromY)/drag.dy,0,1)
    },null,drag)
  }
  canvas.onlostpointercapture=()=>drag=null
  get('threshold').value=-38
  get('gap').value=.65
  get('pad').value=.12
  get('threshold').oninput=()=>get('threshold-value').value=get('threshold').value
  get('threshold').oninput()
  get('silence').onclick=()=>{
    try {
      const gap=numeric(get('gap')),pad=numeric(get('pad'))
      if(2*pad>=gap) return error('Choose padding shorter than half the pause.')
      const parts=trimPauses(api.item(),asset().sound,+get('threshold').value,gap,pad)
      const saved=round(api.item().duration-length(parts))
      if(!parts.length || saved<.05) return info('No suitable pauses found. Adjust the threshold and try again.')
      if(edit(s=>s.clips.splice(api.index,1,...parts),api.index))
        info('Shortened by '+saved+' s. Play to review the cuts.','success')
    } catch(e) {error(e.message)}
  }
}

export function bindDesign(api) {
  const {get,assets,edit,root,run,info}=api
  function previewSplit() {
    const [first,second]=api.state.clips
    if(second) api.seek(first.duration+Math.min(second.duration*.425,1.2))
  }
  for(const key of ['ratio','fit','transition','motion','quality','title','outro','accent','captionStyle','position','burn']) {
    const el=get(key)
    el.oninput=()=>{
      edit(s=>{
        s.style[key]=el.type==='checkbox'?el.checked:typeof s.style[key]==='number'?+el.value:el.value
      },null,el.tagName==='SELECT' || el.type==='checkbox'?null:el)
      const total=length(api.state.clips)
      if(key==='title') api.seek(Math.min(.6,total/4))
      if(key==='outro') api.seek(total-Math.min(.6,total/4))
      if(key==='transition' && el.value==='compare') previewSplit()
    }
  }
  get('theme').onchange=e=>{
    const theme=e.target.value
    const presets={
      travel:{look:'calm',accent:'#f8d68a',transition:'dissolve',motion:true},
      birthday:{look:'beat',accent:'#ffce80',transition:'wipe',motion:false},
      memory:{look:'story',accent:'#fde8c6',transition:'dissolve',motion:true},
      reveal:{look:'calm',accent:'#ffffff',transition:'compare',motion:false},
      plain:{look:'calm',accent:'#ffffff',transition:'cut',motion:false}
    }
    edit(s=>{
      const previous=s.style.theme
      Object.assign(s.style,presets[theme],{theme})
      if(theme==='birthday' && !s.style.title) s.style.title='Happy birthday!'
      if(previous==='birthday' && s.style.title==='Happy birthday!') s.style.title=''
    })
    if(theme==='reveal') previewSplit()
  }
  function recut(look,changeStyle=true) {
    const variation=api.vary()
    if(api.state.clips.every(c=>c.locked)) {
      get('target').value=api.state.style.target
      return api.error('All clips have Keep timing selected. Unlock one to change its timing.')
    }
    if(edit(s=>{
      s.style.target=numeric(get('target'))
      if(changeStyle) {
        s.style.look=look
        s.style.motion=look==='calm'
        s.style.transition=look==='calm'?'dissolve':look==='story'?'wipe':'cut'
      }
      arrange(s,assets,variation)
    },0)) info('Created a '+length(api.state.clips)+' s cut. Play it or undo to go back.','success')
  }
  for(const el of root.querySelectorAll('[data-look]')) el.onclick=()=>recut(el.dataset.look)
  get('target').onchange=()=>recut(api.state.style.look,false)
  get('another').onclick=()=>{
    const keys=['calm','beat','story']
    recut(keys[(keys.indexOf(api.state.style.look)+1)%keys.length])
  }
  get('save').onclick=()=>run('Saving style…',()=>({name:'video-style.json',blob:new Blob([styleFile(api.state.style)],{type:'application/json'})}))
  pick(get,'load','style-file',file=>run('Opening style…',async signal=>{
    if(file.size>16000) throw Error('Choose a saved video style file.')
    const style=readStyle(await file.text())
    signal.throwIfAborted()
    edit(s=>Object.assign(s.style,style))
    return 'Style applied.'
  }))
}

export function bindSound(api) {
  const {get,assets,edit,run}=api
  function retime(state) {
    if(state.style.look==='beat') arrange(state,assets)
  }
  pick(get,'song','music-file',file=>run('Finding the beat…',async signal=>{
    const buffer=await decode(file,signal,(smallDevice()?48:96)*1024*1024)
    signal.throwIfAborted()
    const tempo=detectTempo(buffer)
    if(!edit(s=>{
      s.song={name:file.name,buffer,tempo}
      s.style.offset=s.style.bpm=0
      retime(s)
    })) throw Error(api.status.textContent)
    return tempo?'Estimated '+tempo.bpm+' BPM.':'No steady pulse found. Tap a tempo or use the default.'
  }))
  get('forget').onclick=()=>edit(s=>{s.song=null;s.style.offset=0})
  for(const key of ['music','original']) get(key).oninput=e=>edit(s=>s.style[key]=+e.target.value,null,e.target)
  get('duck').oninput=e=>edit(s=>s.style.duck=e.target.checked)
  get('offset').onchange=e=>edit(s=>{
    const offset=numeric(e.target)
    if(offset>=s.song.buffer.duration) throw Error('Choose a point before the end of the music.')
    s.style.offset=offset
    s.song={...s.song,tempo:detectTempo(s.song.buffer,offset)}
    retime(s)
  })
  get('bpm').onchange=e=>edit(s=>{
    const bpm=numeric(e.target)
    if(bpm && bpm<40) throw Error('Choose 40–240 BPM or 0 for automatic timing.')
    s.style.bpm=bpm
    retime(s)
  })
  let taps=[]
  get('tap').onclick=()=>{
    const now=performance.now()
    if(now-taps.at(-1)>1600) taps=[]
    taps.push(now)
    if(taps.length>6) taps.shift()
    if(taps.length<2) return api.info('Keep tapping to the beat.')
    get('bpm').value=clamp(Math.round((taps.length-1)*60000/(now-taps[0])),40,240)
    get('bpm').dispatchEvent(new Event('change'))
  }
}

export function bindCaptions(api) {
  const {get,edit,run,seek,captionUI}=api
  get('new-caption').onclick=()=>{
    if(api.state.captions.length>=250) return api.error('This video already has 250 captions.')
    const total=length(api.state.clips)
    const start=round(Math.min(api.time,total-minClip))
    api.cue=api.state.captions.length
    edit(s=>s.captions.push({start,end:round(Math.min(total,start+2)),text:'New caption'}))
    seek(start)
    get('cue-text').select()
  }
  get('cue').onchange=e=>{
    api.cue=+e.target.value
    captionUI()
    seek(api.state.captions[api.cue].start)
  }
  get('drop-cue').onclick=()=>edit(s=>s.captions.splice(api.cue,1))
  get('cue-text').oninput=e=>edit(s=>s.captions[api.cue].text=e.target.value,null,e.target)
  get('cue-start').onchange=get('cue-end').onchange=()=>{
    if(edit(s=>{
      const start=numeric(get('cue-start')),end=numeric(get('cue-end'))
      if(end<=start) throw Error('End the caption after it starts.')
      Object.assign(s.captions[api.cue],{start,end})
    })) seek(api.state.captions[api.cue].start)
  }
  pick(get,'import','sub-file',file=>run('Reading captions…',async signal=>{
    if(file.size>256000) throw Error('Use a subtitle file smaller than 256 KB.')
    const list=parseCaptions(await file.text())
    signal.throwIfAborted()
    api.cue=0
    edit(s=>s.captions=list)
    seek(list[0].start)
    return 'Loaded '+list.length+' captions. Undo to restore the old captions.'
  }))
  get('srt').onclick=()=>run('Saving subtitles…',()=>{
    const text=subtitles(api.state.captions,length(api.state.clips))
    return {name:'captions.srt',blob:new Blob([text],{type:'text/plain;charset=utf-8'})}
  })
}

export function bindDownloads(api) {
  const {run,get,dims,assets}=api
  get('compress').onchange=e=>api.edit(s=>s.style.compress=e.target.checked)
  // Preserve an unfinished limit so export cannot fall back to a larger value.
  get('limitMB').oninput=e=>api.edit(s=>s.style.limitMB=e.target.value,null,e.target)
  get('extract').onclick=()=>run('Mixing audio…',async(signal,report)=>{
    const buffer=await mix(api.state,assets,signal,44100)
    if(!buffer) throw Error('Unmute the clip or add music to export sound.')
    return exportAudio({buffer,clips:[{start:0,end:buffer.length}],settings:{format:'wav',fadeIn:0,fadeOut:0},name:'Video audio'},signal,p=>report(p/100))
  })
  get('cover').onclick=()=>run('Preparing frame…',async signal=>{
    const {width,height}=dims(),surface=canvas(width,height)
    const reader=renderer(api.state,assets,Math.max(width,height))
    try {
      await reader.draw(surface.getContext('2d'),api.time)
      signal.throwIfAborted()
      const blob=await new Promise(resolve=>surface.toBlob(resolve,'image/png'))
      if(!blob) throw Error('Could not save this frame.')
      return {name:'video-frame.png',blob}
    } finally {await reader.finish()}
  })
  get('export').onclick=()=>run('Preparing MP4…',async(signal,report)=>{
    const {clips,style,song,captions}=api.state,c=clips[0],asset=assets.get(c.id)
    const plan=dims(),duration=length(clips)
    if(plan.error) throw Error(plan.error)
    const {width,height,limit}=plan
    const name='Jeerovan-video.mp4'
    if(clips.length===1 && asset.file && asset.file.size<100*1024*1024 && asset.codec==='avc' && style.theme==='plain' &&
      !c.label && !style.title && !style.outro && !style.motion && !song && (!captions.length || !style.burn) && style.look!=='story' &&
      width===asset.width && height===asset.height && (style.original===100 || c.muted)) {
      try {
        const blob=await copyMP4(asset,c,signal,report)
        if(blob && (!limit || blob.size<=limit)) return {name,blob,note:'Original quality MP4'}
      } catch {signal.throwIfAborted()}
    }
    const audio=await mix(api.state,assets,signal)
    let bitrate=plan.rate
    for(let attempt=1;attempt<=3 && bitrate;attempt++) {
      signal.throwIfAborted()
      report(0)
      if(attempt>1) api.info('Reducing size to fit '+style.limitMB+' MB. Attempt '+attempt+' of 3…')
      const reader=renderer(api.state,assets,Math.max(width,height))
      try {
        const blob=await encode({width,height,duration,audio,draw:reader.draw,bitrate},signal,report)
        if(!limit || blob.size<=limit) return {name,blob,note:'Verified MP4 · '+width+' × '+height}
        bitrate=retryRate(plan,blob.size,bitrate)
      } finally {await reader.finish()}
    }
    throw Error('Could not fit the MP4 within '+style.limitMB+' MB. Choose a larger limit or shorten your edit.')
  })
}
