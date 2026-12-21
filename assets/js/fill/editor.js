import {openPdf} from '../pdf/reader.js'
import {button,documentTool} from '../shared/document-tool.js'
import {sheet,showFields,writeForm} from './forms.js'
import {panel,fit,markSize,paintMarks} from './marks.js'
import {targets} from '../shared/page-selection.mjs'
import {signaturePicker} from './signature.js'
import {draft} from './draft.js'

export function fillEditor(root,currentSignature) {
  const {get,say,choose,show,run,cancel,download}=documentTool(root,'fill',{
    prompt:'Open an unsigned PDF',
    extra:'<div data-local="saved" hidden>'+button('resume','Resume draft')+button('discard','Delete draft')+'</div>',
    body:`<div class="doc-grid">
      <div>
        <div class="row spread doc-bar">
          <div class="row">${button('prev','←')}<select data-local="pages" aria-label="Page"></select>${button('next','→')}</div>
          <select data-local="zoom" aria-label="Zoom"><option value="100">Fit width</option><option value="150">150%</option><option value="200">200%</option><option value="300">300%</option></select>
        </div>
        <div class="doc-sheet"><div class="doc-page"><canvas></canvas><div data-local="fields"></div><div data-local="marks"></div></div></div>
      </div>
      <div class="doc-panel">
        ${panel}
        <details><summary>Local draft</summary>
          <small>Save a snapshot including your PDF and signatures in this browser. It stays here until deleted or browser storage is cleared. Save again to update it.</small>
          <div class="row">${button('draft','Save draft')}${button('forget','Delete draft')}</div>
        </details>
      </div>
    </div>`
  })
  const surface=root.querySelector('.doc-page')
  let doc,file,page,number,values,marks=[],selected,dirty=false
  const discard=()=>!dirty||confirm('Discard unsaved changes to this form? Save a local draft first to resume later.')
  const past=[],future=[]
  const clearSignature=signaturePicker(get,currentSignature,place)
  const snapshot=()=>({values:new Map(values),marks:[...marks],number})
  function remember() {
    dirty=true
    past.push(snapshot())
    if(past.length>65) past.shift()
    future.length=0
    buttons()
  }
  function buttons() {
    get('undo').disabled=!past.length
    get('redo').disabled=!future.length
  }
  function restore(stack,other) {
    const state=stack.at(-1)
    run('Restoring changes…',async signal=>{
      const next=state.number===number?page:await sheet(doc,state.number,signal)
      other.push(snapshot())
      dirty=true
      stack.pop()
      values=state.values;marks=state.marks
      display(next,state.number)
    })
  }
  get('undo').onclick=()=>restore(past,future)
  get('redo').onclick=()=>restore(future,past)
  function select(item,el) {
    selected=item
    if(el) {
      get('marks').querySelector('.chosen')?.classList.remove('chosen')
      el.classList.add('chosen')
    }
    get('selection').hidden=!item
    get('edit').parentElement.hidden=!item||!!item.image||!!item.symbol
    if(get('edit').value!==(item?.text||'')) get('edit').value=item?.text||''
  }
  function paint(item) {
    select(item)
    paintMarks(get('marks'),marks,number,item,select,replace)
    buttons()
  }
  function replace(from,to) {
    remember()
    marks[marks.indexOf(from)]=to
    paint(to)
  }
  function place(data) {
    remember()
    const item=fit({x:.34,y:.49,page:number,...markSize(data,page.view),...data})
    const neighbors=marks.filter(m=>m.page===number && item.x<m.x+m.w && item.x+item.w>m.x)
    const free=[item.y,...neighbors.map(m=>m.y+m.h+.018),.04].find(y=>
      y+item.h<=1 && neighbors.every(m=>y+item.h<=m.y || y>=m.y+m.h))
    if(free!==undefined) item.y=free
    marks.push(item)
    paint(item)
    const box=surface.parentElement
    box.scrollTop=(item.y+item.h/2)*surface.offsetHeight-box.clientHeight/2
    box.scrollLeft=(item.x+item.w/2)*surface.offsetWidth-box.clientWidth/2
    if(matchMedia('(max-width:800px)').matches) box.scrollIntoView({block:'center'})
  }
  get('add').onclick=()=>{
    const text=get('text').value.trim()
    if(!text) {get('text').focus();say('Enter text to place on the page.');return}
    place({text});get('text').value='';say('')
  }
  get('edit').oninput=e=>{
    const text=e.target.value
    const size=markSize({text},page.view)
    const w=size.w*selected.h/size.h
    replace(selected,fit({...selected,text,w}))
  }
  get('date').onclick=()=>place({text:new Date().toLocaleDateString()})
  get('tick').onclick=()=>place({symbol:true,text:'✓'})
  get('cross').onclick=()=>place({symbol:true,text:'✕'})
  get('duplicate').onclick=()=>place({...selected,x:selected.x+.02,y:selected.y+selected.h+.01})
  get('delete').onclick=()=>{remember();marks.splice(marks.indexOf(selected),1);paint()}
  get('larger').onclick=()=>replace(selected,fit(selected,1.15))
  get('smaller').onclick=()=>replace(selected,fit(selected,1/1.15))
  for(const [key,ratio] of [['left',0],['center',.5],['right',1]]) {
    get(key).onclick=()=>replace(selected,fit({...selected,x:.05+ratio*(.9-selected.w)}))
  }
  get('repeat').onclick=()=>run('Placing copies…',async signal=>{
    const items=[]
    for(const n of targets(get('repeatPages').value,doc.numPages)) {
      if(n===number) continue
      const view=(await doc.getPage(n)).getViewport({scale:1})
      signal.throwIfAborted()
      items.push(fit({...selected,page:n,w:selected.w*page.view.width/view.width,h:selected.h*page.view.height/view.height}))
    }
    if(!items.length) throw Error('Include at least one other page.')
    remember();marks.push(...items)
    say('Added to '+items.length+' other '+(items.length===1?'page.':'pages.'))
  })
  function fields() {
    showFields(get('fields'),page,values,(name,entry,el)=>{
      remember()
      values.set(name,entry)
      for(const other of get('fields').children) {
        if(other===el||other.getAttribute('aria-label')!==name) continue
        if(entry.kind==='check') other.checked=el.checked
        else other.value=el.value
      }
    })
  }
  function display(next,n) {
    page=next
    number=n
    surface.querySelector('canvas').replaceWith(page.canvas)
    surface.parentNode.scrollTo(0,0)
    get('pages').value=n
    get('next').disabled=n===doc.numPages
    get('prev').disabled=n===1
    fields()
    paint()
  }
  function saved(exists) {
    get('saved').hidden=!exists
    get('forget').hidden=!exists
  }
  saved(false)
  draft('count').then(saved).catch(()=>{})
  get('draft').onclick=()=>run('Saving draft…',async signal=>{
    if(!get('saved').hidden && !confirm('Replace the existing local draft?')) return
    await draft('put',{file,...snapshot()})
    saved(true)
    if(!signal.aborted) {dirty=false;say('Saved on this device. Save again after further edits.')}
  })
  get('discard').onclick=get('forget').onclick=()=>run('Deleting draft…',async signal=>{
    if(!confirm('Delete the saved copy from this browser?')) return
    await draft('delete')
    saved(false)
    if(doc) dirty=true
    if(!signal.aborted) say('Draft deleted.')
  })
  get('resume').onclick=()=>load(null)
  function load(input) {
    if(!discard()) return
    return run('Opening PDF…',async signal=>{
      const stored=input?null:await draft('get')
      signal.throwIfAborted()
      if(!input && !stored) {saved(false);throw Error('No local draft was found.')}
      input??=stored.file
      const pdf=await openPdf(input,signal,{allowForms:true})
      try {
        const first=await sheet(pdf,stored?.number||1,signal)
        signal.throwIfAborted()
        doc?.loadingTask.destroy()
        dirty=false
        doc=pdf;file=input;values=stored?.values||new Map();marks=stored?.marks||[]
        get('text').value=get('repeatPages').value=''
        get('zoom').value='100'
        surface.style.width='100%'
        past.length=future.length=0
        clearSignature()
        get('pages').replaceChildren(...Array.from({length:doc.numPages},(_,i)=>new Option('Page '+(i+1)+' of '+doc.numPages,i+1)))
        show(file)
        display(first,stored?.number||1)
      } finally {if(pdf!==doc) await pdf.loadingTask.destroy()}
    })
  }
  function go(n) {
    get('pages').value=number
    run('Opening page…',async signal=>display(await sheet(doc,n,signal),n))
  }
  choose(load)
  get('next').onclick=()=>go(number+1)
  get('prev').onclick=()=>go(number-1)
  get('pages').onchange=e=>go(+e.target.value)
  get('zoom').onchange=e=>surface.style.width=e.target.value+'%'
  get('clear').onclick=()=>{
    if(!discard()) return
    doc?.loadingTask.destroy();doc=file=values=page=null;dirty=false
    past.length=future.length=0
    selected=null;marks=[]
    get('text').value=get('edit').value=''
    clearSignature()
    get('marks').replaceChildren()
    get('fields').replaceChildren()
    surface.querySelector('canvas').width=1
    show(null);say('')
  }
  get('save').onclick=()=>run('Preparing your copy…',async signal=>{
    const blob=await writeForm(file,values,marks,doc,get('format').value==='flat',signal)
    signal.throwIfAborted()
    download(blob,file.name.replace(/\.pdf$/i,'')+'-filled.pdf')
    dirty=false
  })
  return {cancel(){cancel();get('dialog').close()},refresh(){}}
}
