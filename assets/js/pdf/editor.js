import {pages} from '../shared/pages.mjs'
import {bytes,exactBytes,download,message} from '../shared/controls.js'
import {encode,imageAccept} from '../image/codec.js'
import {perspectiveDialog} from '../image/perspective-dialog.js'
import {groupPages} from './groups.js'
import {intake,bitmap,analyze,similar,dispose,ranges} from './media.js'
import {outputPanel} from './outputs.js'

export function pdfEditor(root,icon,send) {
  root.innerHTML = `
    <p class="pdf-error" role="alert" tabindex="-1" hidden></p>
    <div id="signed-choice" hidden>
      <p>Make a separate PDF from the page content. Digital signatures, form fields, comments, links and bookmarks are omitted. Signature images printed on a page may still be visible.</p>
      <div class="row">
        <button class="primary" id="open-unsigned">Open unsigned copy</button>
        <button id="cancel-unsigned">Cancel</button>
      </div>
    </div>
    <div id="reader-fallback" hidden>
      <p id="offline-size"></p>
      <button id="open-original">View original in browser</button>
      <details><summary>Plan ranges manually</summary>
        <label>Number of pages<input id="offline-count" type="number" min="1"></label>
        <label>Ranges<input id="offline-ranges" placeholder="1-2, 3-5"></label>
        <button id="offline-check">Check ranges</button>
        <p id="offline-result" role="status"></p>
      </details>
    </div>
    <div class="row"><p role="status"></p><button id="stop" hidden>Cancel</button></div>
    <div class="empty">
      ${icon}
      <h2>Review a document</h2>
      <p>${pages.pdf.description}</p>
      <div class="row">
        <button class="primary" id="pick-pdf">Open PDF</button>
        <button id="pick-photos">Create PDF from photos</button>
      </div>
      <p>Choose one or more PDFs, or drop photos in order. Files stay in this tab.</p>
    </div>
    <input type="file" multiple id="pdf-file" hidden accept="application/pdf,.pdf">
    <input type="file" multiple id="photo-files" hidden accept="${imageAccept}">
    <div class="loaded" hidden>
      <div class="row spread"><strong id="document-name"></strong><button id="close">Clear</button></div>
      <p id="unsigned-notice" data-kind="warning" hidden>Unsigned copy · The original file is unchanged. Review the pages before saving. Any visible signature marks do not sign this copy.</p>
      <div class="preview" id="page-view"></div>
      <fieldset>
        <legend id="page-count"></legend>
        <div class="row">
          <button id="prev">Previous</button><button id="next">Next</button>
          <button id="issue">Next issue</button>
        </div>
        <p id="page-state"></p>
        <div id="problem" hidden>
          <p data-kind="warning"></p>
          <div class="row"><button id="compare">Compare</button><button id="keep">Keep as is</button></div>
          <div id="pair" hidden></div>
        </div>
        <div class="row">
          <button id="turn-left" aria-label="Rotate left 90 degrees">↶ 90°</button>
          <button id="turn" aria-label="Rotate right 90 degrees">↷ 90°</button>
          <button id="page-perspective">Perspective correction</button>
          <button id="split">Split before page</button>
          <button id="exclude">Exclude</button>
          <button id="undo">Undo</button>
          <button id="earlier">Move earlier</button><button id="later">Move later</button>
        </div>
      </fieldset>
      <p id="group" aria-live="polite"></p>
      <details id="pages-pane"><summary>Pages</summary>
        <div id="thumbnails"></div>
        <p id="analysis-progress"></p>
      </details>
      <details><summary>Groups</summary>
        <ol></ol>
        <label>Page ranges, including exclusions<input id="ranges" placeholder="1-3, 4-6" autocomplete="off"></label>
        <button id="apply-ranges">Apply ranges</button>
      </details>
      <details><summary>Export page as image</summary>
      <label>Maximum long edge (px)<input type="number" id="page-edge" min="1" max="4096" value="4096"></label>
        <button id="save-page">Download PNG</button>
      </details>
      <button id="send">Edit page in Image</button>
      <label id="order-label" class="check"><input id="order" type="checkbox">I confirm the photo order and white background</label>
      <div id="documents"></div>
      <div class="row"><button id="replace-pdf">Replace PDF</button><button id="replace-photos">Replace with photos</button></div>
    </div>
    <details><summary>Check file size</summary>
      <p>Measure a file saved from the print dialog. This checks size only.</p>
      <input type="file" id="size-file" aria-label="Check saved file size"><p id="measured" aria-live="polite"></p>
    </details>
    <a href="${pages.image.path}">Edit an image</a>`
  const $=selector=>root.querySelector(selector)
  const status=$('[role=status]')
  const alert=$('[role=alert]')
  let state,index=0,task,review,closePerspective,revision=0
  let fallback,pendingSigned
  function dismissSigned() {
    if(!pendingSigned) return
    pendingSigned=null
    $('#signed-choice').hidden=true
    alert.hidden=true
  }
  $('#cancel-unsigned').onclick=dismissSigned
  $('#open-unsigned').onclick=()=>{
    if(pendingSigned) load(pendingSigned,false,[],true)
  }
  $('#open-original').hidden=!navigator.pdfViewerEnabled
  $('#open-original').onclick=()=>{
    if (!fallback) return
    const url=URL.createObjectURL(fallback.slice(0,fallback.size,'application/pdf'))
    window.open(url,'_blank','noopener')
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  $('#offline-check').onclick=()=>{
    const count=$('#offline-count').valueAsNumber
    const result=$('#offline-result')
    try {
      if (!Number.isSafeInteger(count) || count<=0) throw new Error('Enter the number of pages.')
      const starts=ranges($('#offline-ranges').value,count)
      message(result,(starts.size+1)+' groups cover '+count+' pages. Planning only. Export requires the PDF reader.')
    } catch (e) { message(result,e.message,'error') }
  }
  const history=[]
  const analysis=new Map()
  const thumbs=new Map()
  const outputs=outputPanel($('#documents'),()=>({
    ...state,map:groupPages(state.pages),analysis,ready
  }))
  const current=()=>state.pages[index]
  const source=p=>state.sources.get(p.source)
  const missing=()=>state.pages.findIndex(p=>!p.excluded && !analysis.has(p.id))
  function warning(item) {
    const data=analysis.get(item.id)
    if (!data || item.excluded) return ''
    if (data.error) return data.error
    if (item.reviewed) return ''
    return [data.blank?'Possible blank. Very little ink was detected.':'',
      data.match?'Possible duplicate of page '+data.match+'. Compare before excluding.':'',
      data.boundary && !item.split ? data.boundary : ''].filter(Boolean).join(' ')
  }
  function ready() {
    const {pages,ids}=state
    if (pages.length!==ids.size || pages.some(p=>!ids.has(p.id)) || !groupPages(pages).valid) {
      fail('Check the page groups. Every source page must be accounted for.')
      return false
    }
    if (missing()>=0) {
      fail('Still checking page '+(missing()+1)+'. Wait for the page checks to finish.')
      return false
    }
    const issue=pages.findIndex(warning)
    if (issue>=0) {
      go(issue)
      message($('#advice'),'Review page '+(issue+1)+' before continuing.','warning')
      return false
    }
    if (state.photos && !$('#order').checked) {
      fail('Confirm the photo order and white background before continuing.')
      return false
    }
    return true
  }
  function fail(reason) {
    message(status,'')
    message(alert,reason,'error')
    alert.hidden=false
    alert.focus({preventScroll:true})
    alert.scrollIntoView({block:'nearest'})
  }
  function busy(value) {
    $('fieldset').disabled=value
    $('#documents').inert=value
    $('#order').disabled=value
    $('#stop').hidden=!value
    $('#send').disabled=$('#save-page').disabled=value
  }
  function stop() {
    dismissSigned()
    task?.abort()
    task=null
    busy(false)
  }
  async function job(text,action,failure='Could not complete this action.') {
    stop()
    const controller=task=new AbortController()
    const {signal}=controller
    alert.hidden=true
    busy(true)
    message(status,text)
    const timer=setTimeout(()=>{
      if (!signal.aborted) {
        stop()
        fail('The PDF reader took too long. Retry or choose a smaller file.')
      }
    },60000)
    try {
      const result=await action(signal)
      if (!signal.aborted) message(status,result || '')
    } catch(e) {
      if (!signal.aborted) {
        if(pendingSigned) fail(e.message)
        else fail(failure+' '+(e?.message || 'Try another document.')+
          (state?' Your previous page is still available.':''))
      }
    } finally {
      clearTimeout(timer)
      if (task===controller) {task=null;busy(false)}
    }
  }

  function describe() {
    const item=current()
    const data=analysis.get(item.id)
    const name=state.sources.size>1 ? source(item).file.name+' · ' : ''
    const rotation=data?.rotation || 0
    $('#page-state').textContent=name+(state.photos ? 'Photo '+item.original : 'Source page '+item.local)+
      ' · '+(item.correction?'Perspective corrected · image only':data?.label || 'Checking…')+
      ' · '+rotation+'° → '+(rotation+item.turns*90)%360+'°'
    const reason=warning(item)
    $('#problem').hidden=!reason
    $('#problem p').textContent=reason
    $('#compare').hidden=!data?.match
    $('#keep').hidden=!!data?.error
    $('#issue').disabled=!state.pages.some(warning)
    $('#analysis-progress').textContent='Checked '+analysis.size+' of '+state.pages.length+' pages.'
  }

  async function thumbnails() {
    const token=++revision
    state?.observer?.disconnect()
    if (!state || !$('#pages-pane').open) return
    const panel=$('#thumbnails')
    panel.replaceChildren()
    const {signal}=review
    const observer=new IntersectionObserver(entries=>{
      for (const entry of entries) {
        const button=entry.target
        if (!entry.isIntersecting) {
          button.querySelector('canvas')?.remove()
          continue
        }
        const page=state?.pages[+button.dataset.index]
        if (!page || token!==revision) continue
        const cached=thumbs.get(page.id)
        if (cached) {
          cached.style.transform='rotate('+page.turns*90+'deg)'
          button.prepend(cached)
        } else {
          bitmap(source(page),{...page,turns:0},signal,128).then(canvas=>{
            if (token!==revision || signal.aborted || !button.isConnected) return
            cache(page.id,canvas)
            canvas.style.transform='rotate('+page.turns*90+'deg)'
            button.prepend(canvas)
          }).catch(()=>{})
        }
      }
    },{root:panel})
    state.observer=observer
    for (const [i,item] of state.pages.entries()) {
      const button=document.createElement('button')
      button.textContent=(item.excluded?'Excluded ':'')+(i+1)+(warning(item)?' !':'')
      button.dataset.index=i
      button.setAttribute('aria-pressed',i===index)
      button.onclick=()=>go(i)
      panel.append(button)
      observer.observe(button)
    }
    const selected=panel.children[index]
    panel.scrollLeft=selected.offsetLeft - panel.offsetLeft
  }
  function cache(id,canvas) {
    if (thumbs.size>=24) thumbs.delete(thumbs.keys().next().value)
    thumbs.set(id,canvas)
  }

  function refresh(changed=true) {
    const item=current()
    const {pages,photos}=state
    $('#page-count').textContent='Page '+(index+1)+' of '+pages.length+(item.excluded?' · Excluded':'')
    $('#prev').disabled=$('#earlier').disabled=index===0
    $('#next').disabled=$('#later').disabled=index===pages.length-1
    $('#earlier').hidden=$('#later').hidden=!photos
    $('#split').disabled=index===0
    $('#split').textContent=item.split?'Merge with previous':'Split before page'
    $('#exclude').textContent=item.excluded?'Restore':'Exclude'
    $('#undo').disabled=!history.length
    $('#pair').hidden=true
    $('#pair').replaceChildren()
    const {groups,excluded,valid}=groupPages(pages)
    const selected=groups.findIndex(g=>g.includes(item))
    message($('#group'),(selected<0?'Excluded':'Group '+(selected+1)+' of '+groups.length)+
      ' · '+(pages.length-excluded.length)+' included · '+excluded.length+' excluded'+
      (valid?'':' · Empty group. Restore a page or merge groups.'),valid?'':'warning')
    $('ol').replaceChildren(...groups.map(group=>{
      const li=document.createElement('li')
      li.textContent=group.length?'Pages '+group.map(p=>p.number).join(', '):'Empty group'
      return li
    }))
    const starts=[1,...pages.filter(p=>p.split).map(p=>p.number)]
    $('#ranges').value=starts.map((n,i)=>{
      const end=(starts[i+1] || pages.length+1)-1
      return n===end ? n : n+'-'+end
    }).join(', ')
    if (changed) {
      $('#order').checked=false
      outputs.refresh()
    }
    $('#order-label').hidden=!photos
    describe()
    thumbnails()
  }

  async function inspect(session,signal) {
    let previous
    const ordered=session.pages.slice()
    for (const item of ordered) {
      if (signal.aborted) return
      if (analysis.has(item.id)) { previous=analysis.get(item.id);continue }
      try {
        const canvas=await bitmap(session.sources.get(item.source),{...item,turns:0},signal,160)
        const data=await analyze(session.sources.get(item.source),item,canvas,previous,signal)
        signal.throwIfAborted()
        if (!data.blank) {
          const match=ordered.findLast(p=>{
            const other=analysis.get(p.id)
            return other?.gray && !other.blank && similar(data.gray,other.gray)
          })
          data.match=match?.original
        }
        analysis.set(item.id,data)
        if(!session.pages.find(p=>p.id===item.id)?.correction) cache(item.id,canvas)
        if (data.heading || data.ref) previous=data
      } catch(e) {
        if (signal.aborted) return
        analysis.set(item.id,{error:'Page check failed. Retry opening the file or explicitly exclude this page.',label:'Check failed'})
      }
      describe()
      if (analysis.size===ordered.length) {
        outputs.names()
        thumbnails()
      }
    }
  }
  function disposeState() {
    review?.abort()
    revision++
    state?.observer?.disconnect()
    if (state) dispose(state.sources)
    state=null
    outputs.reset()
    history.length=0
    analysis.clear()
    thumbs.clear()
    for (const sel of ['#page-view','#thumbnails','#pair','ol']) $(sel).replaceChildren()
    for (const sel of ['#page-state','#document-name','#group']) $(sel).textContent=''
  }
  function show(canvas) {
    canvas.setAttribute('aria-label','Page '+(index+1))
    $('#page-view').replaceChildren(canvas)
    $('#page-view').scrollIntoView({block:'nearest'})
  }
  function load(files,photos=false,turns=[],makeUnsigned=false) {
    if (!files.length || (state && !makeUnsigned && !confirm('Replace this document and its review decisions?'))) return false
    fallback=null
    $('#reader-fallback').hidden=true
    $('#offline-result').textContent=$('#offline-count').value=$('#offline-ranges').value=''
    const total=files.reduce((n,f)=>n+f.size,0)
    job('Opening '+bytes(total)+'…',async signal=>{
      const progress=i=>message(status,(makeUnsigned?'Preparing unsigned copies · ':'Opening ')+(i+1)+' of '+files.length+' · '+bytes(total)+'…')
      const session=await intake(files,photos,signal,progress,makeUnsigned).catch(error=>{
        if(!signal.aborted && !makeUnsigned && error.code==='SIGNED_PDF') {
          pendingSigned=files
          $('#signed-choice').hidden=false
        }
        if (!signal.aborted && !photos && files.length===1 && /PDF\.js|worker/i.test(error.message)) {
          fallback=files[0]
          $('#offline-size').textContent='Selected PDF · '+bytes(total)+' · '+exactBytes(total)
          $('#reader-fallback').hidden=false
        }
        throw error
      })
      session.pages.forEach((p,i)=>{p.turns=turns[i] || 0})
      let first
      try {
        const item=session.pages[0]
        first=await bitmap(session.sources.get(item.source),item,signal)
        signal.throwIfAborted()
      } catch(e) {
        dispose(session.sources)
        throw e
      }
      disposeState()
      state=session
      state.ids=new Set(state.pages.map(p=>p.id))
      state.pages.forEach(p=>p.original=p.number)
      index=0
      review=new AbortController()
      const sources=[...session.sources.values()]
      const workingSize=sources.reduce((n,s)=>n+s.file.size,0)
      $('#document-name').textContent=(files.length===1?sources[0].file.name:files.length+(photos?' photos':' PDFs'))+' · '+bytes(workingSize)
      $('#document-name').title=exactBytes(workingSize)
      $('#unsigned-notice').hidden=!sources.some(s=>s.unsigned)
      $('.empty').hidden=true
      $('.loaded').hidden=false
      refresh()
      show(first)
      inspect(state,review.signal)
    },photos?'Could not open photos.':'Could not open PDF.')
    return true
  }

  function go(target,pages=state.pages,kind='') {
    const item=pages[target]
    if (!item) return
    job('Rendering page '+(target+1)+'…',async signal=>{
      const canvas=await bitmap(source(item),item,signal)
      signal.throwIfAborted()
      if (kind==='edit') {
        history.push({index,pages:state.pages})
        if (history.length>50) history.shift()
      } else if (kind==='undo') history.pop()
      if(kind) {
        const previous=new Map(state.pages.map(p=>[p.id,p.correction]))
        for(const p of pages) if(previous.get(p.id)!==p.correction) thumbs.delete(p.id)
      }
      state.pages=pages
      index=target
      refresh(!!kind)
      show(canvas)
    })
  }
  function edit(fields) {
    const next=state.pages.slice()
    next[index]={...current(),...fields}
    go(index,next,'edit')
  }
  function move(delta) {
    const next=state.pages.slice()
    const other=index+delta
    ;[next[index],next[other]]=[next[other],next[index]]
    go(other,next.map((p,i)=>({...p,number:i+1,split:state.pages[i].split})),'edit')
  }
  $('#earlier').onclick=()=>move(-1)
  $('#later').onclick=()=>move(1)
  $('#prev').onclick=()=>go(index-1)
  $('#next').onclick=()=>go(index+1)
  $('#turn').onclick=()=>edit({turns:(current().turns+1)%4})
  $('#turn-left').onclick=()=>edit({turns:(current().turns+3)%4})
  $('#page-perspective').onclick=()=>job('Opening original page…',async signal=>{
    const item=current()
    const canvas=await bitmap(source(item),{...item,correction:null},signal,1400)
    signal.throwIfAborted()
    closePerspective=perspectiveDialog({
      canvas,turns:item.turns,correction:item.correction,
      note:state.photos?'Only this photo will change. Use Undo to restore the previous view.':
        'Only this page becomes an image in the exported PDF. It will lose selectable text and clickable links. Your original file stays unchanged.',
      apply:correction=>edit({correction})
    })
  })
  $('#split').onclick=()=>edit({split:!current().split})
  $('#exclude').onclick=()=>{
    if (current().excluded || confirm('Exclude page '+(index+1)+' from the plan?')) edit({excluded:!current().excluded})
  }
  $('#undo').onclick=()=>{
    const last=history.at(-1)
    if (last) go(last.index,last.pages,'undo')
  }
  $('#apply-ranges').onclick=()=>{
    try {
      const splits=ranges($('#ranges').value,state.pages.length)
      go(index,state.pages.map(p=>({...p,split:splits.has(p.number)})),'edit')
    } catch(e) {fail(e.message)}
  }
  $('#pages-pane').ontoggle=thumbnails
  $('#keep').onclick=()=>edit({reviewed:true})
  $('#issue').onclick=()=>{
    const n=state.pages.length
    for (let offset=1;offset<=n;offset++) {
      const target=(index+offset)%n
      if (warning(state.pages[target])) return go(target)
    }
  }
  $('#compare').onclick=()=>job('Comparing pages…',async signal=>{
    const data=analysis.get(current().id)
    const pages=[state.pages.find(p=>p.original===data.match),current()]
    const figures=[]
    for (const p of pages) {
      const fig=document.createElement('figure')
      fig.textContent='Page '+p.number
      const canvas=await bitmap(source(p),p,signal,800)
      fig.prepend(canvas)
      figures.push(fig)
    }
    signal.throwIfAborted()
    $('#pair').replaceChildren(...figures)
    $('#pair').hidden=false
  })
  function exportPage(toImage) {
    job('Rendering page copy…',async signal=>{
      const edge=$('#page-edge').valueAsNumber
      if (!Number.isInteger(edge) || edge<1 || edge>4096) throw new Error('Choose a long edge from 1 to 4096 px.')
      const canvas=await bitmap(source(current()),current(),signal,edge,true)
      signal.throwIfAborted()
      message(status,'Encoding '+canvas.width+' × '+canvas.height+' PNG…')
      const blob=await encode(canvas,'image/png')
      canvas.width=0
      signal.throwIfAborted()
      const name='page-'+(index+1)+'.png'
      if (toImage) {
        message(status,'Opening the page in Image…')
        await send(new File([blob],name,{type:blob.type}),signal)
        message(status,'')
      }
      else {
        download({revision:0,result:{blob,name,revision:0}},status)
        return status.textContent
      }
    })
  }
  $('#send').onclick=()=>exportPage(true)
  $('#save-page').onclick=()=>exportPage(false)
  function cancel() {
    dismissSigned()
    closePerspective?.()
    if (task) {
      stop()
      message(status,'Canceled. You can retry.')
    }
  }
  $('#stop').onclick=cancel
  $('#order').onchange=()=>{if (!$('#order').checked) outputs.cancel()}
  $('#close').onclick=()=>{
    if (!confirm('Discard this document and its review decisions?')) return
    cancel()
    disposeState()
    fallback=null
    $('#reader-fallback').hidden=true
    $('.loaded').hidden=true
    $('.empty').hidden=false
    alert.hidden=true
    message(status,'')
    $('#pick-pdf').focus()
  }
  $('#pick-pdf').onclick=$('#replace-pdf').onclick=()=>$('#pdf-file').click()
  $('#pick-photos').onclick=$('#replace-photos').onclick=()=>$('#photo-files').click()
  for (const id of ['#pdf-file','#photo-files']) $(id).onchange=e=>{
    load([...e.target.files],id==='#photo-files')
    e.target.value=''
  }
  $('#size-file').onchange=e=>{
    const file=e.target.files[0]
    if (file) $('#measured').textContent=bytes(file.size)+' · '+exactBytes(file.size)+' · Size check only'
    e.target.value=''
  }
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{
    e.preventDefault()
    const files=[...e.dataTransfer.files]
    load(files,!files.some(f=>/\.pdf$/i.test(f.name) || f.type==='application/pdf'))
  }
  return {cancel,load}
}
