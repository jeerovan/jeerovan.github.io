import {styleControls} from '../image/text-style.js'
import {makeLayer,pose,atFrame} from '../gif/art.js'
import {caption,heavy,palettes,fresh,catalog} from './catalog.js'
import {clamp} from './render.js'

export function layerTools(m) {
  const {$,f,btn,on,bind,set,show,label,change,active}=m
  const edge=()=>Math.min(m.s.width,m.s.height)
  const isText=l=>l?.kind==='text'
  const current=()=>atFrame(active(),m.index+1)
  m.patch=values=>{
    const l=active()
    if(!l || l.locked) return
    const keyed=l.keys.length && Object.keys(values).some(k=>Object.hasOwn(pose(l),k))
    if(keyed) {
      const frame=m.index+1
      let key=l.keys.find(k=>k.frame===frame)
      if(!key) {
        key={...pose(current()),frame}
        l.keys.push(key)
        l.keys.sort((a,b)=>a.frame-b.frame)
      }
      for(const k of Object.keys(pose(l))) if(k in values) key[k]=values[k]
    }
    Object.assign(l,values)
  }
  function update(key,v,group=key) {
    if (!active() || active().locked) return
    if (key==='size') v=clamp(v,.001,Math.min(3,6/(active().aspect || 1)))
    if (key==='aspect') v=Math.min(v,6/active().size)
    change(()=>m.patch({[key]:v}),group)
  }
  const style=styleControls($('.mm-type'),{
    active:()=>isText(active()) && !active().locked?active():null,
    size:()=>Math.max(1,Math.round(current().size*edge())),
    edit:(k,v)=>update(k,k==='size'?v/edge():k==='weight'?Number(v):v),extraFonts:{Anton:heavy}
  })
  m.radius=style.showRadius
  const textFields=['upper','fit','width','height','tracking','leading']
  const graphic={scale:'size',angle:'angle',opacity:'opacity',ink:'color',aspect:'aspect',thickness:'thickness',crop:'crop',gray:'gray',shadow:'shadow',strength:'amount'}
  for(const k of textFields) bind(k,v=>update(k,v))
  for(const [k,field] of Object.entries(graphic)) bind(k,v=>update(field,k==='scale'?v/100:v))
  for(const [name,palette] of Object.entries(palettes)) on('style-'+name,()=>change(()=>m.patch({...palette,bubble:name==='Bubble',colorGradient:false,bgGradient:false})))
  let preset
  const keys=[...Object.keys(caption()),'bubble'].filter(k=>!['text','kind','keys','x','y','locked','hidden','first','last','width','height','fade','effect'].includes(k))
  on('preset',()=>{
    preset=Object.fromEntries(keys.map(k=>[k,active()[k]]))
    btn('apply-style').disabled=false
    m.storeStyle(preset)
    m.notice('Style saved. Select another caption to apply it.')
  })
  m.restoreStyle=data=>{preset=data;btn('apply-style').disabled=!data}
  on('apply-style',()=>change(()=>m.patch(preset)))
  function insert(l) {
    m.selected=m.s.layers.push(l)-1
    m.mode=''
  }
  m.insert=insert
  function add(l) {
    change(()=>insert(l),null,true)
    if(isText(l)) f('captions').lastElementChild.querySelector('textarea').select()
  }
  on('caption',()=>add(caption('Your text')))
  on('bubble',()=>add(caption('Say something',50,50,65,32,'Bubble')))
  on('emoji',()=>add(Object.assign(caption(f('emoji-text').value || '😎',50,50,50,45,'Clean'),{size:.32})))
  on('graphic',()=>{
    const kind=f('graphic-kind').value
    if(kind==='image') return btn('sticker').click()
    add(makeLayer(kind,kind==='mask'?{color:'#171721'}:{}))
  })
  on('blank',()=>change(()=>{for(const l of m.s.layers) if(isText(l) && !l.locked) l.text=''}))
  on('copy-layer',()=>change(()=>{
    const l=structuredClone(active())
    l.locked=false
    l.y=l.y>85?l.y-9:l.y+9
    insert(l)
  },null,true))
  on('delete',()=>change(()=>m.s.layers.splice(m.selected,1),null,true))
  for(const [k,delta] of [['up',1],['down',-1]]) on(k,()=>change(()=>{
    const i=m.selected
    m.selected+=delta
    m.s.layers.splice(m.selected,0,...m.s.layers.splice(i,1))
  },null,true))
  on('lock',()=>change(()=>active().locked=!active().locked))
  on('hide',()=>change(()=>active().hidden=!active().hidden))
  on('center',()=>change(()=>m.patch({x:50,y:50})))
  on('reset-position',()=>change(()=>{
    const l=catalog.find(c=>c.name===m.s.layout)?.scene.layers[m.selected] || fresh().layers[0]
    m.patch({x:l.kind===active().kind?l.x:50,y:l.kind===active().kind?l.y:50,angle:0})
  }))
  for(const id of ['layer','timed']) bind(id,v=>m.select(+v))
  function captions() {
    const list=f('captions')
    list.replaceChildren()
    let n=0
    m.s.layers.forEach((l,i)=>{
      if(!isText(l)) return
      const label=document.createElement('label')
      const input=document.createElement('textarea')
      Object.assign(input,{maxLength:2000,dir:'auto',rows:2,placeholder:'Write a caption…'})
      input.dataset.index=i
      input.onfocus=()=>{m.mode='';m.select(i)}
      input.oninput=()=>{
        m.select(i)
        update('text',input.value,input)
      }
      label.append('Caption '+(++n),input)
      list.append(label)
    })
  }
  m.syncLayers=rebuild=>{
    const l=active(),text=isText(l),editable=l && !l.locked
    if(rebuild) captions()
    for(const input of f('captions').querySelectorAll('textarea')) {
      const item=m.s.layers[+input.dataset.index]
      input.readOnly=item.locked
      input.parentElement.classList.toggle('current',item===l)
      if(input.value!==item.text) input.value=item.text
    }
    const layers=m.s.layers
    for(const k of ['layer','timed']) {
      const picker=f(k)
      picker.disabled=!layers.length
      while(picker.length>layers.length) picker.remove(0)
      layers.forEach((item,i)=>{
        if(!picker[i]) picker.add(new Option('',i))
        const name=`${i+1}. ${item.kind} ${item.text?.slice(0,38) || ''}${item.hidden?' · hidden':''}${item.locked?' · locked':''}`
        if(picker[i].textContent!==name) picker[i].textContent=name
      })
      picker.selectedIndex=m.selected
    }
    show('style',editable && text)
    show('style-picks',editable && text)
    show('layer-tools',l)
    btn('pin-layer').hidden=!l
    show('graphic',editable && !text)
    if(!l) return
    btn('hide').textContent=l.hidden?'Show':'Hide'
    btn('lock').textContent=l.locked?'Unlock':'Lock'
    for(const k of ['hide','center','reset-position','delete']) btn(k).disabled=l.locked
    btn('up').disabled=l.locked || m.selected===layers.length-1
    btn('down').disabled=l.locked || !m.selected
    if(text) {
      style.sync()
      btn('apply-style').disabled=!preset
      for(const k of textFields) set(k,l[k])
    } else {
      const a=current(),picture=l.kind==='image',redact=['blur','pixelate'].includes(l.kind)
      for(const [k,field] of Object.entries(graphic)) set(k,k==='scale'?Math.round(a.size*100):a[field])
      for(const k of ['gray','crop']) label(k,picture)
      label('ink',!picture && !redact)
      label('thickness',['arrow','box','circle','stroke'].includes(l.kind))
      label('strength',redact || ['confetti','sparkles'].includes(l.kind))
      label('shadow',!redact)
      btn('cutout').hidden=!picture || !!m.assets.get(l.asset)?.frames
    }
  }
  on('cutout',()=>m.run('Preparing sticker…',async signal=>{
    const source=m.assets.get(active().asset)
    const edited=document.createElement('canvas')
    Object.assign(edited,{width:source.width,height:source.height})
    const ctx=edited.getContext('2d')
    ctx.drawImage(source,0,0)
    const ok=await m.ask('Cut out a sticker','Brush over areas to remove. Switch to Restore to paint them back.',(fields,c)=>{
      fields.innerHTML='<label>Brush size<input type="range" min="1" max="20" value="5"></label><label class="check"><input type="checkbox">Restore</label>'
      c.hidden=false
      Object.assign(c,{width:source.width,height:source.height})
      const redraw=()=>{const dst=c.getContext('2d');dst.clearRect(0,0,c.width,c.height);dst.drawImage(edited,0,0)}
      redraw()
      let last
      function paint(e) {
        if(!c.hasPointerCapture(e.pointerId)) return
        const r=c.getBoundingClientRect(),k=c.width/r.width
        const x=(e.clientX-r.left)*k,y=(e.clientY-r.top)*k
        const size=Math.min(c.width,c.height)*fields.querySelector('input').value/100
        const n=last?Math.ceil(Math.hypot(x-last.x,y-last.y)/size*2)+1:1
        for(let i=1;i<=n;i++) {
          ctx.save()
          ctx.beginPath()
          ctx.arc(x+(last?last.x-x:0)*(1-i/n),y+(last?last.y-y:0)*(1-i/n),size,0,Math.PI*2)
          ctx.clip()
          ctx.clearRect(0,0,c.width,c.height)
          if(fields.querySelector('[type=checkbox]').checked) ctx.drawImage(source,0,0)
          ctx.restore()
        }
        last={x,y}
        redraw()
      }
      c.onpointerdown=e=>{last=null;c.setPointerCapture(e.pointerId);paint(e)}
      c.onpointermove=paint
    })
    signal.throwIfAborted()
    if(ok) change(()=>active().asset=m.addAsset(edited),null,true)
  }))
}
