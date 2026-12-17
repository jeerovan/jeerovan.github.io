import {Draft,byteLimit} from '../shared/rules.js'
import {bytes,download,downloadFile,message} from '../shared/controls.js'
import {readGif} from './import.js'
import {exportFrames} from './frames.js'
import {readProject,saveProject} from './project.js'
import {templateView} from './template-view.js'
import {layerTools} from './layers.js'
import {makeLayer} from './art.js'
import {photoFrame,openVideo,release,dimensions,timeline,maxSeconds,maxFrames,assetPixels} from './media.js'
import {fitGif} from './encode.js'
import {player} from './player.js'
import {view} from './view.js'

export function gifMaker(root,icon) {
  root.className = 'gif-maker'
  root.innerHTML = view(icon)
  const $ = selector=>root.querySelector(selector)
  const field = key=>$('#gif-'+key)
  const value = key=>field(key).value
  const status = field('status'), result = field('result'), preview = result.querySelector('img')
  const text = layerTools(root,index=>update(index),{
    capture:()=>({photos:photos.map(p=>({...p})),selected,skipped:[...skipped]}),
    restore(state){
      skipped.clear()
      for(const time of state.skipped) skipped.add(time)
      if (video) update()
      else {
        photos.splice(0,photos.length,...state.photos)
        refreshPhotos(state.selected)
      }
    }
  })
  const previewPlayer = player(root,text,selectPhoto,error=>message(status,error,'error'))
  const draft = new Draft()
  const photos = []
  const skipped = new Set()
  const importer=templateView(root,insertTemplate)
  let video, videoFile, settings, selected = 0, busy = false

  function invalidate() {
    draft.invalidate()
    result.hidden = true
    if (preview.hasAttribute('src')) {
      URL.revokeObjectURL(preview.src)
      preview.removeAttribute('src')
    }
    message(status,'')
  }
  function working(active) {
    busy = active
    $('.gif-ui').inert = active
    field('progress').hidden = !active
    if (active) {
      previewPlayer.stop()
      $('progress').removeAttribute('value')
    }
  }
  function progress(current,total,label) {
    $('progress').max = total
    $('progress').value = current
    message(status,label+' · '+current+' / '+total)
  }
  function number(key,label) {
    const input = field(key)
    if (!input.validity.valid) throw new Error('Check '+label+'. '+input.validationMessage)
    return input.valueAsNumber
  }
  function readSettings(index) {
    const side = number('side','the longest side')
    const size = dimensions(video || photos[0].canvas,side)
    const clip = video && {start:number('start','the start time'),end:number('end','the end time'),fps:number('fps','the frame rate'),skipped}
    if (clip && clip.start>=clip.end) throw new Error('The end time must be after the start time.')
    if (!video) number('delay','the frame duration')
    const still=photos.length===1 ? number('still','the photo animation length') : 0
    const transition=video || photos.length<2 ? 'none' : value('transition')
    const frames = timeline(photos,clip,value('direction'),+value('speed'),still,transition,+value('repeat'))
    if (size.width*size.height*frames.length>60_000_000) {
      throw new Error('This animation is too large. Reduce the longest side or use fewer frames.')
    }
    const limit = value('limit') || field('limit').validity.badInput
      ? byteLimit(value('limit'),value('unit'),'atMost') : 32_000_000
    if (limit>32_000_000) throw new Error('Set a maximum of 32 MB or less.')
    return {...size,frames,photos,video,paint:text.prepare(size,frames,index),limit,transition,transparent:field('transparent').checked,
      repeat:+value('repeat'),colors:+value('colors'),background:value('background'),crop:value('crop')==='crop'}
  }

  function update(index) {
    if (busy || (!video && !photos.length)) return
    invalidate()
    if (video) {
      const full = +value('start')===0 && +value('end')===video.duration
      const hint = full ? 'Full video selected.' : 'Selected range only. Choose up to '+maxSeconds+' seconds.'
      field('duration').textContent = 'Video length '+video.duration.toFixed(2)+' s · '+hint
    }
    try {
      settings = readSettings(index)
      const {width,height,frames} = settings
      const seconds = frames.reduce((sum,f)=>sum+f.delay,0)/1000
      field('summary').textContent = width+' × '+height+' px · '+frames.length+' frames · '+seconds+' s'
      if (frames.length<2) message(status,'Add another image, choose a template or set an animation length for this photo.')
    } catch (error) {
      settings = null
      field('summary').textContent = ''
      message(status,error.message,'error')
    }
    field('create').disabled = !settings || settings.frames.length<2
    $('.gif-work [data-import-template]').disabled=!settings
    $('.gif-share').hidden=!text.active() || !settings
    field('save-layers').hidden=text.state().length<2
    for (const key of ['save','zip','png']) field(key).disabled=!settings
    $('.gif-still').hidden=photos.length!==1
    $('.gif-timing').hidden=photos.length===1 && +value('still')>0
    field('transition').parentElement.hidden=photos.length<2
    field('background').disabled=field('transparent').checked
    field('add-text').disabled = !settings
    field('add-image').disabled = !settings
    field('templates').inert = !settings
    field('annotations').inert = !settings
    field('skip').disabled = !settings || settings.frames.length<=2
    field('restore').hidden = !skipped.size
    previewPlayer.set(settings,index)
  }

  const strip = $('.gif-strip')
  function selectPhoto(index) {
    selected = index
    for (const [i,button] of [...strip.children].entries()) {
      if (i===index) button.setAttribute('aria-current','true')
      else button.removeAttribute('aria-current')
    }
    field('earlier').disabled = index===0
    field('later').disabled = index===photos.length-1
    field('remove').disabled = photos.length===1
    if (document.activeElement!==field('delay')) {
      field('delay').value = photos[index].delay
      field('apply').disabled = false
    }
  }
  function refreshPhotos(index) {
    $('.gif-name').textContent = photos.length+(photos.length===1 ? ' image' : ' images')
    strip.replaceChildren(...photos.map(({canvas,name},i)=>{
      const button = document.createElement('button')
      button.title = name
      button.setAttribute('aria-label','Frame '+(i+1)+' · '+name)
      button.append(canvas,document.createTextNode(i+1))
      button.onclick = ()=>previewPlayer.select(i)
      return button
    }))
    selectPhoto(index)
    update(0)
    if (settings) previewPlayer.select(index)
  }
  function reorder(delta) {
    text.record()
    const [item] = photos.splice(selected,1)
    if (delta) photos.splice(selected+delta,0,item)
    refreshPhotos(Math.min(selected+delta,photos.length-1))
  }
  field('earlier').onclick = ()=>reorder(-1)
  field('later').onclick = ()=>reorder(1)
  field('remove').onclick = ()=>reorder(0)
  field('duplicate').onclick=()=>{
    const item=photos[selected]
    const pixels=photos.reduce((sum,p)=>sum+p.canvas.width*p.canvas.height,0)
    if (photos.length>=maxFrames || pixels+item.canvas.width*item.canvas.height>24000000) return message(status,'This sequence is full.','error')
    const canvas=document.createElement('canvas')
    Object.assign(canvas,{width:item.canvas.width,height:item.canvas.height})
    canvas.getContext('2d').drawImage(item.canvas,0,0)
    text.record()
    photos.splice(selected+1,0,{...item,canvas})
    refreshPhotos(selected+1)
  }
  field('still').oninput=()=>{ delete photos[0].timing; update(0) }
  field('transition').oninput=()=>update(0)
  field('delay').onchange=text.finish
  field('delay').oninput = e=>{
    const input = e.target
    field('apply').disabled = !input.validity.valid
    if (input.validity.valid) {
      text.record('delay')
      photos[selected].delay = input.valueAsNumber
    }
    update()
  }
  field('apply').onclick = ()=>{
    text.record()
    for (const item of photos) item.delay = photos[selected].delay
    update()
  }
  field('skip').onclick = ()=>{
    text.record()
    skipped.add(settings.frames[+value('position')].time)
    update()
  }
  field('restore').onclick = $('.gif-trim').oninput = e=>{
    if (e.type==='click') text.record()
    skipped.clear()
    update(0)
  }
  $('.gif-settings').oninput = e=>update(e.target===field('direction') ? 0 : undefined)

  async function load(files,asVideo,project=false) {
    if (busy || !files.length) return
    if (video || (asVideo && (files.length!==1 || photos.length))) {
      return message(status,'Use Start over to switch sources. Choose one video or a group of images.','error')
    }
    if (files.length+photos.length>60) return message(status,'Choose up to 60 images.','error')
    const initial = !photos.length
    invalidate()
    const signal = draft.start()
    working(true)
    try {
      let saved
      if (project) {
        saved=await readProject(files[0],signal)
        signal.throwIfAborted()
        asVideo=!!saved.videoFile
        if (asVideo) files=[saved.videoFile]
      }
      if (asVideo) {
        message(status,'Opening video…')
        video = await openVideo(files[0],signal)
        videoFile=files[0]
        $('.gif-name').textContent = files[0].name
        const end = Math.min(video.duration,maxSeconds)
        field('start').max = field('end').max = video.duration
        field('start').value = 0
        field('end').value = end
        // Keep the whole clip by lowering the initial sampling rate if needed.
        field('fps').value = Math.min(10,Math.floor(maxFrames/end))
      } else if (saved) {
        photos.push(...saved.photos)
      } else if (initial && files.length===1 && (files[0].type==='image/gif' || /\.gif$/i.test(files[0].name))) {
        const imported=await readGif(files[0],signal,progress)
        photos.push(...imported.frames)
        field('repeat').value=imported.once ? '-1' : '0'
        field('transparent').checked=true
      } else {
        const additions = []
        let pixels = photos.reduce((sum,p)=>sum+p.canvas.width*p.canvas.height,0)
        for (const [i,file] of files.entries()) {
          progress(i+1,files.length,'Opening images')
          const item = await photoFrame(file,signal)
          pixels+=item.canvas.width*item.canvas.height
          if (pixels>24_000_000) throw new Error('Too many large images for one animation. Try a smaller group.')
          additions.push(item)
        }
        signal.throwIfAborted()
        if (!initial) text.record()
        photos.push(...additions)
      }
      if (initial) {
        const first = video || photos[0].canvas
        field('side').value = Math.min(480,Math.max(first.videoWidth || first.width,first.videoHeight || first.height))
      }
      saved?.restore(field,text,skipped)
      $('.empty').hidden = true
      $('.gif-work').hidden = false
      $('.gif-photos').hidden = $('.gif-fit').hidden = $('.gif-work [data-photos]').hidden = !!video
      $('.gif-trim').hidden = !video
      working(false)
      if (video) update(0)
      else refreshPhotos(initial ? 0 : selected)
    } catch (error) {
      if (!signal.aborted) {
        working(false)
        message(status,error.message,'error')
      }
    }
  }
  for (const button of root.querySelectorAll('[data-photos]')) button.onclick = ()=>field('images').click()
  field('clip').onclick = ()=>field('video').click()
  field('open').onclick=()=>field('file').click()
  field('blank').onclick=()=>blank()
  function blank(imported) {
    const canvas=document.createElement('canvas')
    canvas.width=imported?.width || 480
    canvas.height=imported?.height || 480
    photos.push({canvas,delay:500,name:'Blank canvas'})
    field('side').value=Math.min(480,Math.max(canvas.width,canvas.height))
    field('still').value=imported ? Math.min(30,imported.duration/1000) : 3
    if (imported?.count>1) {
      const frames=imported.media && imported.assets.get(0).frames
      photos[0].timing=Array.from({length:imported.count},(_,i)=>frames ? frames[i].delay : imported.duration/imported.count)
    }
    field('background').value='#193933'
    field('transparent').checked=!!imported
    field('templates').open=!imported
    $('.empty').hidden=true
    $('.gif-work').hidden=false
    $('.gif-photos').hidden=$('.gif-fit').hidden=$('.gif-work [data-photos]').hidden=false
    $('.gif-trim').hidden=true
    refreshPhotos(0)
    if (!imported) field('templates').scrollIntoView({block:'nearest'})
  }
  function insertTemplate(data) {
    if (text.state().length+data.layers.length>300) throw new Error('Use up to 300 layers.')
    text.reserveOverlay(assetPixels(data.assets))
    if (!video && !photos.length) blank(data)
    else {
      if (data.media) {
        const layer=data.layers[0]
        layer.size=.45/Math.max(1,layer.aspect)
      }
      if (photos.length===1 && !+value('still') && data.count>1) field('still').value=Math.min(30,data.duration/1000)
    }
    text.insert(data.layers,data.assets)
    $('.gif-monitor').scrollIntoView({block:'nearest'})
  }
  field('open-project').onclick=()=>field('project').click()
  field('project').onchange=e=>{
    load([...e.target.files],false,true)
    e.target.value=''
  }
  field('add-image').onclick=()=>field('overlay').click()
  field('overlay').onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if (!file || busy) return
    invalidate()
    const signal=draft.start()
    working(true)
    try {
      const {canvas}=await photoFrame(file,signal)
      signal.throwIfAborted()
      text.reserveOverlay(canvas.width*canvas.height)
      const asset=Math.max(-1,...text.assets.keys())+1
      text.assets.set(asset,canvas)
      working(false)
      const aspect=canvas.height/canvas.width
      text.add(makeLayer('image',{asset,name:file.name,aspect,size:.4/Math.max(1,aspect)}))
    } catch (error) {
      if (!signal.aborted) {
        working(false)
        message(status,error.message,'error')
      }
    }
  }
  for (const input of [field('images'),field('video'),field('file')]) input.onchange = ()=>{
    load([...input.files],input===field('video'))
    input.value = ''
  }
  root.ondragover = e=>e.preventDefault()
  root.ondrop = e=>{
    e.preventDefault()
    const files = [...e.dataTransfer.files]
    load(files,files.some(f=>f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name)))
  }

  field('create').onclick = async ()=>{
    if (!settings || busy) return
    invalidate()
    const signal = draft.start()
    working(true)
    try {
      const {blob,width,height} = await fitGif(settings,signal,(i,total,w,h)=>progress(i,total,'Encoding '+w+' × '+h))
      signal.throwIfAborted()
      preview.src = URL.createObjectURL(blob)
      await preview.decode()
      draft.verify(signal,blob,'animation.gif',{
        dimensions:preview.naturalWidth===width && preview.naturalHeight===height,
        size:blob.size<=settings.limit,animation:settings.frames.length>1
      })
      working(false)
      message(status,'')
      result.querySelector('p').textContent = width+' × '+height+' px · '+settings.frames.length+' frames · '+bytes(blob.size)
      result.hidden = preview.parentElement.hidden = false
      field('hide').textContent = 'Hide preview'
      result.scrollIntoView({block:'nearest'})
    } catch (error) {
      if (!signal.aborted) {
        working(false)
        invalidate()
        message(status,error.message,'error')
      }
    }
  }
  field('download').onclick = ()=>download(draft,status)
  for (const type of ['png','zip','save','save-layer','save-layers']) field(type).onclick=async()=>{
    if (busy || !settings) return
    const task=new AbortController()
    extra=task
    working(true)
    try {
      const index=type==='png' ? +value('position') : null
      const layers=type==='save-layer' ? [text.active()] : type==='save-layers' ? text.state() : null
      const blob=type==='save' || layers ? await saveProject(field,settings,videoFile,text,skipped,task.signal,layers)
        : await exportFrames(settings,index,task.signal,progress)
      task.signal.throwIfAborted()
      const name=layers ? 'layers.jeerotemplate' : type==='save' ? 'animation.jeerogif' : index===null ? 'frames.zip' : 'frame-'+(index+1)+'.png'
      downloadFile({blob,name},status)
    } catch (error) {
      if (!task.signal.aborted) message(status,error.message,'error')
    } finally {
      if (extra===task) { extra=null;working(false) }
    }
  }
  field('hide').onclick = ()=>{
    const box = preview.parentElement
    box.hidden = !box.hidden
    field('hide').textContent = box.hidden ? 'Show preview' : 'Hide preview'
  }
  let extra
  function cancel() {
    importer.cancel()
    previewPlayer.stop()
    extra?.abort()
    extra=null
    if (busy) {
      invalidate()
      working(false)
      message(status,'Canceled.')
    }
  }
  field('cancel').onclick = cancel
  field('reset').onclick = ()=>{
    invalidate()
    previewPlayer.set(null)
    release(video)
    videoFile = video = settings = null
    strip.replaceChildren()
    for (const item of photos) item.canvas.width = 0
    photos.length = 0
    skipped.clear()
    text.reset()
    field('still').value=0
    field('transition').value='none'
    field('transparent').checked=false
    field('templates').open=field('annotations').open=false
    for (const input of root.querySelectorAll('.gif-settings input, .gif-trim input')) input.value = input.defaultValue
    for (const select of root.querySelectorAll('.gif-settings select')) select.value = [...select.options].find(o=>o.defaultSelected)?.value ?? select.options[0].value
    field('apply').disabled = false
    $('.gif-settings details').open = false
    $('.gif-work').hidden = true
    $('.empty').hidden = false
    $('[data-photos]').focus()
  }
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) previewPlayer.stop() })
  return {cancel}
}
