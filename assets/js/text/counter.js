import {pages} from '../shared/pages.mjs'
import {message,download} from '../shared/controls.js'
import {Draft} from '../shared/rules.js'
import {openPdf} from '../pdf/reader.js'

const fmt = n => n.toLocaleString('en-US')
function duration(words,rate) {
  const seconds = Math.ceil(60*words/rate)
  return seconds < 60 ? seconds+' sec' : Math.floor(seconds/60)+' min'+(seconds%60 ? ' '+seconds%60+' sec' : '')
}

const changes = {
  'Uppercase': text => text.toLocaleUpperCase(),
  'Lowercase': text => text.toLocaleLowerCase(),
  'Title case': text => text.toLocaleLowerCase().replace(/(^|[^\p{L}\p{M}’'])(\p{L})/gu,match=>match.toLocaleUpperCase()),
  'Sentence case': text => text.toLocaleLowerCase().replace(/(^|[.!?。！？\n])([^\p{L}\p{N}]*)(\p{L})/gu,match=>match.toLocaleUpperCase()),
  'Remove duplicate lines': text => [...new Set(text.split('\n'))].join('\n'),
  'Clean up spaces': text => text.split('\n').map(line=>line.trim().replace(/\s+/g,' ')).join('\n').trim()
}

async function pdfText(file,signal) {
  const doc = await openPdf(file,signal,{textOnly:true})
  const pages = []
  let blank = 0
  try {
    for (let i=1;i<=doc.numPages;i++) {
      signal.throwIfAborted()
      const page = await doc.getPage(i)
      const {items} = await page.getTextContent()
      const text = items.map(item=>item.str+(item.hasEOL ? '\n' : '')).join('').trim()
      page.cleanup()
      if (text) pages.push(text)
      else blank++
    }
  } finally { await doc.loadingTask.destroy() }
  if (!pages.length) throw new Error('No selectable text found. Scanned pages need text recognition first.')
  return {text:pages.join('\n\n'),blank}
}

export function wordCounter(root) {
  root.className = 'counter'
  const labels = {words:'Words',characters:'Characters',compact:'Without spaces',sentences:'Sentences',
    paragraphs:'Paragraphs',lines:'Lines',reading:'Reading time',speaking:'Speaking time'}
  root.innerHTML = `
    <h1>${pages.words.heading}</h1>
    <p>${pages.words.description}</p>
    <dl class="counts">${Object.entries(labels).map(([key,label])=>
      `<div><dt>${label}</dt><dd data-count="${key}">0</dd></div>`).join('')}</dl>
    <textarea aria-label="Text to count" rows="8" placeholder="Type or paste your text here…" spellcheck="false" autocomplete="off" dir="auto"></textarea>
    <div class="row count-limit">
      <label>Character limit <input type="number" min="1" step="1" placeholder="Optional"></label>
      <label class="check"><input type="checkbox">Exclude spaces</label>
      <output aria-live="polite"></output>
    </div>
    <div class="row actions">
      <input type="file" accept=".txt,text/plain,.pdf,application/pdf" hidden>
      <button id="text-import">Open TXT or PDF</button><button id="text-stop" hidden>Cancel</button>
      <button id="text-copy" class="primary">Copy text</button><button id="text-save">Save TXT</button>
      <button id="text-undo">Undo</button><button id="text-clear">Clear</button>
    </div>
    <p role="status"></p>
    <details open>
      <summary>Change case and clean up</summary>
      <div class="row">${Object.keys(changes).map(label=>`<button data-change>${label}</button>`).join('')}</div>
    </details>
    <details>
      <summary>How counts work</summary>
      <p>Characters include spaces and line breaks. Without spaces excludes all whitespace. Blank lines separate paragraphs. Reading time assumes 200 words per minute and speaking time assumes 130.</p>
      <p>Import UTF-8 text or a PDF with selectable text. Scanned images need text recognition first. Everything stays in this tab.</p>
    </details>`
  const $ = selector=>root.querySelector(selector)
  const field = $('textarea'), limit = $('[type=number]'), exclude = $('[type=checkbox]')
  const status = $('[role=status]'), output = $('output')
  const input = $('[type=file]')
  const draft = new Draft()
  const worker = new Worker(new URL('./counts.js',import.meta.url))
  let stats, previous, revision=0, timer, loading
  function showLimit() {
    if (!stats || !limit.value) { output.textContent = ''; return }
    const max = limit.valueAsNumber
    if (!Number.isSafeInteger(max) || max<1) return message(output,'Enter a positive whole number.','error')
    const left = max-(exclude.checked ? stats.compact : stats.characters)
    message(output,left<0 ? fmt(-left)+' over the limit' : fmt(left)+' remaining',left<0?'error':'success')
  }
  function render(counts) {
    stats = counts
    counts.reading = duration(counts.words,200)
    counts.speaking = duration(counts.words,130)
    for (const key in labels) $('[data-count='+key+']').textContent = fmt(counts[key])
    showLimit()
  }
  worker.onmessage = ({data})=>{ if (data.id===revision) render(data) }
  worker.onerror = ()=>message(status,'The counter could not start. Reload and try again.','error')
  function update() {
    clearTimeout(timer)
    revision++
    stats = null
    showLimit()
    message(status,'')
    $('#text-undo').disabled = previous===undefined
    for (const button of root.querySelectorAll('[data-change],#text-save,#text-copy,#text-clear')) button.disabled = !field.value
    if (!field.value) render({words:0,characters:0,compact:0,sentences:0,paragraphs:0,lines:0})
    else timer = setTimeout(()=>worker.postMessage({id:revision,text:field.value}),60)
  }
  function replace(text) {
    if (field.value===text) return
    previous = field.value
    field.value = text
    update()
  }
  function cancel() {
    loading?.abort()
    if (loading) message(status,'')
    loading = null
    $('#text-stop').hidden = true
    field.readOnly = false
  }
  field.oninput = ()=>{ previous=undefined; update() }
  limit.oninput = exclude.onchange = showLimit
  for (const button of root.querySelectorAll('[data-change]')) {
    button.onclick = ()=>{ cancel(); replace(changes[button.textContent](field.value)) }
  }
  $('#text-clear').onclick = ()=>{ cancel(); replace(''); field.focus() }
  $('#text-undo').onclick = ()=>{
    cancel()
    field.value = previous
    previous = undefined
    update()
  }
  $('#text-import').onclick = ()=>input.click()
  $('#text-stop').onclick = cancel
  input.onchange = async ()=>{
    const file = input.files[0]
    input.value = ''
    if (!file) return
    cancel()
    loading = new AbortController()
    const {signal} = loading
    $('#text-stop').hidden = false
    field.readOnly = true
    message(status,'Reading file…')
    try {
      let result
      if (/\.pdf$/i.test(file.name) || file.type==='application/pdf') result = await pdfText(file,signal)
      else {
        if (!/\.txt$/i.test(file.name) && file.type!=='text/plain') throw new Error('Choose a TXT or PDF file.')
        const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
        if (text.includes('\0')) throw new Error('Choose a UTF-8 text file.')
        result = {text}
      }
      signal.throwIfAborted()
      cancel()
      replace(result.text)
      if (result.blank) message(status,'Skipped pages without selectable text ('+result.blank+').','warning')
      else message(status,'Imported '+file.name+'.','success')
    } catch (error) {
      if (signal.aborted) return
      cancel()
      message(status,error.message,'error')
    }
  }
  $('#text-copy').onclick = async ()=>{
    try {
      await navigator.clipboard.writeText(field.value)
      message(status,'Copied.','success')
    } catch {
      field.focus()
      field.select()
      message(status,'Text selected. Use Copy on your device.')
    }
  }
  $('#text-save').onclick = ()=>{
    const signal = draft.start()
    const blob = new Blob([field.value],{type:'text/plain;charset=utf-8'})
    draft.verify(signal,blob,'text.txt',{text:!!field.value})
    download(draft,status)
    draft.invalidate()
  }
  update()
  return {cancel}
}
