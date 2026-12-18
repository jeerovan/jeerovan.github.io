import {message,downloadFile,bytes} from '../shared/controls.js'
import {view} from './view.js'
import {sheet} from './sheet.js'
import {applyChange,compare,editSource,filters,normalize,merge,validate,readText,eolName,bytesOf,maxBytes} from './model.mjs'
import {readDocument} from '../ocr/import.js'
import {bindLanguagePicker} from '../ocr/picker.js'
import {activeFilters,report} from './report.mjs'

const example=[
  'Saturday at the museum\nMeet at the east gate at 6 pm.\nBring a printed ticket.\nThe gallery tour lasts 45 minutes.\nSee you there!',
  'Saturday at the museum\nMeet at the west gate at 7 pm.\nThe gallery tour lasts 45 minutes.\nStay for tea in the courtyard.\nSee you there!'
]
const sides=['a','b']
const empty=()=>({a:'',b:'',files:{}})
const number=n=>n.toLocaleString('en-US')

async function readSource(file,signal,progress,language) {
  // Apply the comparison limit as each page contributes text.
  let size=0
  const result=await readDocument(file,signal,language,progress,content=>{
    if(content) size+=bytesOf(content)+(size?2:0)
    if(size>maxBytes) throw Error('Extracted text exceeds 1 MB. Choose a shorter PDF.')
  })
  if(!result) return {text:await readText(file),meta:{name:file.name}}
  const {text,note,blank}=result
  validate(text)
  return {text,meta:{name:file.name,note,blank}}
}

export function textCompare(root) {
  root.classList.add('compare')
  root.innerHTML=view()
  const get=id=>root.querySelector('#tc-'+id)
  const status=get('message'),saved=get('saved')
  bindLanguagePicker(get('ocr'),status)
  const back=[],forward=[]
  let source=empty(),options={level:'word'},decisions=[],active=0,result
  let timer,worker,typing
  const imports=new Map()
  const lines=sheet(get,id=>{active=id;lines.show(id,false)})
  const narrow=matchMedia('(max-width: 42rem)')
  let customLayout=false
  get('layout').value=narrow.matches?'inline':'split'
  narrow.onchange=()=>{
    if(customLayout) return
    get('layout').value=narrow.matches?'inline':'split'
    if(result) lines.render(result,decisions,active)
  }

  function historyUI() {
    get('undo').disabled=!back.length
    get('redo').disabled=!forward.length
    get('swap').disabled=get('clear').disabled=!source.a && !source.b
  }
  const snapshot=()=>({source,options,decisions,active})
  function remember(field) {
    if(!field || typing!==field) {
      back.push(snapshot())
      if(back.length>24) back.shift()
    }
    typing=field
    forward.length=0
    historyUI()
  }
  function restore(from,to) {
    if(!from.length) return
    to.push(snapshot())
    const item=from.pop()
    const same=source===item.source && options===item.options && result
    ;({source,options,decisions,active}=item)
    typing=null
    cancelImports()
    message(status,'')
    if(same) {historyUI();review();return}
    get('level').value=options.level
    for(const k of Object.keys(filters)) get(k).checked=!!options[k]
    refresh()
  }
  get('undo').onclick=()=>restore(back,forward)
  get('redo').onclick=()=>restore(forward,back)

  function sourcesUI() {
    for(const k of sides) {
      const text=source[k],value=normalize(text)
      if(get(k).value!==value) get(k).value=value
      const endings=new Set(Array.from(text.matchAll(/\r\n?|\n/g),m=>m[0]))
      const end=endings.size>1?'Mixed endings':eolName([...endings][0])
      const count=value?value.split('\n').length-Number(value.endsWith('\n')):0
      const name=source.files[k]?.name || ''
      get('name-'+k).textContent=name || end
      get('name-'+k).title=name
      get('count-'+k).textContent=(name && end?end+' · ':'')+number(count)+(count===1?' line':' lines')+' · '+bytes(bytesOf(text))
      if(!imports.has(k)) importInfo(k)
    }
    const ignored=activeFilters(options)
    get('ignored').hidden=!ignored.length
    get('ignored').textContent='Ignoring '+ignored.join(', ').toLowerCase()+'. Ignored differences keep the original text in the merge.'
    historyUI()
  }
  function merged() {return merge(source.a,result.changes,decisions)}
  function review() {
    const total=result.changes.length
    let accepted=0,rejected=0
    for(const d of decisions) {
      if(d===1) accepted++
      if(d===-1) rejected++
    }
    get('output').value=merged()
    const left=total-accepted-rejected
    get('progress').textContent=total?accepted+' accepted · '+rejected+' rejected · '+left+' pending'+
      (left?'. Pending changes keep the original text.':''):'The result keeps the original text.'
    for(const k of ['accept-all','reject-all','reset']) get(k).hidden=!total
    get('reset').disabled=left===total
    get('accept-all').disabled=accepted===total
    get('reject-all').disabled=rejected===total
    lines.review(active,decisions)
    message(saved,'')
  }
  function finish(data,focus) {
    root.setAttribute('aria-busy','false')
    if(data.error) {message(status,data.error,'error');return}
    result=data
    const total=result.changes.length
    if(decisions.length!==total) decisions=Array(total).fill(0)
    active=Math.min(active,Math.max(0,total-1))
    if(focus) focus(result)
    get('total').textContent=total?number(total)+(total===1?' change':' changes'):
      source.a===source.b?'Texts are identical':'No changes with these filters'
    get('results').hidden=false
    get('review').hidden=!total
    get('only').disabled=!total
    get('detail').textContent=total?'Select a highlight to review it. Accept uses the revision. Reject keeps the original. The copy arrows edit the source texts.':''
    if(result.coarse) get('detail').textContent+=' Some large edits are grouped to keep comparison fast.'
    lines.render(result,decisions,active)
    review()
  }
  function refresh(delay=0,focus) {
    sourcesUI()
    clearTimeout(timer)
    worker?.terminate()
    worker=null
    result=null
    const hasText=!!(source.a || source.b)
    get('welcome').hidden=get('format').hidden=hasText
    get('results').hidden=true
    get('sheet').replaceChildren()
    get('output').value=''
    message(saved,'')
    root.setAttribute('aria-busy',String(hasText))
    if(!hasText) return
    const task={original:source.a,revised:source.b,options}
    function run() {
      const local=()=>finish(compare(task.original,task.revised,task.options),focus)
      if(task.original.length+task.revised.length<12000 || !window.Worker) return local()
      try {
        const job=worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
        const done=callback=>{
          if(worker!==job) return
          job.terminate()
          worker=null
          callback()
        }
        job.onmessage=e=>done(()=>finish(e.data,focus))
        job.onerror=e=>{e.preventDefault();done(local)}
        job.postMessage(task)
      } catch {worker?.terminate();worker=null;local()}
    }
    if(delay) timer=setTimeout(run,delay)
    else run()
  }

  function replace(next,field=null,focus=null) {
    for(const k of sides) if(source[k]!==next[k]) imports.get(k)?.abort()
    const reviewed=decisions.some(Boolean)
    remember(field)
    source=next
    decisions=[]
    active=0
    message(status,reviewed && !focus?'Source changed. Undo restores the previous review.':'')
    refresh(field?160:0,focus)
  }
  function update(k,value,preserve=false) {
    const text=preserve?value:editSource(source[k],value)
    try {validate(text)}
    catch(err) {
      get(k).value=normalize(source[k])
      message(status,err.message,'error')
      return
    }
    if(source[k]!==text) replace({...source,[k]:text},k)
  }
  function importInfo(k) {
    const meta=source.files[k]
    message(get('info-'+k),meta?.note || '',meta?.blank?'warning':'')
  }
  function cancelImports() {
    for(const job of imports.values()) job.abort()
  }
  async function open(k,files) {
    const list=Array.from(files)
    if(!list.length) return
    if(list.length>2) return message(status,'Choose one file per side or two files together.','error')
    const targets=list.length===2?sides:[k]
    const job=new AbortController(),{signal}=job
    function finish() {
      for(const side of targets) {
        if(imports.get(side)!==job) continue
        imports.delete(side)
        get('open-'+side).hidden=false
        get('stop-'+side).hidden=true
        importInfo(side)
      }
    }
    for(const side of targets) {
      imports.get(side)?.abort()
      imports.set(side,job)
      get('open-'+side).hidden=true
      get('stop-'+side).hidden=false
      message(get('info-'+side),'Reading file…')
    }
    signal.addEventListener('abort',finish,{once:true})
    message(status,'')
    let current
    try {
      // Read a pair sequentially to release each PDF before opening the next.
      // Commit both together, so a failure cannot replace just one version.
      const loaded=[]
      const language=get('ocr').value
      for(const [i,file] of list.entries()) {
        current=file.name
        const progress=text=>message(get('info-'+targets[i]),text)
        loaded.push(await readSource(file,signal,progress,language))
        signal.throwIfAborted()
      }
      const next={...source,files:{...source.files}}
      loaded.forEach(({text,meta},i)=>{
        next[targets[i]]=text
        next.files[targets[i]]=meta
      })
      finish()
      replace(next)
    } catch(error) {
      if(!signal.aborted) message(status,current+' — '+error.message,'error')
    } finally {finish()}
  }

  for(const k of sides) {
    const area=get(k),file=get('file-'+k),box=area.closest('.tc-field')
    get('open-'+k).onclick=()=>file.click()
    get('stop-'+k).onclick=()=>imports.get(k)?.abort()
    get('open-'+k).setAttribute('aria-label',k==='a'?'Open original file':'Open revised file')
    file.onchange=()=>{open(k,file.files);file.value=''}
    area.oninput=()=>update(k,area.value)
    area.onblur=()=>typing=null
    area.onpaste=e=>{
      if(e.clipboardData?.files.length) {
        e.preventDefault()
        open(k,e.clipboardData.files)
        return
      }
      const pasted=e.clipboardData?.getData('text/plain')
      if(!pasted || area.selectionStart!==0 || area.selectionEnd!==area.value.length) return
      e.preventDefault()
      update(k,pasted,true)
      area.setSelectionRange(area.value.length,area.value.length)
    }
    box.ondragover=e=>{
      if(!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      box.classList.add('tc-over')
    }
    box.ondragleave=e=>{if(!box.contains(e.relatedTarget)) box.classList.remove('tc-over')}
    box.ondrop=e=>{
      box.classList.remove('tc-over')
      if(!e.dataTransfer.files.length) return
      e.preventDefault()
      open(k,e.dataTransfer.files)
    }
  }
  get('clear').onclick=()=>{cancelImports();replace(empty())}
  get('swap').onclick=()=>{
    cancelImports()
    replace({a:source.b,b:source.a,files:{a:source.files.b,b:source.files.a}})
  }
  get('example').onclick=()=>{cancelImports();replace({...empty(),a:example[0],b:example[1]})}
  for(const k of ['level',...Object.keys(filters)]) get(k).onchange=()=>{
    remember()
    options={...options,[k]:k==='level'?get(k).value:get(k).checked}
    message(status,decisions.some(Boolean)?'Comparison changed. Undo restores your earlier choices.':'')
    decisions=[]
    active=0
    refresh()
  }
  for(const key of ['wrap','only','layout']) get(key).onchange=()=>{
    if(key==='layout') customLayout=true
    if(result) lines.render(result,decisions,active)
  }
  for(const [key,delta] of [['prev',-1],['next',1]]) get(key).onclick=()=>{
    active=lines.neighbor(delta)
    lines.show(active)
  }
  function decide(value,all) {
    remember()
    message(status,'')
    decisions=decisions.slice()
    if(all) decisions.fill(value)
    else {
      decisions[active]=value
      const next=decisions.indexOf(0,active+1)
      const pending=next<0?decisions.indexOf(0):next
      if(pending>=0) active=pending
    }
    review()
  }
  for(const [key,value] of [['accept',1],['reject',-1]]) {
    get(key).onclick=()=>decide(value,false)
    get(key+'-all').onclick=()=>decide(value,true)
  }
  get('reset').onclick=()=>decide(0,true)
  for(const k of sides) get('to-'+k).onclick=()=>{
    const c=result.changes[active],index=active,left=k==='a'
    const earlier=result.changes,previous=decisions
    let text
    try {text=applyChange(source[k],c,left)}
    catch(e) {message(status,e.message,'error');return}
    // Adjacent insertions or deletions share one offset. Match both offsets,
    // accounting for the copied text shifting later ranges on the edited side.
    const delta=text.length-source[k].length
    const kept=new Map()
    for(const v of earlier) {
      if(v===c || !previous[v.id]) continue
      const shift=v.id>index?delta:0
      const x=left?v.x+shift:v.x,y=left?v.y:v.y+shift
      kept.set(x+','+y,v)
    }
    replace({...source,[k]:text},null,data=>{
      active=Math.max(0,Math.min(index,data.changes.length-1))
      for(const item of data.changes) {
        const old=kept.get(item.x+','+item.y)
        if(old && old.old===item.old && old.next===item.next) decisions[item.id]=previous[old.id]
      }
    })
  }
  const save=(name,text)=>downloadFile({name,blob:new Blob([text],{type:'text/plain;charset=utf-8'})},saved)
  get('save').onclick=()=>save('merged.txt',merged())
  get('report').onclick=()=>{
    const only=get('scope').value==='changes'
    save(only?'changes.txt':'comparison.txt',report(result,options,decisions,only))
  }
  get('copy').onclick=async()=>{
    try {await navigator.clipboard.writeText(merged());message(saved,'Merged text copied.','success')}
    catch {get('output').focus();get('output').select();message(saved,'Text selected. Use Copy on your device.')}
  }
  refresh()
  return {
    cancel(){cancelImports();message(status,'');message(saved,'')},
    receive(text) {
      validate(text)
      const side=source.a?'b':'a'
      if(source[side] && !confirm('Replace the revised version in Text Compare?')) return false
      cancelImports()
      replace({...source,[side]:text,files:{...source.files,[side]:{name:'Extracted text'}}})
      return true
    }
  }
}
