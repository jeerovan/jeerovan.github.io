import {Draft,byteLimit} from '../shared/rules.js'
import {download,bytes,message} from '../shared/controls.js'
import {decode,detect,draw,fitImage,geometry,initialSize,verifyImage,hasAlpha,imageAccept} from './codec.js'
import {signature,similar,uniqueName} from '../pdf/media.js'

const formats='<option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option>'
const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}

export function batchEditor(root,sendPhotos) {
  root.innerHTML=`
    <summary>Process several images</summary>
    <p>Review scans, remove backgrounds or apply shared settings. Download each result separately.</p>
    <input id="batch-picker" type="file" multiple accept="${imageAccept}" hidden>
    <div class="row">
      <button id="batch-add">Add images</button><button id="batch-undo">Undo</button><button id="batch-clear">Clear batch</button>
    </div>
    <p id="batch-count"></p>
    <div id="batch-loaded" hidden>
      <div class="fields">
        <label>Format<select id="batch-type">${formats}</select></label>
        <label>Long edge (px)<input type="number" id="batch-edge" min="1" placeholder="Original"></label>
        <label>Sequence prefix<input id="batch-prefix" placeholder="Original names" autocomplete="off"></label>
      </div>
      <div class="fields">
        <label>Rule<select id="batch-rule"><option value="under">Under</option><option value="atMost">At most</option></select></label>
        <label>Limit per photo<input id="batch-limit" inputmode="decimal" placeholder="No limit"></label>
        <label>Unit<select id="batch-unit"><option>KB</option><option>MB</option><option>B</option></select></label>
      </div>
      <label>Remove backgrounds
        <select id="batch-background">
          <option value="">Off</option>
          <option value="objects">Products, pets and objects</option>
          <option value="people">People and portraits</option>
        </select>
      </label>
      <p id="batch-bg-note" hidden>Each photo is processed locally. Use PNG to keep transparency. Fit all included files before sending the results to PDF.</p>
      <label class="check"><input id="batch-fill" type="checkbox">Allow white backgrounds for transparent JPEG conversions</label>
      <label class="check"><input id="batch-reduce" type="checkbox">Allow up to 50% smaller dimensions to meet limits</label>
      <div class="row">
        <button class="primary" id="batch-fit">Fit included files</button>
        <button id="batch-pdf">Use included photos in PDF</button>
      </div>
    </div>
    <button id="batch-stop" hidden>Cancel</button>
    <p role="status"></p>
    <div id="batch-list"></div>`
  const $=s=>root.querySelector(s)
  const status=$('[role=status]')
  const history=[]
  let items=[],controller
  const record=new Map()
  function cancel() {
    if (!controller) return
    controller.abort()
    controller=null
    $('#batch-stop').hidden=true
    message(status,'Canceled. You can retry.')
  }
  function start() {
    cancel()
    controller=new AbortController()
    $('#batch-stop').hidden=false
    return controller.signal
  }
  function finish(signal) {
    if (signal.aborted) return
    controller=null
    $('#batch-stop').hidden=true
    message(status,'')
  }
  function invalidate() {
    cancel()
    for (const draft of record.values()) draft.invalidate()
    record.clear()
    for (const result of root.querySelectorAll('.batch-result')) result.replaceChildren()
    message(status,'')
  }
  function change(edit) {
    invalidate()
    history.push(items.map(i=>({...i})))
    if (history.length>30) history.shift()
    edit()
    sync()
  }
  function sync() {
    const included=items.filter(i=>!i.excluded)
    $('#batch-loaded').hidden=!items.length
    $('#batch-undo').disabled=!history.length
    $('#batch-count').textContent=items.length ? items.length+' imported · '+included.length+' included · '+(items.length-included.length)+' excluded':''
    $('#batch-fit').disabled=$('#batch-pdf').disabled=!included.length
    $('#batch-list').replaceChildren()
    for (const [index,item] of items.entries()) {
      const section=document.createElement('section')
      section.innerHTML=`
        <strong></strong>
        <div class="comparison"></div>
        <p data-kind="warning"></p>
        <div class="row">
          <button data-action="before">Earlier</button><button data-action="after">Later</button>
          <button data-action="rotate">Rotate 90°</button><button data-action="exclude"></button>
        </div>
        <details><summary>File settings</summary>
          <div class="fields">
            <label>Name<input data-key="name" autocomplete="off"></label>
            <label>Format<select data-key="type"><option value="">Shared</option>${formats}</select></label>
            <label>Long edge (px)<input type="number" data-key="edge" min="1" placeholder="Shared"></label>
            <label>Limit (shared unit)<input data-key="limit" inputmode="decimal" placeholder="Shared"></label>
          </div>
        </details>
        <div class="batch-result"></div>`
      const find=s=>section.querySelector(s)
      find('strong').textContent=(index+1)+'. '+item.file.name
      const compare=find('.comparison')
      const match=items.find(i=>i.id===item.match)
      if (item.thumb) {
        item.thumb.style.transform='rotate('+item.turns*90+'deg)'
        compare.append(item.thumb)
      }
      if (match?.thumb) {
        const other=match.thumb.cloneNode()
        other.getContext('2d').drawImage(match.thumb,0,0)
        compare.append(other)
      }
      find('p').textContent=item.error || (item.blank?'Possible blank. Very little ink. ':'')+
        (match?(item.exact?'Identical bytes':'Similar appearance')+' to item '+(items.indexOf(match)+1)+'.':'')
      const earlier=find('[data-action=before]'),later=find('[data-action=after]')
      earlier.disabled=index===0
      later.disabled=index===items.length-1
      function move(delta) {
        change(()=>{items.splice(index,1);items.splice(index+delta,0,item)})
      }
      earlier.onclick=()=>move(-1)
      later.onclick=()=>move(1)
      find('[data-action=rotate]').onclick=()=>change(()=>{item.turns=(item.turns+1)%4})
      const exclude=find('[data-action=exclude]')
      exclude.textContent=item.excluded?'Restore':'Exclude'
      exclude.onclick=()=>{
        if (item.excluded || confirm('Exclude this image from the batch?')) change(()=>{item.excluded=!item.excluded})
      }
      for (const input of section.querySelectorAll('[data-key]')) {
        const k=input.dataset.key
        input.value=item[k] || ''
        input.oninput=()=>{item[k]=input.value}
      }
      item.output=find('.batch-result')
      $('#batch-list').append(section)
    }
  }
  async function add(files) {
    if (!files.length) return
    invalidate()
    const signal=start()
    const added=[]
    for (const file of files) {
      const item={id:crypto.randomUUID(),file,turns:0}
      let image
      try {
        message(status,'Reviewing '+(added.length+1)+' of '+files.length+'…')
        await detect(file)
        signal.throwIfAborted()
        const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
        item.hash=new Uint8Array(hash).join(',')
        image=await decode(file,signal)
        signal.throwIfAborted()
        item.thumb=document.createElement('canvas')
        draw(item.thumb,image,geometry(image,{edge:160,turns:0}),'#ffffff')
        Object.assign(item,signature(item.thumb))
        const earlier=items.concat(added)
        const exact=earlier.find(i=>i.hash===item.hash)
        const match=exact || earlier.find(i=>i.gray && similar(i.gray,item.gray))
        item.match=match?.id
        item.exact=!!exact
      } catch(e) {item.error=e.message}
      finally {image?.close?.()}
      if (signal.aborted) return
      added.push(item)
    }
    finish(signal)
    change(()=>items.push(...added))
  }
  function jobs() {
    const prefix=$('#batch-prefix').value.trim()
    const used=new Set()
    return items.filter(i=>!i.excluded).map((item,i)=>{
      const type=item.type || $('#batch-type').value
      const suggested=prefix?prefix+'-'+String(i+1).padStart(2,'0'):item.file.name
      return {item,type,name:uniqueName(item.name || suggested,'Image '+(i+1),used,extensions[type])}
    })
  }
  async function process(only) {
    if (!only) invalidate()
    const signal=start()
    const kind=$('#batch-background').value
    let background
    try {
      if(kind) {
        message(status,'Checking background model…')
        const {batchBackground}=await import('./background-batch.js')
        signal.throwIfAborted()
        background=await batchBackground(kind,signal,text=>message(status,text))
      }
      await fitJobs(only,signal,background)
      finish(signal)
    } catch(e) {
      if(signal.aborted) return
      finish(signal)
      message(status,e.name==='AbortError'?'Canceled. You can retry.':e.message,e.name==='AbortError'?'':'error')
    } finally {background?.close()}
  }
  async function fitJobs(only,signal,background) {
    for (const job of jobs()) {
      const {item,type,name}=job
      if (only && item!==only) continue
      const draft=new Draft()
      const token=draft.start()
      record.set(item.id,draft)
      const result=item.output
      let image,cutout
      try {
        message(status,'Fitting '+name+'…')
        result.replaceChildren()
        const value=item.limit || $('#batch-limit').value
        const limit=value ? byteLimit(value,$('#batch-unit').value,$('#batch-rule').value) : Infinity
        const edge=Number(item.edge || $('#batch-edge').value || 0)
        if (!Number.isInteger(edge) || edge<0) throw new Error('Use a positive long edge.')
        await detect(item.file)
        image=await decode(item.file,signal)
        signal.throwIfAborted()
        if (type==='image/jpeg' && !$('#batch-fill').checked && (background || hasAlpha(image)))
          throw new Error('Approve the white background or select PNG.')
        if(background) {
          message(status,'Removing background from '+name+'…')
          cutout=await background.remove(image,item.turns)
          image.close?.()
          image=null
        }
        const source=cutout || image
        const safe=initialSize(source)
        const maximum=Math.max(safe.width,safe.height)
        const frame=geometry(source,{edge:Math.min(edge || maximum,maximum),turns:item.turns})
        const candidate=await fitImage(source,{frame,limit,type,fill:type==='image/jpeg'?'#ffffff':null},65,$('#batch-reduce').checked,signal,()=>{})
        const verified=await verifyImage(draft,token,item.file,candidate,type,candidate.frame,limit)
        verified.close?.()
        signal.throwIfAborted()
        draft.result.name=name
        const button=document.createElement('button')
        button.textContent='Download '+name
        button.onclick=()=>download(draft,status)
        result.append('✓ '+bytes(draft.result.bytes)+' · ',button)
      } catch(e) {
        if (signal.aborted) return
        // A timed-out prediction can still reply. Close this worker before another photo runs.
        if (background && e.name==='TimeoutError') throw e
        const retry=document.createElement('button')
        retry.textContent='Retry'
        retry.onclick=()=>process(item)
        result.append('Failed. '+e.message+' ',retry)
      } finally {
        image?.close?.()
        if(cutout) cutout.width=0
      }
    }
  }
  root.oninput=e=>{if (e.target.type!=='file') invalidate()}
  $('#batch-background').oninput=e=>{
    const enabled=!!e.target.value
    $('#batch-bg-note').hidden=!enabled
    if(enabled) $('#batch-type').value='image/png'
  }
  $('#batch-fit').onclick=()=>process()
  $('#batch-stop').onclick=cancel
  $('#batch-pdf').onclick=()=>{
    const files=items.filter(i=>!i.excluded)
    if($('#batch-background').value) {
      const results=files.map(item=>record.get(item.id)?.result)
      if(results.some(result=>!result)) return message(status,'Fit all included images before opening PDF.','warning')
      sendPhotos(results.map(({blob,name})=>new File([blob],name,{type:blob.type})),results.map(()=>0))
      return
    }
    sendPhotos(files.map(i=>i.file),files.map(i=>i.turns))
  }
  $('#batch-clear').onclick=()=>{
    if (!confirm('Clear all batch images and history?')) return
    invalidate()
    items=[]
    history.length=0
    sync()
  }
  $('#batch-undo').onclick=()=>{invalidate();items=history.pop();sync()}
  $('#batch-add').onclick=()=>$('#batch-picker').click()
  $('#batch-picker').onchange=e=>{add([...e.target.files]);e.target.value=''}
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{e.preventDefault();add([...e.dataTransfer.files])}
  sync()
  return {cancel}
}
