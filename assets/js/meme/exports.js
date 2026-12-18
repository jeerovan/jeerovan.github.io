import {bytes,downloadFile} from '../shared/controls.js'
import {motionSize,still,bitmap,batch,csv,variant,gif} from './output.js'
import {record,videoType} from './video.js'
import {openMedia} from './files.js'

export function exportsPanel(m,sendPhotos) {
  const {$,f,on,btn,set,bind,run,label}=m
  let photos=[],sound
  const format=()=>f('format').value
  const animate=()=>['gif','webm','mp4'].includes(format())
  const status=$('[role=status]')
  const canShare=!!navigator.share && !!navigator.canShare
  btn('share').hidden=!canShare
  btn('copy').hidden=!navigator.clipboard?.write || !window.ClipboardItem
  btn('copy-text').hidden=!navigator.clipboard?.writeText
  set('quality',92)
  set('volume',100)
  set('ratio-lock',true)
  const webp=document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')
  function settings() {
    const limit=f('limit')
    if(!limit.validity.valid) throw new Error('Enter a positive file size.')
    return {type:format(),quality:+f('quality').value,matte:f('matte').value,
      limit:limit.value?Math.floor(+limit.value*(f('unit').value==='KB'?1000:1000000)):Infinity,
      shrink:f('shrink').checked}
  }
  for(const k of ['w','h']) bind(k,v=>m.change(()=>{
    const {s}=m,ratio=s.width/s.height
    if(k==='w') {s.width=v;if(f('ratio-lock').checked) s.height=Math.max(1,Math.round(v/ratio))}
    else {s.height=v;if(f('ratio-lock').checked) s.width=Math.max(1,Math.round(v*ratio))}
  }))
  bind('ratio',v=>{
    if(v==='custom') return f('w').focus()
    m.change(()=>{
      const [width,height]=v==='source'?[m.asset().width,m.asset().height]:v.split('x').map(Number)
      Object.assign(m.s,{width,height})
    })
  })
  bind('guides',v=>$('.mm-guide').hidden=!v)
  on('export',()=>m.focus('output'))
  bind('format',()=>{f('size').textContent='';m.syncOutput()})
  bind('audio',()=>m.syncOutput())
  on('audio-file',()=>f('sound').click())
  m.pick('sound',([file])=>{
    if(file.size>64000000) return m.notice('Choose a sound file under 64 MB.','error')
    sound=file
    set('audio','file')
    m.syncOutput()
    m.notice('Using '+file.name)
  })
  function save(blob,name,signal) {
    signal.throwIfAborted()
    downloadFile({blob,name},status)
    if(status.dataset.kind==='error') throw new Error(status.textContent)
  }
  async function create(action,signal,progress) {
    const {s,assets,index}=m
    const options=settings()
    if(['copy','pdf','bare'].includes(action)) Object.assign(options,{type:'png',limit:Infinity})
    const {type}=options
    let result
    if(type==='gif') result=await gif(s,assets,options.limit,signal,progress)
    else if(['mp4','webm'].includes(type)) {
      const audio=f('audio').value
      if(audio==='file' && !sound) throw new Error('Choose a sound file or mute the video.')
      const track=audio==='original'?{file:m.asset().clip,panel:m.panel()}:audio==='file'?{file:sound}:null
      result=await record(s,assets,{...options,sound:track,volume:+f('volume').value},signal,progress)
    } else result=await still(action==='bare'?{...s,layers:[]}:s,assets,index,options,signal)
    signal.throwIfAborted()
    const {blob,width,height}=result
    const name=(action==='bare'?'blank':'meme')+'.'+type
    const file=new File([blob],name,{type:blob.type})
    f('size').textContent=`Last export · ${width} × ${height} px · ${bytes(blob.size)}`
    if(action==='pdf') {sendPhotos([file]);return}
    if(action==='copy') {
      await navigator.clipboard.write([new ClipboardItem({'image/png':blob})])
      return 'PNG copied.'
    }
    if(action==='share') {
      if(!navigator.canShare({files:[file]})) throw new Error('File sharing unavailable. Use Download.')
      if(navigator.userActivation && !navigator.userActivation.isActive &&
        !await m.ask('Ready to share',name+' · '+bytes(file.size),null,'Share file')) return
      signal.throwIfAborted()
      await navigator.share({files:[file]})
      return 'File shared.'
    }
    save(blob,name,signal)
    return 'Download started · '+bytes(blob.size)
  }
  for(const k of ['download','share','copy','bare','pdf']) on(k,()=>run('Preparing export…',(signal,p)=>create(k,signal,p)))
  on('copy-text',()=>run('Copying…',async()=>{
    const text=m.s.layers.filter(l=>l.kind==='text' && !l.hidden).map(l=>l.text).join('\n')
    if(!text.trim()) throw new Error('Add a caption first.')
    await navigator.clipboard.writeText(text)
    return 'Captions copied.'
  }))
  on('full',()=>run('Rendering…',async()=>{
    await m.ask('Full size',m.s.width+' × '+m.s.height+' px · Scroll to inspect the image.',(_,c)=>{
      c.hidden=false
      c.className='actual'
      const image=bitmap(m.s,m.assets,m.index)
      c.width=image.width;c.height=image.height
      c.getContext('2d').drawImage(image,0,0)
    },'Done')
  }))
  for(const k of ['csv','batch-images']) on(k,()=>f(k).click())
  m.pick('csv',([file])=>run('Opening CSV…',async signal=>{
    if(file.size>512000) throw new Error('Choose a CSV under 512 KB.')
    const data=await file.text()
    signal.throwIfAborted()
    set('rows',data)
  }))
  m.pick('batch-images',files=>{
    photos=files
    f('batch-count').textContent=files.length+' photos selected'
  })
  on('clear-batch',()=>{photos=[];set('rows','');set('row',1);f('batch-count').textContent='No photos selected.'})
  const rows=()=>f('rows').value.trim()?csv(f('rows').value):[]
  on('preview-row',()=>run('Previewing…',async(signal,p)=>{
    const i=+f('row').value-1,data=rows()
    if(!data[i] && !photos[i] || data.length && photos.length && data.length!==photos.length) throw new Error('Check the row number and photo count.')
    const scene=data.length?variant(m.s,data[i]):structuredClone(m.s),media=new Map(m.assets)
    if(photos[i]) {
      const {asset}=await openMedia(photos[i],signal,p)
      if(!asset || asset.frames) throw new Error('Choose a still photo.')
      scene.panels[0].id='batch'
      media.set('batch',asset)
    }
    signal.throwIfAborted()
    await m.ask('Row '+(i+1),'Preview only.',(_,c)=>{
      const img=bitmap(scene,media,m.index)
      c.width=img.width;c.height=img.height;c.hidden=false
      c.getContext('2d').drawImage(img,0,0)
    },'Done')
  }))
  for(const id of ['zip','frames']) on(id,()=>run('Making ZIP…',async(signal,progress)=>{
    const all=id==='frames',data=all?[]:rows()
    if(!all && !data.length && !photos.length) throw new Error('Enter caption rows or choose some photos.')
    const options=settings()
    if(animate() || all) options.type='png'
    if(all) options.limit=Infinity
    const {blob,skipped}=await batch(m.s,m.assets,m.index,data,all?[]:photos,options,signal,progress)
    save(blob,(all?'frames':'memes')+'.zip',signal)
    return skipped?skipped+' skipped. See errors.txt in the ZIP.':'ZIP downloaded · '+bytes(blob.size)
  }))
  let animated=false
  m.syncOutput=()=>{
    const {s}=m
    set('w',s.width);set('h',s.height)
    const ratio=s.width+'x'+s.height
    set('ratio',[...f('ratio').options].some(o=>o.value===ratio)?ratio:'custom')
    f('ratio').options[1].disabled=!m.asset()
    const original=!!m.asset()?.clip && m.panel().direction==='Forward'
    f('audio').options[1].disabled=!original
    if(!original && f('audio').value==='original') set('audio','mute')
    for(const option of f('format').options) {
      const k=option.value
      option.hidden=k==='webp'?!webp:k==='gif'?!s.animated:['mp4','webm'].includes(k)?!s.animated || !videoType(k,f('audio').value!=='mute'):false
      option.disabled=option.hidden
    }
    if(animated!==s.animated || f('format').selectedOptions[0]?.hidden) set('format',s.animated?'gif':'png')
    animated=s.animated
    label('quality',['jpeg','webp'].includes(format()))
    label('matte',['jpeg','mp4','webm'].includes(format()))
    label('shrink',!animate())
    btn('download').textContent='Download '+format().toUpperCase()
    if(animate()) {
      const {width,height,frames}=motionSize(s)
      const video=format()!=='gif'
      const size=video?Math.max(2,width&~1)+' × '+Math.max(2,height&~1):'Up to '+width+' × '+height
      const sound=video && f('audio').value!=='mute'?'With audio':'Silent'
      f('output-info').textContent=size+' px · '+frames.length+' frames · '+sound
    } else f('output-info').textContent=s.animated?'Still image · current frame':''
  }
}
