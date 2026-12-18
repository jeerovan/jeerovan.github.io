import {time,parseTime,frames,length} from './timeline.mjs'
import {audible,endOf} from './mix.js'
import {block} from './wave.js'

// All overview rows share the same time scale, even when a track is muted.
function draw(canvas,track,span,selected) {
  const width=canvas.width=1200,height=canvas.height=84
  const ctx=canvas.getContext('2d')
  const ratio=width/span
  ctx.fillStyle=selected?'#f9f8ee':'#eae0ca'
  ctx.fillRect(track.start*ratio,0,Math.max(1,length(track.state.clips)*ratio),height)
  ctx.fillStyle=selected?'#205448':'#75634a'
  let at=track.start
  for(const clip of track.state.clips) {
    const size=clip.end-clip.start
    const start=Math.floor(at*ratio),end=Math.ceil((at+size)*ratio)
    for(let x=start;x<end;x++) {
      const a=Math.floor((clip.start+Math.max(0,x/ratio-at))/block)
      const b=Math.ceil(Math.min(clip.end,clip.start+(x+1)/ratio-at)/block)
      let peak=0
      for(let i=a;i<b;i++) peak=Math.max(peak,track.graph[i])
      const h=Math.max(1,Math.min(1,peak)*40)
      ctx.fillRect(x,height/2-h,1,2*h)
    }
    if(at!==track.start) ctx.fillRect(start,0,2,height)
    at+=size
  }
}

export function trackList(get,tracks,activate,stop,changed) {
  let span=0,active
  const rows=get('tracks')
  function info() {
    const enabled=tracks.filter(audible)
    const total=Math.max(0,...enabled.map(endOf))
    get('mix-time').textContent='Mix · '+time(total)
    get('mix').disabled=get('combined').disabled=!total
    get('mix-status').textContent=total?'':'Unmute a track with volume above zero to mix.'
    for(const [i,row] of Array.from(rows.children).entries()) {
      const track=tracks[i]
      row.classList.toggle('muted',!audible(track))
      row.querySelector('small').textContent=time(track.start)+' · '+Math.round(track.volume*100)+'%'
      const mute=row.lastElementChild
      mute.textContent=track.muted?'Unmute':'Mute'
      mute.setAttribute('aria-label',mute.textContent+' track '+(i+1))
    }
  }
  function render(track) {
    active=track
    get('offset').removeAttribute('aria-invalid')
    if(!track || get('mixer').hidden) {
      rows.replaceChildren()
      get('mix-status').textContent=''
      return
    }
    span=Math.max(...tracks.map(endOf))
    get('offset').value=time(active.start)
    get('volume').value=Math.round(active.volume*100)
    get('volume-value').textContent=get('volume').value+'%'
    get('editing').textContent='Editing track '+(tracks.indexOf(active)+1)+' · '+active.name
    rows.replaceChildren(...tracks.map((item,i)=>{
      const row=document.createElement('div')
      const pick=document.createElement('button'),mute=document.createElement('button')
      const label=document.createElement('span'),name=document.createElement('strong')
      const lane=document.createElement('span'),canvas=document.createElement('canvas')
      name.textContent=(i+1)+'. '+item.name
      label.append(name,document.createElement('small'))
      lane.className='au-lane'
      lane.append(canvas)
      pick.append(label,lane)
      pick.title='Edit '+item.name
      pick.setAttribute('aria-label','Edit track '+(i+1)+' '+item.name)
      pick.setAttribute('aria-pressed',item===active)
      pick.onclick=()=>{if(item!==active) activate(item)}
      mute.onclick=()=>{
        stop()
        item.muted=!item.muted
        changed()
        info()
      }
      draw(canvas,item,span,item===active)
      row.append(pick,mute)
      return row
    }))
    info()
  }
  function cursor(frame) {
    rows.classList.toggle('playing',frame!==null)
    if(frame!==null) {
      rows.style.setProperty('--play-position',Math.min(100,100*frame/span)+'%')
      get('mix-time').textContent=time(frame)+' / '+time(Math.max(...tracks.filter(audible).map(endOf)))
    } else if(rows.children.length) info()
  }
  get('volume').oninput=e=>{
    stop()
    active.volume=+e.target.value/100
    get('volume-value').textContent=e.target.value+'%'
    changed()
    info()
  }
  const offset=get('offset')
  offset.onfocus=()=>{stop();offset.select()}
  offset.onkeydown=e=>{if(e.key==='Enter') offset.blur()}
  offset.onchange=()=>{
    try {
      const at=parseTime(offset.value)
      if(at>frames(3600)) throw Error('Start within the first hour of the mix.')
      active.start=at
      changed()
      render(active)
    } catch(e) {
      offset.setAttribute('aria-invalid','true')
      get('mix-status').textContent=e.message
    }
  }
  return {render,cursor}
}
