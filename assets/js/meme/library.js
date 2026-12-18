import {catalog,fresh,panel,caption,matching,builtin} from './catalog.js'
import {paint,framesFor,clamp} from './render.js'
import {openMedia,readProject} from './files.js'
import {makeLayer} from '../gif/art.js'
import {bytes} from '../shared/controls.js'
import {storage} from './storage.js'

export function library(m) {
  const {$,btn,on,bind,f,change,run,ask,assets}=m
  const gallery=$('.mm-gallery')
  f('group').setAttribute('aria-label','Template category')
  const text=l=>l.kind==='text'
  const local=storage(m)
  const thumbs=new Map()
  m.resetThumbs=()=>thumbs.clear()
  function choose(entry) {
    const next=fresh(entry),previous=m.s
    if(m.dirty) {
      const own=previous.panels.filter(p=>!builtin(p.id))
      own.slice(0,next.panels.length).forEach((p,i)=>next.panels[i]={...p})
      const old=previous.layers.filter(text)
      next.layers.filter(text).forEach((l,i)=>{l.text=old[i]?.text || ''})
      next.layers.push(...old.slice(next.layers.filter(text).length),...previous.layers.filter(l=>!text(l)))
      if(previous.animated && own.length) Object.assign(next,{animated:true,fps:previous.fps,duration:previous.duration})
    }
    const dirty=m.dirty
    change(()=>{Object.assign(m,{s:next,selected:0,pi:0,index:0,mode:''})},null,true)
    m.dirty=dirty
    local.recent(entry.name)
  }
  m.gallery=()=>{
    gallery.replaceChildren()
    const group=f('group').value
    const list=group==='recent'?local.names(group).map(n=>catalog.find(e=>e.name===n)).filter(Boolean):catalog
    for(const entry of list) {
      const {name,scene:s}=entry,n=s.panels.length
      if(!matching(entry,f('search').value) || group==='one' && n>1 || group==='more' && n<2 ||
        group==='motion' && !s.animated || group==='fav' && !local.names(group).includes(name)) continue
      let button=thumbs.get(name)
      if(!button) {
        button=document.createElement('button')
        const c=document.createElement('canvas'),small=document.createElement('small')
        c.width=240;c.height=Math.round(240*s.height/s.width)
        paint(c,s,assets,framesFor(s))
        const slots=s.layers.filter(text).length
        small.textContent=`${n} panel${n===1?'':'s'} · ${slots} slot${slots===1?'':'s'}${s.animated?' · ▶':''}`
        button.append(c,name,small)
        button.onclick=()=>{
          try {
            choose(entry)
            if(innerWidth<=848) $('.mm-grid').scrollIntoView()
          } catch(e){m.notice(e.message,'error')}
        }
        thumbs.set(name,button)
      }
      button.classList.toggle('current',m.s.layout===name)
      gallery.append(button)
    }
    if(!gallery.childElementCount) gallery.textContent=group==='fav'?'Mark a template as a favorite to see it here.':group==='recent'?'Choose a layout to get started.':'No match. Try “cat”, “before” or “comic”.'
  }
  bind('search',m.gallery,'input')
  bind('group',m.gallery)
  on('star',()=>{local.star(m.s.layout);m.gallery();m.refresh()})
  const panelFields={mode:'fit','scale-panel':'zoom','pan-x':'x','pan-y':'y',filter:'filter'}
  const layoutFields={cols:'columns',split:'split',gap:'gap',margin:'margin',left:'left',top:'top',bottom:'bottom',right:'right',background:'color',transparent:'transparent'}
  for(const [key,field] of Object.entries(panelFields)) bind(key,v=>change(()=>m.panel()[field]=v,key))
  for(const [key,field] of Object.entries(layoutFields)) bind(key,v=>change(()=>m.s[field]=v,key))
  bind('panel',v=>{m.pi=+v;m.refresh()})
  on('rotate',()=>change(()=>m.panel().rotate=(m.panel().rotate+90)%360))
  on('flip',()=>change(()=>m.panel().flip=!m.panel().flip))
  on('uncrop',()=>change(()=>Object.assign(m.panel(),{zoom:100,x:0,y:0,rotate:0,flip:false,fit:'Fit'})))
  on('remove-panel',()=>change(()=>m.s.panels.splice(m.pi,1),null,true))
  on('swap',()=>change(()=>{
    const a=m.s.panels,i=m.pi,j=(i+1)%a.length
    ;[a[i],a[j]]=[a[j],a[i]]
    m.pi=j
  }))
  m.syncLibrary=()=>{
    const {s}=m,n=s.panels.length
    for(const [name,b] of thumbs) b.classList.toggle('current',name===s.layout)
    btn('star').textContent=local.names('fav').includes(s.layout)?'★ Saved':'☆ Favorite'
    for(const [key,field] of Object.entries(panelFields)) m.set(key,m.panel()[field])
    for(const [key,field] of Object.entries(layoutFields)) m.set(key,s[field])
    if(f('panel').length!==n) {
      f('panel').replaceChildren(...s.panels.map((p,i)=>new Option('Panel '+(i+1),i)))
    }
    m.set('panel',m.pi)
    btn('remove-panel').disabled=btn('swap').disabled=n===1
    btn('add-panel').disabled=n>=12
    m.label('split',Math.min(s.columns,n)===2 || Math.ceil(n/s.columns)===2)
    for(const k of ['draw','pan','sample']) btn(k).classList.toggle('current',m.mode===k)
    m.canvas.style.cursor=m.mode==='pan'?'grab':m.mode?'crosshair':'move'
  }
  function setTiming(s,a) {
    s.animated=true
    s.duration=clamp(Math.round(a.duration/10)/100,.1,30)
    s.fps=clamp(Math.round((a.count || a.frames.length)/s.duration),1,30)
  }
  function remap(scene,media) {
    const ids=new Map()
    for(const [id,a] of media) ids.set(id,m.addAsset(a))
    for(const p of scene.panels) if(ids.has(p.id)) p.id=ids.get(p.id)
    for(const l of scene.layers) if(l.kind==='image') l.asset=ids.get(l.asset)
  }
  async function discard() {
    return !m.dirty || await ask('Replace this meme?','Save a project first to keep a portable copy.',null,'Replace')
  }
  m.openProject=async(file,signal)=>{
    const {scene,assets:media}=await readProject(file,signal)
    if(signal.aborted || !await discard()) return
    signal.throwIfAborted()
    change(()=>{
      remap(scene,media)
      Object.assign(m,{s:scene,pi:0,selected:0,index:0,mode:''})
    },null,true)
    return 'Editable project opened.'
  }
  on('reset',()=>run('Starting over…',async signal=>{
    if(!await discard()) return
    signal.throwIfAborted()
    change(()=>Object.assign(m,{s:fresh(),index:0,pi:0,selected:0,mode:'',zoom:1}),null,true)
    m.dirty=false
    f('search').value=''
    f('group').value='all'
    m.gallery()
  }))
  async function motion(item,file,signal) {
    let {asset:a,format}=item
    let mode,slider
    const accepted=await ask(format+' · '+bytes(file.size),
      `Working copy · ${a.width} × ${a.height} px · ${a.frames.length} frames · ${(a.duration/1000).toFixed(2)} s. Up to 30 seconds and 240 output frames. Captions baked into media cannot be edited. GIF has no sound.`,
      (fields,c)=>{
        fields.innerHTML='<label>Use as<select><option>Animation</option><option>Still frame</option></select></label><label>Preview frame <output></output><input type="range" min="1" value="1"></label>'
        mode=fields.querySelector('select')
        slider=fields.querySelector('input')
        slider.max=a.frames.length
        c.hidden=false
        c.width=a.width;c.height=a.height
        slider.oninput=()=>{
          fields.querySelector('output').value=slider.value
          const ctx=c.getContext('2d')
          ctx.clearRect(0,0,c.width,c.height)
          ctx.drawImage(a.frames[slider.value-1].canvas,0,0)
        }
        slider.oninput()
      })
    signal.throwIfAborted()
    if(!accepted) return false
    if(mode.selectedIndex) item.asset=a.frames[slider.value-1].canvas
    return true
  }
  async function importFiles(files,kind,signal,progress) {
    const items=[]
    if(!files.length || files.length>12) throw new Error('Choose 1 to 12 files.')
    let total=0
    for(const file of files) {
      const head=await file.slice(4,42).text()
      signal.throwIfAborted()
      if(files.length>1 && head.startsWith('{"format":"Jeerovan ')) {
        throw new Error('Open one editable project or template at a time. Add pictures separately.')
      }
      if(head.startsWith('{"format":"Jeerovan meme ')) return m.openProject(file,signal)
      const item=await openMedia(file,signal,progress)
      signal.throwIfAborted()
      if(!item.asset) {
        const {data}=item
        if(!await ask('Import editable layers?',`${data.layers.length} layers · ${data.count} frames. Background pictures from GIF Maker are excluded.`)) return
        signal.throwIfAborted()
        change(()=>{
          const scene={panels:[],layers:data.layers.map(l=>text(l)?{...caption(),...l}:l)}
          remap(scene,data.assets)
          if(!m.dirty) m.s.layers=[]
          for(const l of scene.layers) m.insert(l)
          if(data.count>1) setTiming(m.s,data)
        },null,true)
        return 'Layers added.'
      }
      if(item.asset.frames && !await motion(item,file,signal)) return
      const a=item.asset
      total+=a.width*a.height*(a.frames?.length || 1)
      if(total>48000000) throw new Error('Choose fewer or smaller images.')
      items.push(item)
    }
    let sequence=false
    if(items.length>1 && items.every(t=>!t.asset.frames)) {
      let select
      if(!await ask('Use '+items.length+' pictures','Choose how to arrange your pictures.',fields=>{
        fields.innerHTML='<select aria-label="Arrange pictures"><option>Panels</option><option>Slideshow</option></select>'
        select=fields.firstChild
      })) return
      sequence=!!select.selectedIndex
    }
    signal.throwIfAborted()
    if(sequence) {
      const {width:w,height:h}=items[0].asset,k=Math.min(1,1024/Math.max(w,h))
      const width=Math.max(1,Math.round(w*k)),height=Math.max(1,Math.round(h*k))
      const frames=items.map(({asset:a})=>{
        const canvas=Object.assign(document.createElement('canvas'),{width,height})
        const ratio=Math.min(width/a.width,height/a.height)
        canvas.getContext('2d').drawImage(a,(width-a.width*ratio)/2,(height-a.height*ratio)/2,a.width*ratio,a.height*ratio)
        return {canvas,delay:1000}
      })
      items.splice(0,items.length,{asset:{frames,width,height,duration:frames.length*1000}})
    }
    const {s}=m
    change(()=>{
      if(!m.dirty && kind==='media') {
        if(s.layout===catalog[0].name) {
          s.width=items[0].asset.width
          s.height=items[0].asset.height
        }
        for(const l of s.layers) if(text(l)) l.text=''
      }
      let i=kind==='add'?s.panels.length:m.pi
      for(const {asset:a} of items) {
        const id=m.addAsset(a)
        if(kind==='overlay') {
          const aspect=a.height/a.width
          m.insert(makeLayer('image',{asset:id,aspect,size:.45/Math.max(1,aspect)}))
        } else {
          if(i===s.panels.length && i===1) s.columns=2
          s.panels[i]=panel(id)
          m.pi=i++
        }
        if(a.frames && (!s.animated || kind==='media' && items.length===1)) {
          setTiming(s,a)
          m.index=0
        }
      }
    },null,true)
    if(innerWidth<=848) $('.mm-grid').scrollIntoView()
    return items.map(({format,asset:a,reduced})=>(format || 'Slideshow')+(reduced?' · scaled down':'')+' · '+a.width+' × '+a.height+' px').join(' / ')
  }
  m.pick=(id,fn)=>f(id).onchange=()=>{
    const files=[...f(id).files]
    f(id).value=''
    if(files.length) fn(files)
  }
  let purpose='media'
  for(const [name,kind] of Object.entries({choose:'media',import:'media',replace:'replace','add-panel':'add',camera:'snap',sticker:'overlay',load:'load'})) {
    on(name,()=>{
      purpose=kind
      f('media').accept=name==='import'?'':'image/*,video/*,.heic,.heif'
      f(['snap','overlay','load'].includes(kind)?kind:'media').click()
    })
  }
  const open=(files,kind='media')=>run('Opening media…',(signal,progress)=>importFiles(files,kind,signal,progress))
  for(const id of ['media','snap','overlay','load']) m.pick(id,files=>open(files,purpose==='snap'?'media':purpose))
  m.root.ondragover=e=>e.preventDefault()
  m.root.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length) open([...e.dataTransfer.files])}
  document.addEventListener('paste',e=>{
    if(m.root.hidden || e.target.closest?.('input,textarea,[contenteditable]') || !e.clipboardData.files.length) return
    e.preventDefault()
    open([...e.clipboardData.files])
  })
  btn('paste').hidden=!navigator.clipboard?.read
  on('paste',()=>run('Reading clipboard…',async(signal,progress)=>{
    for(const item of await navigator.clipboard.read()) {
      const type=item.types.find(t=>t.startsWith('image/'))
      if(type) return importFiles([new File([await item.getType(type)],'pasted',{type})],'media',signal,progress)
    }
    throw new Error('Copy an image first, or choose one from your device.')
  }))
}
