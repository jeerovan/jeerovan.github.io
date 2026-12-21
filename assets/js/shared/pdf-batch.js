import {button,documentTool} from './document-tool.js'
import {bytes} from './controls.js'
import {openPdf,renderPage} from '../pdf/reader.js'
import {uniqueName} from '../pdf/media.js'
import {zip} from '../favicon/zip.js'

export function pdfBatch(root,{key,prompt,pick,accept,hint,options,action,compare=false,settings,process,suffix,extra=''}) {
  const {get,choose,run,show,cancel,say,download}=documentTool(root,key,{
    multiple:true,prompt,pick,change:'Change files',accept,hint,
    body:`<div class="doc-grid pdf-batch">
      <div>
        <div class="doc-panel" data-local="files"></div>
        <div data-local="preview" hidden>
          <div class="doc-bar row spread">
            <div class="row">${button('prev','←')}<select data-local="pages" aria-label="Preview page"></select>${button('next','→')}</div>
            <select data-local="zoom" aria-label="Preview zoom"><option value="100">Fit width</option><option value="160">160%</option><option value="240">240%</option></select>
          </div>
          <label data-local="compare" hidden><span class="row spread">Original <span>Compressed</span></span>
            <input type="range" min="0" max="100" value="50" data-local="slider" aria-label="Before and after"></label>
          <div class="doc-sheet"><div class="doc-page" data-local="surface"></div></div>
        </div>
      </div>
      <div class="doc-panel">
        <h2>${action}</h2>
        <div data-local="settings">${options}</div>
        ${button('process',action,true)}
        <p data-local="report"></p>
        ${button('save','Download PDF')}
        ${button('zip','Download ZIP')}
        ${extra}
      </div>
    </div>`
  })
  let list=[],index=0,number=1,count=0
  const current=()=>list[index]
  const surface=get('surface')
  const ready=()=>list.filter(item=>item.blob)
  function update() {
    const selected=current()
    get('report').textContent=selected?.note||selected?.error||''
    get('save').disabled=!selected?.blob
    get('zip').disabled=!ready().length
    get('zip').hidden=list.length<2
    get('files').replaceChildren(...list.map((item,i)=>{
      const b=document.createElement('button')
      const label=document.createElement('span'),meta=document.createElement('small')
      label.textContent=item.file.name
      meta.textContent=bytes(item.file.size)+(item.error?' · '+item.error:item.blob?' → '+bytes(item.blob.size)+(item.over?' · Above limit':''):'')
      if(item.error||item.over) meta.className='batch-warning'
      b.setAttribute('aria-current',String(i===index))
      b.append(label,meta)
      b.onclick=()=>{index=i;number=1;update();run('Loading page…',signal=>preview(signal))}
      return b
    }))
  }
  function wipe() {
    for(const c of surface.querySelectorAll('canvas')) c.width=0
    surface.replaceChildren()
    get('preview').hidden=true
    get('compare').hidden=true
  }
  function slide() {
    surface.style.setProperty('--cut',get('slider').value+'%')
  }
  get('slider').oninput=slide
  get('zoom').onchange=e=>surface.style.width=e.target.value+'%'
  async function preview(signal) {
    const item=current()
    wipe()
    if(!item || item.error || (!compare&&!item.blob)) return
    const docs=[]
    try {
      for(const file of compare&&item.blob?[item.file,item.blob]:[item.blob||item.file]) {
        const pdf=await openPdf(file,signal,{textOnly:true})
        docs.push(pdf)
        signal.throwIfAborted()
        count=pdf.numPages
        number=Math.min(count,number)
        const canvas=await renderPage(pdf,{number,turns:0},signal,1600,false,3)
        signal.throwIfAborted()
        surface.append(canvas)
      }
      get('compare').hidden=docs.length<2
      get('preview').hidden=false
      get('pages').replaceChildren(...Array.from({length:count},(_,i)=>new Option('Page '+(i+1)+' of '+count,i+1)))
      get('pages').value=number
      get('prev').disabled=number===1
      get('next').disabled=number===count
      if(docs.length===2) {
        surface.append(document.createElement('span'))
        slide()
      }
      surface.parentElement.scrollTo(0,0)
    } finally {await Promise.all(docs.map(doc=>doc.loadingTask.destroy()))}
  }
  function go(n) {
    number=n
    run('Loading page…',signal=>preview(signal))
  }
  get('prev').onclick=()=>go(number-1)
  get('next').onclick=()=>go(number+1)
  get('pages').onchange=e=>go(+e.target.value)
  choose(files=>{
    if(files.length>20 || files.reduce((sum,f)=>sum+f.size,0)>150000000) {
      say('Choose up to 20 files and 150 MB per batch.','error')
      return
    }
    const used=new Set()
    list=files.map(file=>({file,name:uniqueName(file.name.replace(/\.[^.]+$/,'')+suffix,'document',used)}))
    index=0;number=1;get('zoom').value='100';surface.style.width='100%'
    show(files.length===1?'1 file':files.length+' files')
    update()
    run('Loading preview…',async signal=>{
      try {await preview(signal)} catch(e) {
        if(!signal.aborted) {current().error=e.message;update();throw e}
      }
    })
  })
  get('settings').oninput=()=>{
    if(!ready().length) return
    list=list.map(({file,name})=>({file,name}))
    wipe();update()
    say('Options changed. Run again to refresh the output.')
  }
  get('clear').onclick=()=>{
    list=[];wipe();update();show(null);say('')
    get('pages').replaceChildren()
  }
  get('process').onclick=()=>run(action+'…',async (signal,progress)=>{
    const config=settings(get)
    for(const [i,item] of list.entries()) {
      signal.throwIfAborted()
      const notify=text=>progress((list.length>1?(i+1)+' / '+list.length+' · ':'')+text)
      const {file,name}=item
      try {
        const result=await process(file,config,signal,notify)
        signal.throwIfAborted()
        list[i]={file,name,...result}
      } catch(e) {
        signal.throwIfAborted()
        list[i]={file,name,error:e.message}
      }
      if(i===index) wipe()
      update()
    }
    if(!ready().length) throw Error(current().error||'Could not create a PDF.')
    if(!current().blob) index=list.findIndex(item=>item.blob)
    number=1;update()
    await preview(signal)
    signal.throwIfAborted()
    say(ready().length+' of '+list.length+' ready. '+(list.length>1?'Select a file to review it.':'Review before saving.'))
  })
  get('save').onclick=()=>download(current().blob,current().name)
  get('zip').onclick=()=>run('Creating ZIP…',async signal=>{
    const entries={}
    for(const {blob,name} of ready()) {
      entries[name]=new Uint8Array(await blob.arrayBuffer())
      signal.throwIfAborted()
    }
    download(zip(entries),'documents.zip')
  })
  return {get,cancel,refresh(){}}
}
