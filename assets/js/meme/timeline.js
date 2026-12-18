import {pose,range,atFrame} from '../gif/art.js'
import {downloadFile} from '../shared/controls.js'
import {caption} from './catalog.js'
import {frameAt,clamp} from './render.js'
import {subtitles,cues} from './output.js'

export function timeline(m) {
  const {$,btn,on,bind,f,set,show,change,active}=m
  let timer
  const count=()=>m.frames.length
  function seek(i) {
    m.stop()
    m.index=clamp(i,0,count()-1)
    m.refresh()
  }
  on('prev',()=>seek(m.index-1))
  on('next',()=>seek(m.index+1))
  bind('frame',v=>seek(v-1),'input')
  bind('detail',v=>f('frame').style.width=v*100+'%')
  m.stop=()=>{
    clearTimeout(timer)
    if(!m.playing) return
    m.playing=false
    btn('play').textContent='Play'
    m.draw()
  }
  on('play',()=>{
    if(m.playing) return m.stop()
    m.playing=true
    btn('play').textContent='Pause'
    const delay=m.s.duration*1000/count()
    if(m.index===count()-1) m.index=0
    const start=performance.now()-m.index*delay
    function tick() {
      const elapsed=performance.now()-start,i=Math.floor(elapsed/delay)
      if(i>=count() && m.s.repeat===-1) return seek(count()-1)
      m.index=i%count()
      m.draw()
      timer=setTimeout(tick,Math.max(5,(i+1)*delay-elapsed))
    }
    tick()
  })
  m.updateFrame=()=>{
    if(!m.s.animated) return
    const i=m.index+1
    set('frame',i)
    $('#mm-player output').value=`${i} / ${count()} · ${(m.frames[i-1].start/1000).toFixed(2)} / ${m.s.duration}s`
    const l=active()
    if(!l) return
    const [start,end]=range(l,count())
    btn('split-layer').disabled=i<=start || i>end
    btn('unkey').disabled=!l.keys.some(k=>k.frame===i)
    f('keys').textContent=`${(m.frames[start-1].start/1000).toFixed(2)} – ${(end*m.s.duration/count()).toFixed(2)} s`+
      (l.keys.length?' · Keyframes '+l.keys.map(k=>k.frame).join(', '):'')
  }
  on('animate',()=>{
    if(!m.s.animated) change(()=>m.s.animated=true)
    m.focus('motion')
  })
  const fields={from:'start',to:'end',offset:'offset',speed:'speed',loop:'loop',direction:'direction',transition:'transition'}
  for(const k of ['animated','duration','fps','repeat']) bind(k,v=>change(()=>m.s[k]=k==='repeat'?+v:v))
  for(const [k,key] of Object.entries(fields)) bind(k,v=>change(()=>{
    const p=m.panel()
    p[key]=v
    if(p.start*1000>=m.asset().duration || p.end && (p.end<=p.start || p.end*1000>m.asset().duration+1))
      throw new Error('Use a start before the end and stay within the clip.')
  }))
  on('freeze',()=>change(()=>{
    const p=m.panel()
    p.id=m.addAsset(frameAt(m.asset(),p,m.frames[m.index].start))
  },null,true))
  on('sync',()=>change(()=>{
    for(const p of m.s.panels) if(m.assets.get(p.id)?.frames) Object.assign(p,{offset:0,speed:1,start:0,end:0,direction:'Forward'})
  }))
  for(const k of ['first','last','in','out','fade','effect']) bind(k,v=>change(()=>{
    const l=active(),[a,b]=range(l,count())
    if(k==='in' || k==='first') Object.assign(l,{first:v,last:v>b?v:l.last})
    else if(k==='out' || k==='last') Object.assign(l,{first:Math.min(a,v),last:v===count()?0:v})
    else l[k]=v
  },k))
  on('split-layer',()=>change(()=>{
    const l=active(),copy=structuredClone(l)
    l.last=m.index
    copy.first=m.index+1
    m.insert(copy)
  },null,true))
  on('key',()=>change(()=>{
    const l=active(),frame=m.index+1
    if(!l.keys.some(k=>k.frame===frame)) l.keys.push({frame,...pose(atFrame(l,frame))})
    l.keys.sort((a,b)=>a.frame-b.frame)
  }))
  on('unkey',()=>change(()=>{
    const l=active()
    l.keys=l.keys.filter(k=>k.frame!==m.index+1)
  }))
  on('import-cues',()=>f('subtitles').click())
  m.pick('subtitles',([file])=>m.run('Reading subtitles…',async signal=>{
    if(file.size>512000) throw new Error('Choose a subtitle file under 512 KB.')
    const rows=cues(await file.text(),m.s)
    signal.throwIfAborted()
    change(()=>{
      for(const {first,last,text} of rows) m.insert({...caption(text,50,85,88,22,'Subtitle'),first,last})
      m.index=rows[0].first-1
      m.selected=m.s.layers.length-rows.length
    },null,true)
    return 'Added '+rows.length+' subtitle captions.'
  }))
  on('export-cues',()=>downloadFile({blob:subtitles(m.s),name:'captions.vtt'},$('[role=status]')))
  m.syncTime=()=>{
    const {s}=m,l=active()
    btn('animate').textContent=s.animated?'Timing':'Animate'
    show('player',s.animated)
    show('time',s.animated)
    for(const k of ['animated','duration','fps','repeat']) set(k,s[k])
    if(!s.animated) return
    f('frame').max=count()
    show('panel-motion',m.asset()?.frames)
    show('layer-time',l && !l.locked)
    for(const [k,key] of Object.entries(fields)) set(k,m.panel()[key])
    if(!l) return
    for(const opt of f('effect').options) opt.hidden=l.kind!=='text' && ['type','glow','party'].includes(opt.value)
    const [a,b]=range(l,count())
    for(const k of ['in','out','first','last']) {
      Object.assign(f(k),{min:1,max:count()})
      set(k,k==='in' || k==='first'?a:b)
    }
    set('fade',l.fade)
    set('effect',l.effect)
    Object.assign($('.mm-range div').style,{left:(a-1)*100/count()+'%',right:(count()-b)*100/count()+'%'})
  }
}
