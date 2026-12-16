import {Draft} from '../shared/rules.js'
import {picker, bytes, exactBytes, message} from '../shared/controls.js'
import {encode} from '../image/codec.js'
import {openPdf, renderPage} from './reader.js'
import {groupPages} from './groups.js'

export function pdfEditor(root, icon, send) {
  root.innerHTML = `
    <h1>PDF</h1>
    <p class="pdf-error" role="alert" tabindex="-1" hidden></p>
    <div class="row">
      <p role="status"></p>
      <button id="stop" hidden>Cancel</button>
    </div>
    <div class="empty">
      ${icon}
      <h2>Review a document</h2>
      <p>Plan page groups or edit a page as an image.</p>
      <button class="primary" data-pick>Open PDF</button>
      <p>Or drop a PDF here. Files stay in this tab.</p>
    </div>
    <input type="file" hidden>
    <div class="loaded" hidden>
      <div class="row spread"><strong id="document-name"></strong><button id="close">Clear</button></div>
      <div class="preview"></div>
      <fieldset class="row spread">
        <legend id="page-count"></legend>
        <button id="prev">Previous</button><button id="next">Next</button>
        <button id="turn">Rotate 90°</button>
        <button id="split">Split before page</button>
        <button id="exclude">Exclude</button>
        <button id="undo">Undo</button>
        <button id="send" class="primary">Edit page in Image</button>
      </fieldset>
      <p id="group" aria-live="polite"></p>
      <details><summary>Groups</summary><ol></ol></details>
      <p>This preview lets you plan groups. PDF export is still in testing.</p>
      <button id="replace-pdf">Replace PDF</button>
    </div>
    <a href="/image/">Edit an image</a>`
  const $ = selector => root.querySelector(selector)
  const status = $('[role=status]')
  const alert = $('[role=alert]')
  const draft = new Draft()
  const undo = []
  let source, pages, index = 0
  function busy(value) {
    $('fieldset').disabled = value
    $('#stop').hidden = !value
  }
  function refresh() {
    const item = pages[index]
    $('#page-count').textContent = 'Page ' + item.number + ' of ' + pages.length + (item.excluded ? ' · Excluded' : '')
    $('#prev').disabled = index === 0
    $('#next').disabled = index === pages.length - 1
    $('#split').disabled = index === 0
    $('#split').textContent = item.split ? 'Merge with previous' : 'Split before page'
    $('#exclude').textContent = item.excluded ? 'Restore' : 'Exclude'
    $('#undo').disabled = undo.length === 0
    const {groups, excluded, valid} = groupPages(pages)
    const current = groups.findIndex(group => group.includes(item))
    message($('#group'), (current < 0 ? 'Excluded' : 'Group ' + (current+1) + ' of ' + groups.length) +
      ' · ' + (pages.length - excluded.length) + ' included · ' + excluded.length + ' excluded' +
      (valid ? '' : ' · Empty group. Restore a page or merge groups.'),valid ? '' : 'warning')
    $('ol').replaceChildren(...groups.map(group => {
      const li = document.createElement('li')
      li.textContent = group.length ? 'Pages ' + group.map(p => p.number).join(', ') : 'Empty group'
      return li
    }))
  }

  async function job(text, action, failure = 'Could not complete this action.') {
    const signal = draft.start()
    alert.hidden = true
    busy(true)
    message(status,text)
    const timeout = setTimeout(() => {
      if (signal.aborted) return
      cancel()
      fail('The PDF reader took too long. Retry or choose a smaller file.')
    },60000)
    signal.addEventListener('abort', () => clearTimeout(timeout), {once:true})
    function fail(reason) {
      message(status,'')
      message(alert, failure + ' ' + reason + (source ? ' Your previous page is still available.' : ''), 'error')
      alert.hidden = false
      alert.focus({preventScroll:true})
      alert.scrollIntoView({block:'nearest'})
    }
    try {
      await action(signal)
      if (!signal.aborted) message(status,'')
    } catch (error) {
      if (!signal.aborted) fail(error?.message || 'Try another PDF.')
    } finally {
      clearTimeout(timeout)
      if (!signal.aborted) busy(false)
    }
  }

  function show(canvas) {
    $('.preview').replaceChildren(canvas)
    refresh()
    canvas.setAttribute('aria-label',$('#page-count').textContent)
  }

  function load(file) {
    if (source && !confirm('Replace this PDF and its review decisions?')) return
    job('Opening ' + bytes(file.size) + '…',async signal => {
      const doc = await openPdf(file,signal)
      try {
        const id = crypto.randomUUID()
        const next = Array.from({length:doc.numPages},(_,i) => ({
          id:id + '-' + i, number:i+1, split:false, excluded:false, turns:0
        }))
        const first = await renderPage(doc,next[0],signal)
        signal.throwIfAborted()
        source?.doc.loadingTask.destroy()
        source = {id,file,doc}
        index = 0
        pages = next
        undo.length = 0
        $('.empty').hidden = true
        $('.loaded').hidden = false
        $('#document-name').textContent = file.name + ' · ' + bytes(file.size)
        $('#document-name').title = exactBytes(file.size)
        show(first)
      } catch (error) {
        await doc.loadingTask.destroy()
        throw error
      }
    }, 'Could not open PDF.')
  }

  function go(target, next = pages[target], change = '') {
    job('Rendering page ' + next.number + '…', async signal => {
      const canvas = await renderPage(source.doc,next,signal)
      signal.throwIfAborted()
      if (change === 'edit') undo.push({index:target, page:pages[target]})
      if (change === 'undo') undo.pop()
      pages[target] = next
      index = target
      show(canvas)
    })
  }
  $('#prev').onclick = () => go(index-1)
  $('#next').onclick = () => go(index+1)
  $('#turn').onclick = () => go(index,{...pages[index],turns:(pages[index].turns+1)%4},'edit')
  $('#split').onclick = () => go(index,{...pages[index],split:!pages[index].split},'edit')
  $('#exclude').onclick = () => {
    if (pages[index].excluded || confirm('Exclude page ' + (index+1) + ' from the plan?')) {
      go(index,{...pages[index],excluded:!pages[index].excluded},'edit')
    }
  }
  $('#undo').onclick = () => {
    const last = undo.at(-1)
    go(last.index,last.page,'undo')
  }
  $('#send').onclick = () => job('Preparing a copy for Image…',async signal => {
    const blob = await encode($('canvas'),'image/png')
    signal.throwIfAborted()
    await send(new File([blob],'page-' + (index+1) + '.png',{type:blob.type}),signal)
  })
  function cancel() {
    if ($('#stop').hidden) return
    draft.invalidate()
    busy(false)
    message(status,'Canceled. You can retry.')
  }
  $('#close').onclick = () => {
    if (!confirm('Discard this document and its review decisions?')) return
    cancel()
    source.doc.loadingTask.destroy()
    source = pages = null
    undo.length = 0
    $('.preview').replaceChildren()
    $('#document-name').textContent = ''
    $('ol').replaceChildren()
    $('.loaded').hidden = true
    $('.empty').hidden = false
    alert.hidden = true
    message(status,'')
    $('[data-pick]').focus()
  }
  $('#stop').onclick = cancel
  $('#replace-pdf').onclick = () => $('[type=file]').click()
  picker(root,'application/pdf,.pdf',load)
  return {cancel}
}
