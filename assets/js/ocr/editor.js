import {message,downloadFile,bytes} from '../shared/controls.js'
import {encode} from '../image/codec.js'
import {perspectiveDialog} from '../image/perspective-dialog.js'
import {view} from './view.js'
import {bindLanguagePicker} from './picker.js'
import {importFile,limit,original,prepare} from './pages.js'
import {recognizer,recognizePage} from './engine.js'
import {searchable} from './searchable.js'
import {review,revise} from './review.js'

export function ocrEditor(root,send) {
  root.className='ocr'
  root.innerHTML=view()
  const get=id=>root.querySelector('#oc-'+id)
  const status=get('status'),saved=get('saved'),field=get('text'),list=get('pages')
  bindLanguagePicker(get('language'),status)
  const stage=get('window'),video=root.querySelector('video'),welcome=root.querySelector('.ocr-welcome')
  const showMarks=review(get)
  const pages=[]
  let index=0,job,dialog
  const current=()=>pages[index]
  const pending=()=>pages.filter(p=>!p.result)
  const withText=()=>pages.filter(p=>p.result?.text.trim())
  const combined=()=>withText().map(p=>p.result.text).join('\n\n')
  const discard=targets=>!targets.some(p=>p.result?.edited) || confirm('Discard your text edits on the affected pages?')

  function pageLabel({name,result},i) {
    const label=`${i+1} / ${pages.length} · ${name}`
    if(!result) return label
    return label+(result.text.trim()?' ✓':' (blank)')
  }

  function zoom(on) {
    stage.classList.toggle('zoom',on)
    const button=get('zoom')
    button.textContent=on?'−':'+'
    button.title=on?'Zoom out':'Zoom in'
    button.setAttribute('aria-label',button.title)
    stage.scrollTo(0,0)
  }
  function outputs() {
    const count=withText().length
    get('results').hidden=!count
    get('pdf').disabled=!!pending().length
    get('scope').textContent=`TXT, Word Counter and Text Compare include ${count} of ${pages.length} pages. `+
      (pending().length?'Read all pages to enable PDF export.':'The searchable PDF includes every page.')
    get('copy').disabled=!field.value.trim()
    const result=current().result
    get('count').textContent=result?.embedded && !result.edited?'Existing PDF text':
      field.value?field.value.length.toLocaleString()+' characters':''
  }
  function refresh() {
    const page=current(),result=page?.result
    welcome.hidden=!!page
    get('open').querySelector('span').textContent=page?'Add files':'Choose images or PDFs'
    get('clear').hidden=!page
    get('work').hidden=get('review').hidden=!page
    if(!page) {
      field.value=''
      get('sheet').querySelector('canvas').width=0
      showMarks()
      list.replaceChildren()
      return
    }
    list.replaceChildren(...pages.map((p,i)=>new Option(pageLabel(p,i),i)))
    list.selectedIndex=index
    get('prev').disabled=!index
    get('next').disabled=index===pages.length-1
    const left=pending().length
    get('run').hidden=!left
    get('run').querySelector('span').textContent=pages.length===1?'Extract text':`Read ${left} remaining`
    get('one').hidden=!result && pages.length===1
    get('one').classList.toggle('primary',!left)
    get('one').textContent=result?'Reread this page':'Read this page'
    get('info').textContent=bytes(page.blob.size)+(page.correction?page.correction===page.auto?' · Auto crop':' · Custom crop':'')
    get('auto').hidden=!page.auto && !page.correction
    get('auto').textContent=page.correction?'Use full page':'Auto crop'
    field.readOnly=!result
    field.value=result?.text || ''
    field.placeholder=result?'No printed text found. Type here or reread the page.':'Choose the printed language and extract text to start editing.'
    showMarks(result)
    outputs()
  }
  function display(i,canvas) {
    index=i
    const old=get('sheet').querySelector('canvas')
    old.replaceWith(canvas)
    old.width=0
    get('sheet').style.setProperty('--ratio',canvas.width/canvas.height)
    zoom(false)
    refresh()
  }
  async function show(i,signal,changes={}) {
    const page=pages[i]
    const canvas=await prepare({...page,...changes},signal)
    signal.throwIfAborted()
    Object.assign(page,changes)
    display(i,canvas)
  }

  function lock(busy) {
    for(const id of ['intake','work','review']) get(id).inert=busy || !!video.srcObject
    get('stop').hidden=!busy
  }
  async function run(action) {
    if(job || video.srcObject) return
    const task=job=new AbortController()
    lock(true)
    message(saved,'')
    message(status,'')
    try {await action(task.signal)}
    catch(error) {
      if(!task.signal.aborted) message(status,error.message || 'Could not process this page. Try a smaller file.','error')
    } finally {
      if(task===job) {
        job=null
        lock(false)
        refresh()
      }
    }
  }
  function stopCamera() {
    video.srcObject?.getTracks().forEach(track=>track.stop())
    video.srcObject=null
    get('stream').hidden=true
    get('snap').disabled=true
  }
  function cancel() {
    dialog?.()
    stopCamera()
    job?.abort()
    job=null
    lock(false)
    refresh()
    message(status,'')
  }
  get('stop').onclick=()=>{cancel();message(status,'Stopped. Completed pages are still available.')}
  get('close').onclick=cancel

  function add(files) {
    const incoming=Array.from(files)
    if(!incoming.length) return
    run(async signal=>{
      const first=pages.length,issues=[],added=[]
      for(const file of incoming) {
        message(status,'Opening '+file.name+'…')
        try {
          const loaded=await importFile(file,limit-first-added.length,signal,(n,total)=>message(status,`Opening page ${n} of ${total}…`))
          signal.throwIfAborted()
          added.push(...loaded)
        } catch(e) {
          signal.throwIfAborted()
          issues.push(file.name+' — '+e.message)
        }
        if(first+added.length===limit) {
          if(file!==incoming.at(-1)) issues.push('Batch full. Additional files were skipped.')
          break
        }
      }
      if(added.length) {
        const canvas=await prepare(added[0],signal)
        signal.throwIfAborted()
        pages.push(...added)
        display(first,canvas)
      }
      if(issues.length) message(status,issues.join(' '),'error')
      else if(current().result?.embedded) message(status,'Loaded existing PDF text. Reread a page to recognize the image instead.')
      else message(status,'Check the framing and printed language before extracting text.')
    })
  }
  for(const id of ['files','capture']) get(id).onchange=()=>{
    add(get(id).files)
    get(id).value=''
  }
  get('open').onclick=()=>get('files').click()
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{e.preventDefault();add(e.dataTransfer.files)}
  document.addEventListener('paste',e=>{
    if(root.hidden || !e.clipboardData?.files.length || document.querySelector('dialog[open]')) return
    e.preventDefault()
    add(e.clipboardData.files)
  })
  get('camera').onclick=()=>{
    if(!navigator.mediaDevices?.getUserMedia) {
      if(matchMedia('(pointer: coarse)').matches) return get('capture').click()
      return message(status,'Camera access needs HTTPS or localhost. You can still choose a photo.','error')
    }
    run(async signal=>{
      message(status,'Waiting for camera access…')
      try {
        const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:2600},height:{ideal:2000}}})
        if(signal.aborted) {stream.getTracks().forEach(track=>track.stop());return}
        video.srcObject=stream
        get('stream').hidden=false
        await video.play()
        signal.throwIfAborted()
        get('snap').disabled=false
        message(status,'')
      } catch {
        if(signal.aborted) return
        stopCamera()
        message(status,'Camera unavailable. Allow camera access or choose an existing photo.','error')
      }
    })
  }
  get('snap').onclick=async()=>{
    const stream=video.srcObject
    if(!stream) return
    get('snap').disabled=true
    const canvas=Object.assign(document.createElement('canvas'),{width:video.videoWidth,height:video.videoHeight})
    try {
      canvas.getContext('2d').drawImage(video,0,0)
      const image=await encode(canvas,'image/jpeg',.96)
      if(video.srcObject!==stream) return
      stopCamera()
      lock(false)
      add([new File([image],'Camera.jpg',{type:image.type})])
    } catch {
      if(video.srcObject===stream) {cancel();message(status,'Could not capture a photo. Try again.','error')}
    } finally {canvas.width=0}
  }
  window.addEventListener('pagehide',cancel)
  document.addEventListener('visibilitychange',()=>{if(document.hidden && video.srcObject) cancel()})

  list.onchange=()=>run(signal=>show(list.selectedIndex,signal))
  get('prev').onclick=()=>run(signal=>show(index-1,signal))
  get('next').onclick=()=>run(signal=>show(index+1,signal))
  function remove(all) {
    if(!discard(all?pages:[current()])) return
    run(async signal=>{
      if(all || pages.length===1) {
        pages.length=0
        index=0
        return
      }
      const canvas=await prepare(pages[index+1] || pages[index-1],signal)
      signal.throwIfAborted()
      pages.splice(index,1)
      display(Math.min(index,pages.length-1),canvas)
    })
  }
  get('clear').onclick=()=>remove(true)
  get('remove').onclick=()=>remove(false)
  get('zoom').onclick=()=>zoom(!stage.classList.contains('zoom'))
  function change(changes) {
    if(discard([current()])) run(signal=>show(index,signal,{...changes,result:null}))
  }
  get('rotate').onclick=()=>change({turns:(current().turns+1)%4,manual:true})
  get('auto').onclick=()=>change({correction:current().correction?null:current().auto})
  get('crop').onclick=()=>run(async signal=>{
    const page=current()
    const canvas=await original(page,signal)
    signal.throwIfAborted()
    dialog=perspectiveDialog({canvas,turns:page.turns,correction:page.correction,
      note:'Changing the crop clears recognition for this page only.',
      async apply(correction,dialogSignal) {
        if(!discard([page])) throw new Error('Your edits are unchanged.')
        await show(index,dialogSignal,{correction,result:null})
      }
    })
  })

  function read(targets) {
    if(!discard(targets)) return
    run(async signal=>{
      message(status,'Loading text recognition and language data…')
      let label=''
      const engine=recognizer(get('language').value,signal,p=>message(status,label+Math.round(p*100)+'%'))
      try {
        await engine.start(text=>message(status,text))
        for(const [i,page] of targets.entries()) {
          label=`Reading page ${i+1} of ${targets.length} · `
          message(status,label+'0%')
          if(current()!==page) await show(pages.indexOf(page),signal)
          const canvas=get('sheet').querySelector('canvas')
          const {result,turns}=await recognizePage(engine,canvas,{
            contrast:get('contrast').checked,manual:page.manual,
            onTurn(){label=`Checking rotation · Page ${i+1} of ${targets.length} · `}
          })
          signal.throwIfAborted()
          result.flags=result.lines.flatMap(l=>l.words).filter(w=>w.confidence<75 && w.start>=0)
          if(turns) await show(index,signal,{turns:(page.turns+turns)%4,result})
          else {page.result=result;refresh()}
        }
        const blank=targets.filter(p=>!p.result.text).length
        if(blank) message(status,`No text found on ${blank} page${blank===1?'':'s'}. Check the language, lighting and rotation.`,'warning')
        else message(status,`Read ${targets.length} page${targets.length===1?'':'s'}. Review the text before saving.`,'success')
      } finally {engine.close()}
    })
  }
  get('run').onclick=()=>read(pending())
  get('one').onclick=()=>read([current()])
  field.oninput=()=>{
    const result=current().result
    const hadText=!!result.text.trim()
    revise(result,field.value)
    if(hadText!==!!result.text.trim()) list.options[index].text=pageLabel(current(),index)
    showMarks(result)
    outputs()
    message(status,'')
    message(saved,'')
  }
  get('copy').onclick=async()=>{
    try {await navigator.clipboard.writeText(field.value);message(status,'Page text copied.','success')}
    catch {field.select();message(status,'Text selected. Use Copy on your device.')}
  }
  get('save').onclick=()=>downloadFile({blob:new Blob([combined()],{type:'text/plain;charset=utf-8'}),name:'extracted.txt'},saved)
  get('pdf').onclick=()=>run(async signal=>{
    const blob=await searchable(pages,signal,(i,n)=>message(status,`Preparing searchable PDF · ${i} of ${n}`))
    signal.throwIfAborted()
    message(status,'')
    downloadFile({blob,name:'searchable.pdf'},saved)
  })
  for(const target of ['words','compare']) get(target).onclick=()=>{
    try {send(target,combined())} catch(error) {message(saved,error.message,'error')}
  }
  return {cancel}
}
