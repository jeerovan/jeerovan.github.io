import {bytes,exactBytes,download,message} from '../shared/controls.js'
import {byteLimit,Draft} from '../shared/rules.js'
import {uniqueName,bitmap} from './media.js'
import {openPdf,renderPage} from './reader.js'

const $el = (tag,text) => {
  const el=document.createElement(tag)
  if (text!==undefined) el.textContent=text
  return el
}

function limitOf(options) {
  return options.limit ? byteLimit(options.limit,options.unit,options.rule) : Infinity
}

export function outputPanel(root,getState) {
  root.innerHTML = `
    <h2>Prepare files</h2>
    <details><summary>Naming and limits</summary>
      <label>Filename prefix (optional)<input id="prefix" maxlength="60" autocomplete="off" placeholder="Suggest from headings"></label>
      <label class="check"><input type="checkbox" id="remember">Remember this prefix on this device</label>
      <div class="fields">
        <label>Rule<select id="doc-rule"><option value="under">Under</option><option value="atMost">At most</option></select></label>
        <label>Limit per file<input id="doc-limit" inputmode="decimal" placeholder="No limit"></label>
        <label>Unit<select id="doc-unit"><option>MB</option><option>KB</option><option>B</option></select></label>
      </div>
      <p id="doc-maximum"></p>
      <div id="scan-option">
        <button id="scan-check">Check for scanned images</button>
        <label hidden class="check" id="scan-label"><input type="checkbox" id="scan">Image-only copy · recompress scanned pages</label>
      </div>
      <label class="check" id="resolution"><input type="checkbox" id="reduce">Allow lower resolution when needed</label>
    </details>
    <div id="file-plan"></div>
    <p id="advice"></p>
    <div class="row actions">
      <button id="generate" class="primary">Verify PDFs</button>
      <button id="print-photos">Print photos</button>
      <button id="abort-output" hidden>Cancel</button>
    </div>
    <p role="status"></p>
    <div id="outputs"></div>
    <div id="proof" hidden>
      <h2>Review output</h2>
      <div class="row">
        <button id="proof-prev">Previous</button><span id="proof-label"></span><button id="proof-next">Next</button>
        <button id="proof-zoom" aria-pressed="false">100%</button><button id="proof-close">Close</button>
      </div>
      <div class="preview" id="proof-view"></div>
    </div>`
  const $=s=>root.querySelector(s)
  const status=$('[role=status]')
  const prefs='jeerovan-pdf-prefix'
  let controller,proof,plan=[],overrides=new Map()
  const downloads=new Set()
  try {
    $('#prefix').value=localStorage.getItem(prefs)||''
    $('#remember').checked=!!$('#prefix').value
  } catch { $('#remember').disabled=true }

  function closeProof() {
    proof?.controller.abort()
    proof?.doc?.loadingTask.destroy()
    proof=null
    $('#proof').hidden=true
    $('#proof-view').replaceChildren()
  }
  function cancel() {
    controller?.abort()
    for (const draft of downloads) draft.invalidate()
    downloads.clear()
    controller=null
    closeProof()
    $('#abort-output').hidden=true
    $('#generate').disabled=false
    $('#print-photos').disabled=false
    $('#scan-check').disabled=false
    $('#outputs').replaceChildren()
    message(status,'')
  }
  function reset() {
    cancel()
    overrides.clear()
    $('#doc-limit').value=''
    $('#doc-maximum').textContent=''
    $('#scan-label').hidden=true
    $('#reduce').checked=$('#scan').checked=false
    $('#scan-check').hidden=false
    $('#file-plan').replaceChildren()
  }
  function begin() {
    cancel()
    controller=new AbortController()
    $('#abort-output').hidden=false
    $('#generate').disabled=$('#print-photos').disabled=$('#scan-check').disabled=true
    return controller.signal
  }
  function finish(signal) {
    if (signal.aborted) return
    $('#abort-output').hidden=true
    $('#generate').disabled=$('#print-photos').disabled=$('#scan-check').disabled=false
  }
  function names() {
    const used=new Set()
    const {analysis,sources}=getState()
    const prefix=$('#prefix').value.trim()
    plan.forEach((entry,i)=>{
      const data=analysis.get(entry.items[0].id)
      const unsigned=entry.items.some(p=>sources.get(p.source).unsigned)
      const fallback=(unsigned?'Unsigned copy ':'Document ')+String(i+1).padStart(2,'0')
      const suggested=prefix ? prefix+' '+String(i+1).padStart(2,'0') :
        data?.heading ? [unsigned?'Unsigned':null,data.heading,data.date].filter(Boolean).join(' ') : fallback
      entry.name=uniqueName(entry.settings.name || suggested,fallback,used)
      entry.label.textContent=entry.name
      entry.field.placeholder=suggested
    })
  }
  function refresh() {
    cancel()
    const {map,photos,sources}=getState()
    const area=$('#file-plan')
    area.replaceChildren()
    $('#print-photos').hidden=!photos
    $('#scan-option').hidden=photos
    $('#resolution').hidden=!photos && !$('#scan').checked
    $('#advice').textContent=!map.valid ? 'Restore a page or merge the empty group.' :
      photos ? 'Confirm the order above. Each photo gets its own page. Transparent areas print white.' :
      map.groups.some(group=>group.some(p=>p.correction)) ? 'Corrected pages will be images without selectable text or clickable links. Review them before downloading.' :
      [...sources.values()].some(s=>s.unsigned) ? 'Review the unsigned pages before saving. The new files do not carry the original digital signatures.' :
      'Review suggested splits before verifying. Unedited documents keep their original bytes.'
    $('#generate').disabled=$('#print-photos').disabled=!map.valid
    plan=[]
    if (!map.valid) return
    map.groups.forEach((items,i)=>{
      const id=items[0].id
      const settings=overrides.get(id) || {name:'',limit:'',rule:'under',unit:'MB'}
      overrides.set(id,settings)
      const details=$el('details')
      details.innerHTML=`<summary></summary>
        <label>Filename<input maxlength="110" autocomplete="off" data-field="name"></label>
        <div class="fields">
          <label>Rule<select data-field="rule"><option value="under">Under</option><option value="atMost">At most</option></select></label>
          <label>Override limit<input data-field="limit" inputmode="decimal" placeholder="Use default"></label>
          <label>Unit<select data-field="unit"><option>MB</option><option>KB</option><option>B</option></select></label>
        </div>`
      const label=$el('strong')
      const summary=details.querySelector('summary')
      summary.append(label,document.createTextNode(' · Pages '+items.map(p=>p.number).join(', ')))
      for (const field of details.querySelectorAll('[data-field]')) {
        const key=field.dataset.field
        field.value=settings[key]
        field.oninput=()=>{settings[key]=field.value}
      }
      area.append(details)
      plan.push({items,settings,label,field:details.querySelector('[data-field=name]')})
    })
    names()
  }
  const globalSettings=()=>({limit:$('#doc-limit').value,rule:$('#doc-rule').value,unit:$('#doc-unit').value})
  root.oninput=event=>{
    cancel()
    names()
    $('#resolution').hidden=!getState().photos && !$('#scan').checked
    $('#generate').disabled=$('#print-photos').disabled=!getState().map.valid
    try {
      if (event.target===$('#remember') || event.target===$('#prefix')) {
        if ($('#remember').checked) localStorage.setItem(prefs,$('#prefix').value)
        else if (event.target===$('#remember')) localStorage.removeItem(prefs)
      }
      $('#doc-maximum').textContent=''
      const n=limitOf(globalSettings())
      $('#doc-maximum').textContent=Number.isFinite(n)?'Maximum '+exactBytes(n):''
    } catch (e) { message(status,e.message,'error') }
  }
  $('#abort-output').onclick=()=>{cancel();message(status,'Canceled. You can retry.')}
  $('#scan-check').onclick=async()=>{
    const signal=begin()
    message(status,'Checking page content…')
    try {
      const {proveScan}=await import('./writer.js')
      await proveScan(getState().sources,signal)
      signal.throwIfAborted()
      $('#scan-label').hidden=false
      $('#scan-check').hidden=true
      message(status,'Every page contains a single scanned image. Review quality before downloading.')
    } catch(e) { if (!signal.aborted) message(status,e.message,'warning') }
    finally { finish(signal) }
  }

  async function showResult(index) {
    const state=proof
    if (!state?.doc || index<0 || index>=state.doc.numPages) return
    const ticket=++state.ticket
    try {
      const canvas=await renderPage(state.doc,{number:index+1,turns:0},state.controller.signal,
        state.zoom ? (state.edges?.[index] || 4096) : 1200,false,state.zoom ? (state.edges ? Infinity : 96/72) : 2)
      if (state!==proof || ticket!==state.ticket) return
      state.index=index
      state.seen.add(index)
      if (state.seen.size===state.doc.numPages) state.approve.disabled=false
      $('#proof-view').classList.toggle('actual',state.zoom)
      $('#proof-view').replaceChildren(canvas)
      $('#proof-label').textContent=(index+1)+' / '+state.doc.numPages
      $('#proof-prev').disabled=index===0
      $('#proof-next').disabled=index===state.doc.numPages-1
      $('#proof-zoom').setAttribute('aria-pressed',state.zoom)
    } catch(e) { if (proof===state) message(status,e.message,'error') }
  }
  $('#proof-close').onclick=closeProof
  $('#proof-prev').onclick=()=>showResult(proof.index-1)
  $('#proof-next').onclick=()=>showResult(proof.index+1)
  $('#proof-zoom').onclick=()=>{proof.zoom=!proof.zoom;showResult(proof.index)}

  function result(entry,record,scan) {
    const section=$el('section')
    section.append($el('strong',entry.name))
    $('#outputs').append(section)
    if (record.error) {
      const error=$el('p')
      message(error,record.error,'error')
      section.append(error)
      return
    }
    const {blob,description}=record
    const draft=new Draft()
    draft.verify(draft.start(),blob,entry.name,{pages:entry.items.length>0,size:blob.size<=record.limit})
    downloads.add(draft)
    const info=$el('p','✓ '+bytes(blob.size)+' · '+entry.items.length+(entry.items.length===1?' page':' pages')+' · '+description)
    info.title=exactBytes(blob.size)
    const row=$el('div')
    row.className='row'
    const preview=$el('button','Review')
    const save=$el('button','Download PDF')
    save.className='primary'
    const approve=$el('button','Approve quality')
    approve.disabled=true
    save.disabled=scan
    if (scan) section.append($el('p','Review every page, then approve the image quality.'))
    approve.onclick=()=>{save.disabled=false;approve.hidden=true}
    save.onclick=()=>download(draft,status)
    const seen=new Set()
    preview.onclick=async()=>{
      closeProof()
      const state=proof={controller:new AbortController(),index:0,ticket:0,seen,approve,zoom:false,edges:record.edges}
      try {
        const doc=await openPdf(blob,state.controller.signal)
        if (proof!==state) return doc.loadingTask.destroy()
        state.doc=doc
        $('#proof').hidden=false
        await showResult(0)
        if (proof===state) $('#proof').scrollIntoView({block:'nearest'})
      } catch(e) {if (proof===state) message(status,e.message,'error')}
    }
    row.append(preview)
    if (scan) row.append(approve)
    row.append(save)
    section.append(info,row)
  }

  $('#generate').onclick=async()=>{
    const {sources,map,ready}=getState()
    if (!map.valid || !ready()) return
    const signal=begin()
    const scan=$('#scan').checked
    try {
      const {generate}=await import('./writer.js')
      let passed=0
      for (const [i,entry] of plan.entries()) {
        signal.throwIfAborted()
        const progress=text=>message(status,'File '+(i+1)+' of '+plan.length+' · '+text)
        progress('Verifying…')
        try {
          const limit=limitOf(entry.settings.limit ? entry.settings : globalSettings())
          const record=await generate(entry.items,sources,{limit,scan,reduce:$('#reduce').checked},signal,progress)
          signal.throwIfAborted()
          result(entry,{...record,limit},scan)
          passed++
        } catch(e) {
          signal.throwIfAborted()
          result(entry,{error:e.message},scan)
        }
      }
      message(status,passed+' of '+plan.length+' files verified.',passed===plan.length?'success':'warning')
    } catch(e) {
      if (!signal.aborted) message(status,'Cannot load the PDF writer. Reload and retry.','error')
    } finally { finish(signal) }
  }

  $('#print-photos').onclick=async()=>{
    const {sources,map,ready}=getState()
    if (!map.valid || !ready()) return
    const signal=begin()
    const pages=$el('div')
    pages.id='print-pages'
    try {
      for (const item of map.groups.flat()) {
        message(status,'Preparing page '+item.number+'…')
        pages.append(await bitmap(sources.get(item.source),item,signal,2400))
      }
      signal.throwIfAborted()
      document.body.append(pages)
      window.print()
      message(status,'Use Check file size to measure a saved PDF.')
    } catch (e) { if (!signal.aborted) message(status,e.message,'error') }
    finally { pages.remove(); finish(signal) }
  }
  return {refresh,reset,cancel,names}
}
