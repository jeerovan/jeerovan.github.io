import {view} from './view.js'
import {productForm,labelForm,dimension} from './input.js'
import {layout,readTemplate} from './model.mjs'
import {label,paintLabel,verifyCanvas} from './label.js'
import {output} from './output.js'
import {message,downloadFile} from '../shared/controls.js'

const total=(n,name)=>n+' '+name+(n===1?'':'s')

export function barcodeMaker(root) {
  root.classList.add('barcode-maker')
  root.innerHTML=view()
  const get=id=>root.querySelector('#bc-'+id)
  const status=root.querySelector('.bc-progress span')
  const buttons=root.querySelectorAll('#bc-buttons button')
  const controls=root.querySelector('.bc-controls')
  const paper=labelForm(get),{cfg}=paper
  let codec,job,sheet,entries=[],positions=[],current=0,page=0,blocked=true
  const products=productForm(root,get,()=>{current=0;refresh()})
  refresh()
  import('../../vendor/barcode/codec.mjs').then(module=>{
    codec=module
    refresh()
  }).catch(()=>message(get('error'),'Could not load the barcode tools. Reload this page and try again.','error'))

  function busy(active) {
    for(const b of buttons) b.disabled=active || blocked
    get('calibrate').disabled=get('template').disabled=active || !sheet
    get('stop').hidden=!active
    controls.inert=active
    get('browse').inert=active
  }
  function cancel() {
    if(!job) return
    job.abort()
    job=null
    busy(false)
    message(status,'Cancelled.')
  }
  function showIssues(issues,mode) {
    get('errors').hidden=!issues.length
    get('skip').parentElement.hidden=!entries.length
    get('issue-count').textContent=mode==='single'?'Check this label':total(issues.length,'row')+' to fix'
    get('errors').querySelector('ol').replaceChildren(...issues.map(({line,reason})=>{
      const li=document.createElement('li')
      li.textContent=(mode==='single'?'':line+' · ')+reason
      return li
    }))
  }
  function refresh(keepSkip=false) {
    cancel()
    message(status,'')
    if(!keepSkip) get('skip').checked=false
    blocked=true
    sheet=null
    entries=[]
    positions=[]
    get('picture').replaceChildren()
    get('browse').hidden=get('sheet').hidden=get('errors').hidden=true
    for(const id of ['badge','error','warning','info','caption']) get(id).textContent=''
    get('zips').hidden=true
    try {
      if(!codec) {
        get('picture').textContent='Loading barcode tools…'
        return
      }
      sheet=layout(cfg,1)
      const {format,items,issues,mode}=products.read()
      for(const item of items) {
        try {
          const spec=label(item,format,cfg,codec)
          positions.push(...Array(item.copies).fill(entries.length))
          entries.push({item,spec})
        } catch(e) {issues.push({line:item.line,reason:e.message})}
      }
      showIssues(issues.sort((a,b)=>a.line-b.line),mode)
      if(!entries.length) throw Error(issues[0].reason)
      sheet=layout(cfg,positions.length)
      const options=entries.map(({item},i)=>new Option(item.value+(item.name?' · '+item.name:''),i))
      get('current').replaceChildren(...options)
      get('browse').hidden=get('zips').hidden=entries.length<2
      get('longest').hidden=!entries.some(({item})=>item.name)
      get('sheet').hidden=false
      get('caption').textContent=entries.length>1?
        'PDF includes all copies. PNG and SVG save this label. ZIP includes one file per product.':
        'PDF includes all copies. PNG and SVG save one label.'
      const size=dimension(cfg.w,cfg.unit)+' × '+dimension(cfg.h,cfg.unit)+' '+cfg.unit
      get('info').textContent=[total(entries.length,'product'),total(positions.length,'label'),total(sheet.pages,'page'),size].join(' · ')
      blocked=issues.length>0 && !get('skip').checked
      if(issues.length) message(get('error'),blocked?'Fix the flagged rows or select “Use only valid rows” to download.':
        'Excluding '+total(issues.length,'row')+' from downloads.',blocked?'error':'warning')
      preview(Math.min(current,entries.length-1))
    } catch(e) {
      blocked=true
      message(get('error'),e.message,'error')
    } finally {busy(false)}
  }
  function preview(index) {
    current=index
    const {spec}=entries[index]
    const canvas=paintLabel(spec)
    canvas.setAttribute('aria-label','Label for '+spec.value)
    get('picture').replaceChildren(canvas)
    get('current').value=index
    get('prev').disabled=!index
    get('next').disabled=index===entries.length-1
    get('warning').textContent=spec.warnings.join(' ')
    drawPage(sheet.slot(positions.indexOf(index)).page)
    try {
      verifyCanvas(canvas,spec,codec)
      get('badge').textContent='✓ Bars decoded'
    } catch(e) {
      blocked=true
      get('badge').textContent=''
      message(get('error'),e.message,'error')
      busy(false)
    }
  }
  function drawPage(index) {
    page=index
    const canvas=get('sheet').querySelector('canvas'),ctx=canvas.getContext('2d')
    const factor=720/Math.max(sheet.pw,sheet.ph)
    canvas.width=Math.ceil(sheet.pw*factor)
    canvas.height=Math.ceil(sheet.ph*factor)
    ctx.scale(factor,factor)
    ctx.strokeStyle='#80745e'
    ctx.lineWidth=1.5/factor
    for(let i=0;i<sheet.capacity;i++) {
      const {x,y}=sheet.slot(i)
      ctx.strokeRect(x,y,cfg.w,cfg.h)
    }
    for(const [i,product] of positions.entries()) {
      const {x,y,page:n}=sheet.slot(i)
      if(n!==index) continue
      ctx.fillStyle=product===current?'#205448':'#b1c9aa'
      ctx.fillRect(x+1,y+1,cfg.w-2,cfg.h-2)
    }
    get('page').textContent=(page+1)+' / '+sheet.pages
    get('back').disabled=page===0
    get('forward').disabled=page===sheet.pages-1
  }

  controls.addEventListener('input',e=>{
    if(e.target.type==='file') return
    const id=e.target.id.slice(3)
    if(id==='list') current=0
    paper.edit(id)
    products.edit(id)
    refresh(id==='skip')
  })
  get('prev').ariaLabel='Previous product'
  get('next').ariaLabel='Next product'
  get('prev').onclick=()=>preview(current-1)
  get('next').onclick=()=>preview(current+1)
  get('current').onchange=e=>preview(+e.target.value)
  get('longest').onclick=()=>preview(entries.reduce((best,{item},i)=>item.name.length>entries[best].item.name.length?i:best,0))
  get('back').onclick=()=>drawPage(page-1)
  get('forward').onclick=()=>drawPage(page+1)
  get('zero').onclick=()=>{paper.load({dx:0,dy:0});refresh()}
  get('stop').onclick=cancel
  get('jump').onclick=()=>root.querySelector('.bc-preview').focus()
  function save(text,name,type) {
    downloadFile({name,blob:new Blob([text],{type})},status)
  }
  get('sample').onclick=()=>save(products.sample(),'sample-labels.csv','text/csv')
  get('template').onclick=()=>save(JSON.stringify({
    version:'Jeerovan barcode labels 1',settings:cfg,format:get('format').value
  }),'barcode-layout.jeerolabel','application/json')
  get('import').onclick=()=>get('file').click()
  get('load').onclick=()=>get('config').click()
  for(const id of ['file','config']) get(id).onchange=async e=>{
    const file=e.target.files[0]
    if(!file) return
    e.target.value=''
    try {
      if(file.size>512000) throw Error('Choose a text file up to 512 KB.')
      const text=await file.text()
      if(id==='file') products.setList(text)
      else {
        const {settings,format}=readTemplate(text)
        paper.load(settings)
        products.useFormat(format)
      }
    } catch(err) {
      message(status,err instanceof SyntaxError?'Choose a saved barcode template.':err.message,'error')
    }
  }
  async function download(type) {
    if(job || (blocked && type!=='calibrate')) return
    job=new AbortController()
    const {signal}=job
    busy(true)
    const progress=text=>{if(!signal.aborted) message(status,text)}
    progress('Preparing file…')
    try {
      const result=await output(type,{entries,cfg:{...cfg},sheet,codec,current},signal,progress)
      signal.throwIfAborted()
      downloadFile(result,status)
    } catch(e) {
      if(!signal.aborted) message(status,e.message || 'Export failed. Try a smaller batch.','error')
    } finally {
      if(!signal.aborted) {job=null;busy(false)}
    }
  }
  for(const button of [...buttons,get('calibrate')]) button.onclick=()=>download(button.id.slice(3))
  return {cancel}
}
