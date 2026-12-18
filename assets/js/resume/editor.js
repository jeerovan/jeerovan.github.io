import {bytes,message,downloadFile} from '../shared/controls.js'
import {paint} from '../shared/document.js'
import {create,section,entry,kinds,styles,defaults,limits,readProject,project,arrange} from './model.mjs'
import {period,validMonth} from './experience.mjs'
import {loadPhoto,preparePhoto,photoControls} from './photo.js'
import {employment,reviewPanel,matching} from './review.js'
import {layout,fit} from './layout.js'
import {docx} from './docx.js'
import {pdf} from './pdf.js'
import {view,sectionForm} from './view.js'

const version=doc=>({doc,past:[],future:[],job:''})
const versionName=doc=>doc.title.trim() || 'Untitled résumé'
const filename=doc=>(doc.profile.name.trim() || versionName(doc)).replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,90)+' - Resume'
const mobile=matchMedia('(max-width: 50rem)')

export function resumeBuilder(root) {
  root.classList.add('resume-builder')
  root.innerHTML=view()
  const get=id=>root.querySelector('#cv-'+id)
  const all=selector=>root.querySelectorAll(selector)
  const work=root.querySelector('.cv-work'),feedback=root.querySelector('.cv-feedback')
  const status=feedback.querySelector('span')
  const plain=get('plain').querySelector('textarea'),zoom=get('zoom')
  const tabs=all('button[data-tab]'),templates=all('button[data-template]')
  const design=['font','paper','size','margin','leading','accent']
  const downloads=['pdf','pdf-preview','pdf-clean','pdf-test','docx','txt']
  let photos=new Map()
  let versions=[version(create('professional'))],active=0,initial=true,dirty=false
  let editing=null,task=null,book,index=0,showText=false
  const current=()=>versions[active]
  const doc=()=>current().doc
  const info=(text,kind)=>message(status,text,kind)
  const error=text=>info(text,'error')
  const pressed=(el,value)=>el.setAttribute('aria-pressed',String(value))

  function retainPhotos() {
    if(!photos.size) return
    const used=new Set()
    for(const v of versions) for(const d of [v.doc,...v.past,...v.future]) {
      if(d.photo) used.add(d.photo.data)
    }
    for(const key of photos.keys()) if(!used.has(key)) photos.delete(key)
  }
  const drawPhoto=photoControls(get,()=>({photo:doc().photo,image:photos.get(doc().photo?.data)}),(photo,control)=>{
    remember(control)
    doc().photo=photo
    drawPhoto()
    preview()
  })
  get('photo-add').onclick=()=>get('image').click()
  get('image').onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(!file) return
    cancel()
    const controller=task=new AbortController()
    get('photo-add').after(feedback)
    info('Preparing portrait…')
    enabled()
    try {
      const photo=await preparePhoto(file,controller.signal)
      const image=await loadPhoto(photo.data,controller.signal)
      controller.signal.throwIfAborted()
      remember()
      photos.set(photo.data,image)
      doc().photo=photo
      drawPhoto()
      preview()
    } catch(err) {if(!controller.signal.aborted) error(err.message)}
    finally {if(task===controller) {task=null;enabled()}}
  }

  function enabled() {
    for(const id of downloads) get(id).disabled=!book?.text || !!task
    get('stop').hidden=!task
    get('copy').disabled=!book?.text
    get('undo').disabled=!current().past.length
    get('redo').disabled=!current().future.length
    get('delete').disabled=versions.length===1
  }
  function cancel() {
    task?.abort()
    task=null
    if(zoom.open) zoom.close()
    info('')
    if(feedback.previousElementSibling!==get('project')) get('project').after(feedback)
    enabled()
  }
  function draw() {
    const visible=!!book?.text
    index=Math.min(index,(book?.pages.length || 1)-1)
    get('count').textContent=visible?`${index+1} / ${book.pages.length}`:'0 pages'
    get('prev').disabled=index===0
    get('next').disabled=!visible || index===book.pages.length-1
    get('prev').hidden=get('next').hidden=!visible || book.pages.length===1
    get('enlarge').hidden=!visible
    get('empty').hidden=visible || !book
    get('sheet').hidden=showText || !book
    get('pager').hidden=showText
    get('plain').hidden=!showText
    pressed(get('pages'),!showText)
    pressed(get('text'),showText)
    plain.value=book?.text || ''
    if(visible && !showText) paint(book,index,2,get('enlarge').querySelector('canvas'))
    enabled()
  }
  function preview() {
    try {
      book=layout(doc())
      if(book.photo) book.assets.portrait=get('crop')
      message(get('warning'),book.warnings.join(' '),'warning')
    } catch(e) {
      book=null
      message(get('warning'),e.message,'error')
      if(mobile.matches && work.dataset.tab!=='preview') error(e.message)
    }
    draw()
    employment(root,doc().sections)
    if(work.dataset.tab==='review') reviewPanel(get,current(),book)
  }
  function tab(name) {
    work.dataset.tab=name
    if(name==='review') reviewPanel(get,current(),book)
    tabs.forEach(el=>pressed(el,el.dataset.tab===name))
    if(mobile.matches && (name==='preview' || work.getBoundingClientRect().top<0)) work.scrollIntoView()
  }
  tabs.forEach(el=>el.onclick=()=>tab(el.dataset.tab))
  get('job').oninput=()=>{
    initial=false
    current().job=get('job').value
    matching(get,book?.text || '')
  }
  get('clear-job').onclick=()=>{
    get('job').value=''
    get('job').oninput()
  }
  get('read-order').onclick=()=>{
    showText=true
    if(mobile.matches) tab('preview')
    draw()
    get('plain').scrollIntoView({block:'nearest'})
  }
  mobile.addEventListener('change',()=>{if(!mobile.matches && work.dataset.tab==='preview') tab('content')})
  get('prev').setAttribute('aria-label','Previous page')
  get('next').setAttribute('aria-label','Next page')
  get('prev').onclick=()=>{index--;draw()}
  get('next').onclick=()=>{index++;draw()}
  get('pages').onclick=()=>{showText=false;draw()}
  get('text').onclick=()=>{showText=true;draw()}
  get('enlarge').onclick=()=>{
    paint(book,index,3,zoom.querySelector('canvas'))
    zoom.querySelector('strong').textContent='Page '+get('count').textContent
    zoom.showModal()
    zoom.scrollTop=0
  }
  get('close').onclick=()=>zoom.close()
  get('copy').onclick=async()=>{
    cancel()
    get('plain').after(feedback)
    try {await navigator.clipboard.writeText(plain.value);info('Copied résumé text.','success')}
    catch {plain.focus();plain.select();info('Text selected. Use Copy on your device.')}
  }

  function scope(el) {
    const block=el.closest('[data-section]'),item=el.closest('[data-entry]')
    const i=Number(block?.dataset.section),j=Number(item?.dataset.entry)
    const s=doc().sections[i]
    return {i,j,s,object:item?s.entries[j]:block?s:doc().profile}
  }
  function headings() {
    all('[data-section]').forEach((el,i)=>{
      const s=doc().sections[i]
      const count=s.entries.length>1?' ('+s.entries.length+')':''
      el.querySelector('summary span').textContent=(s.label.trim() || kinds[s.kind])+count+(s.hidden?' — hidden':'')
    })
  }
  function dateControls(row) {
    const structured=row.querySelector('[data-field=structured]').checked
    row.querySelector('.cv-custom-date').hidden=structured
    row.querySelector('.cv-months').hidden=!structured
    row.querySelector('.cv-current').hidden=!structured
    row.querySelector('[data-field=end]').disabled=row.querySelector('[data-field=current]').checked
  }
  function content(open) {
    const sections=doc().sections
    const expanded=open || new Set(Array.from(all('[data-section][open]'),el=>sections[el.dataset.section]))
    get('sections').innerHTML=sections.map((s,i)=>sectionForm(s,i,sections.length)).join('')
    all('[data-section]').forEach((el,i)=>el.open=expanded.has(sections[i]))
    all('[data-field]').forEach(el=>{
      const value=scope(el).object[el.dataset.field]
      if(el.type==='checkbox') el.checked=value
      else el.value=value
    })
    all('.cv-period').forEach(dateControls)
    headings()
  }
  function appearance() {
    const style=doc().style
    templates.forEach(el=>pressed(el,el.dataset.template===style.template))
    for(const k of design) get(k).value=style[k]
    get('margin-label').value=style.margin+' pt'
    get('leading-label').value=style.leading.toFixed(2)
  }
  function render(open) {
    get('version').replaceChildren(...versions.map(({doc},i)=>new Option(versionName(doc),i)))
    get('version').value=active
    get('title').value=doc().title
    content(open)
    appearance()
    retainPhotos()
    drawPhoto()
    preview()
  }

  // Snapshot once per focused field. Each job version has independent history.
  function remember(field=null) {
    cancel()
    dirty=true
    initial=false
    const v=current()
    if(!field || editing!==field) {
      v.past.push(structuredClone(v.doc))
      if(v.past.length>40) v.past.shift()
    }
    editing=field
    v.future=[]
    retainPhotos()
  }
  root.addEventListener('focusout',()=>editing=null)
  function history(from,to) {
    const v=current()
    if(!v[from].length) return
    cancel()
    dirty=true
    editing=null
    v[to].push(v.doc)
    v.doc=v[from].pop()
    render()
  }
  get('undo').onclick=()=>history('past','future')
  get('redo').onclick=()=>history('future','past')
  get('content').oninput=event=>{
    const el=event.target,key=el.dataset.field
    if(!key) return
    const {object}=scope(el)
    let value=el.type==='checkbox'?el.checked:el.value
    if(key==='start' || key==='end') {
      const invalid=value && !validMonth(value)
      el.setCustomValidity(invalid?'Use YYYY-MM, for example 2024-08.':'')
      if(invalid) value=''
    }
    // A multiline insertion in Edge can dispatch many events for one value.
    if(object[key]===value) return
    remember(el.type==='checkbox'?null:el)
    if(key==='structured' && !value && period(object)) {
      object.dates=period(object)
      el.closest('.cv-period').querySelector('[data-field=dates]').value=object.dates
    }
    object[key]=value
    if(key==='structured' || key==='current') dateControls(el.closest('.cv-period'))
    if(key==='label' || key==='hidden') headings()
    preview()
  }

  function changeList(button,action) {
    const {s,i,j}=scope(button)
    const inEntry=Number.isInteger(j)
    const items=inEntry?s.entries:doc().sections
    const pos=inEntry?j:i
    const open=new Set(Array.from(all('[data-section][open]'),el=>doc().sections[el.dataset.section]))
    let focus=s
    if(action==='add' && s.entries.length>=limits.entries) return error('This section has reached 60 entries.')
    if(action==='section' && items.length>=limits.sections) return error('This version has reached 24 sections.')
    remember()
    if(action==='section') {
      focus=section(get('kind').value)
      items.push(focus)
      open.add(focus)
    } else if(action==='add') s.entries.push(entry(s.kind))
    else if(action==='delete') {
      items.splice(pos,1)
      if(!inEntry) focus=items[Math.min(pos,items.length-1)]
    } else {
      const target=pos+(action==='up'?-1:1)
      items.splice(target,0,...items.splice(pos,1))
    }
    content(open)
    preview()
    const block=all('[data-section]')[doc().sections.indexOf(focus)]
    let target=block.querySelector('summary')
    if(action==='section') target=block.querySelector('input')
    if(action==='add') target=Array.from(block.querySelectorAll('.cv-entry')).at(-1).querySelector('input,textarea')
    if(inEntry) {
      const next=action==='delete'?Math.min(pos,items.length-1):pos+(action==='up'?-1:1)
      target=block.querySelectorAll('.cv-entry')[next].querySelector('input,textarea')
    }
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'center'})
  }
  get('sections').onclick=e=>{
    const btn=e.target.closest('[data-action]')
    if(btn) changeList(btn,btn.dataset.action)
  }
  get('kind').value='projects'
  get('preset').onchange=()=>{
    get('order-preview').textContent=arrange([],get('preset').value).map(s=>s.label).join(' → ')
  }
  get('preset').onchange()
  get('arrange').onclick=()=>{
    const sections=arrange(doc().sections,get('preset').value)
    if(sections.length>limits.sections) return error('This order would exceed 24 sections. Remove unused sections first.')
    const open=new Set(Array.from(all('[data-section][open]'),el=>doc().sections[el.dataset.section]))
    remember()
    doc().sections=sections
    content(open)
    preview()
    get('order').after(feedback)
    info('Section order applied. Undo to restore the previous order.','success')
  }
  get('add').onclick=e=>changeList(e.currentTarget,'section')
  function setStyle(style,field) {
    remember(field)
    doc().style=style
    appearance()
    preview()
  }
  templates.forEach(el=>el.onclick=()=>{
    const template=el.dataset.template
    setStyle({...doc().style,template,...styles[template]})
  })
  for(const k of design) get(k).oninput=e=>{
    const value=e.target.value
    const numeric=typeof defaults[k]==='number'
    setStyle({...doc().style,[k]:numeric?Number(value):value},e.target.tagName==='SELECT'?null:e.target)
  }
  get('restore').onclick=()=>setStyle({...defaults})
  get('fit').onclick=()=>{
    cancel()
    const controls=get('fit').parentElement
    controls.after(feedback)
    if(!book?.text) return error('Add content before fitting the page.')
    if(book.pages.length===1) return info('This résumé already fits on one page.')
    const style=fit(doc())
    if(!style) return info('No changes made. Shorten entries or remove manual page breaks to fit one page.','warning')
    setStyle(style)
    controls.after(feedback)
    info('Fitted to one page. Undo to restore the previous layout.','success')
  }

  function select(i) {
    // Deleting a copy or replacing the project can invalidate the old index.
    active=i
    cancel()
    editing=null
    index=0
    get('contact').open=true
    render(new Set())
  }
  function start(next,duplicate=false) {
    if(versions.length>=limits.versions) return error('This project holds up to 20 versions. Save it before deleting any.')
    if(initial && !duplicate) versions=[]
    versions.push(version(next))
    dirty=dirty || duplicate
    initial=false
    select(versions.length-1)
    tab('content')
    if(duplicate) manage(true)
    else get('contact').querySelector('input').focus({preventScroll:true})
  }
  function manage(open) {
    get('project').hidden=!open
    get('manage').setAttribute('aria-expanded',String(open))
    if(open) get('title').select()
  }
  manage(false)
  get('manage').onclick=()=>manage(get('project').hidden)
  get('blank').onclick=()=>start(create())
  get('example').onchange=e=>{if(e.target.value) start(create(e.target.value));e.target.value=''}
  get('duplicate').onclick=()=>{
    const copy=structuredClone(doc())
    copy.title=versionName(copy).slice(0,75)+' copy'
    start(copy,true)
  }
  get('title').oninput=e=>{
    remember(e.target)
    doc().title=e.target.value
    get('version').selectedOptions[0].textContent=versionName(doc())
    enabled()
  }
  get('version').onchange=e=>select(Number(e.target.value))
  get('delete').onclick=()=>{
    if(versions.length<2 || !confirm('Delete this version and its edit history?')) return
    dirty=true
    versions.splice(active,1)
    select(Math.min(active,versions.length-1))
  }

  get('open').onclick=()=>get('file').click()
  get('file').onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(!file) return
    cancel()
    const controller=task=new AbortController()
    enabled()
    try {
      if(file.size>limits.file) throw Error('Choose a project file under 8 MB.')
      const data=readProject(await file.text())
      const imported=new Map()
      for(const {photo} of data.versions) {
        if(photo && !imported.has(photo.data)) imported.set(photo.data,await loadPhoto(photo.data,controller.signal))
      }
      if(controller.signal.aborted) return
      if(dirty && !confirm('Replace all versions in this tab? Unsaved edits will be lost.')) return
      photos=imported
      versions=data.versions.map(version)
      initial=dirty=false
      select(data.active)
      info('Project opened.','success')
    } catch(err) {if(!controller.signal.aborted) error(err.message)}
    finally {if(task===controller) {task=null;enabled()}}
  }
  get('save').onclick=()=>{
    cancel()
    try {
      downloadFile({blob:project(versions.map(v=>v.doc),active),name:'Resume project.jeeroresume'},status)
      if(status.dataset.kind==='success') dirty=false
    } catch(err) {error(err.message)}
  }
  window.addEventListener('beforeunload',e=>{
    if(dirty) {e.preventDefault();e.returnValue=true}
  })
  async function exportFile(id) {
    cancel()
    const format=id.startsWith('pdf')?'pdf':id
    if(id!=='pdf') get(id).parentElement.after(feedback)
    const controller=task=new AbortController()
    const {signal}=controller
    enabled()
    info(format==='pdf'?'Preparing PDF and checking text order…':'Preparing file…')
    try {
      const output=id==='pdf-clean'?layout({...doc(),photo:null}):book
      const blob=format==='pdf'?await pdf(output,signal):format==='docx'?docx(book,doc().style):
        new Blob([book.text+'\n'],{type:'text/plain;charset=utf-8'})
      if(signal.aborted) return
      if(id==='pdf-test') {
        const n=output.pages.length
        info('Verified text order on '+n+(n===1?' page':' pages')+' · '+bytes(blob.size),'success')
      } else {
        const suffix=id==='pdf-clean'?' - No photo':''
        downloadFile({blob,name:filename(doc())+suffix+'.'+format},status)
      }
    } catch(err) {if(!signal.aborted) error(err.message)}
    finally {if(task===controller) {task=null;enabled()}}
  }
  for(const id of downloads) get(id).onclick=()=>exportFile(id)
  get('stop').onclick=cancel
  select(0)
  return {cancel}
}
