import {message,bytes} from '../shared/controls.js'
import {pages,site} from '../shared/pages.mjs'
import {generate,isPayment} from './art.js'
import {design} from './design.js'
import {content} from './content.js'
import {exportsPanel} from './batch.js'
import {scan} from './reader.js'
import {decodeArtwork,artworkAccept} from '../image/codec.js'

export function qrGenerator(root) {
  root.className = 'generator'
  root.innerHTML = `
    <h1>${pages.generator.heading}</h1>
    <p>${pages.generator.description}</p>
    <div class="design">
      <div class="settings">
        <div id="qr-content"></div>
        <div class="row" id="qr-import-actions"><button id="qr-import">Restyle an existing QR</button>
          <button id="qr-jump">Preview ↓</button></div>
        <input id="qr-scan-file" type="file" hidden>
        <div id="qr-style"></div>
        <p id="qr-payment" hidden>Payment codes use plain black squares. Only the encoded text is checked. The recipient is unverified.</p>
      </div>
      <div class="proof" tabindex="-1">
        <div id="qr-art"></div>
        <p role="status" aria-live="polite"></p>
        <div class="row" id="qr-files" hidden></div>
        <div id="qr-exports" hidden></div>
        <details id="qr-data" hidden><summary>Inspect encoded text</summary><pre dir="auto"></pre></details>
      </div>
    </div>
    <div class="row actions"><button id="qr-reset">Reset</button><a href="/qr-scanner/">Open QR Scanner</a></div>`
  const $ = selector => root.querySelector(selector)
  const status = $('[role=status]'), preview = $('#qr-art')
  const files = $('#qr-files')
  function offer(blob,name,label) {
    const link = document.createElement('a')
    link.className = files.childElementCount ? 'button' : 'button primary'
    link.download = name
    link.textContent = label
    link.href = URL.createObjectURL(blob)
    files.append(link)
  }
  let job, timer, reading
  const style = design($('#qr-style'),update,load)
  const source = content($('#qr-content'),update,load)
  const panel = exportsPanel($('#qr-exports'))
  $('#qr-jump').onclick = ()=>{
    $('.proof').focus({preventScroll:true})
    $('.proof').scrollIntoView({block:'start'})
  }

  function invalidate() {
    clearTimeout(timer)
    job?.abort()
    panel.clear()
    files.hidden = true
    $('#qr-data').hidden = true
    $('#qr-data').open = false
    $('#qr-data pre').textContent = ''
    preview.replaceChildren()
    for (const link of files.children) URL.revokeObjectURL(link.href)
    files.replaceChildren()
  }

  function update(delay=0) {
    invalidate()
    const type = $('#qr-type').value
    const payment = type==='upi' || (type==='text' && isPayment($('#qr-fields textarea').value))
    $('#qr-style').hidden = payment
    $('#qr-payment').hidden = !payment
    if (reading) return
    job = new AbortController()
    const {signal} = job

    message(status,'Checking design…')
    timer = setTimeout(async ()=>{
      try {
        const {items,type,business} = source.read()
        const batch = type==='batch'
        const item = batch ? items.find(i=>i.text.trim() && new TextEncoder().encode(i.text).length<=1273) : items[0]
        if (!item) throw new Error('Include at least one non-empty record of up to 1,273 bytes.')
        const {text} = item
        const options = payment ? {} : style.options()
        if (type==='review' && !options.caption) options.caption = business ? business+' · Review us' : 'Review us on Google'
        const data = {items,options,batch}
        if (batch) panel.display(data)
        const result = await generate(text.trim() ? text : site,options,signal)
        signal.throwIfAborted()
        const {canvas,png,svg} = result
        canvas.setAttribute('aria-label',text.trim() ? 'Generated QR code' : 'Example QR code for Jeerovan')
        preview.replaceChildren(canvas)
        if (!text.trim()) {
          message(status,'Example only. Enter a link or text to download your code.')
          return
        }
        $('#qr-data pre').textContent = text
        $('#qr-data').hidden = false
        data.first = {item,result}
        if (batch) {
          message(status,'Preview of record '+(items.indexOf(item)+1)+' of '+items.length+'. All records are checked during export.','success')
          return
        }
        panel.display(data)
        offer(png,'qr-code.png','Download PNG')
        offer(svg,'qr-code.svg','Download SVG')
        if (type==='contact') offer(new Blob([text+'\r\n'],{type:'text/vcard'}),'contact.vcf','Save contact')
        files.hidden = false
        const adjusted = result.pass && (options.photo || options.logo) ? 'Adjusted for scanning. ' : ''
        const label = payment ? 'QR readable · Payee unverified' : 'Scan verified'
        message(status,adjusted+label+' · '+canvas.width+' × '+canvas.height+' PNG · '+bytes(png.size),payment?'warning':'success')
      } catch (error) {
        if (!signal.aborted) message(status,error.message,'error')
      }
    },delay)
  }
  async function load(label,prepare) {
    reading?.abort()
    reading = new AbortController()
    const {signal} = reading
    invalidate()
    $('.settings').inert = true
    message(status,label)
    try {
      await prepare(signal)
      signal.throwIfAborted()
      reading = null
      update()
    } catch (error) {
      if (signal.aborted) return
      reading = null
      message(status,error.message,'error')
    } finally {
      if (!reading) $('.settings').inert = false
    }
  }
  const upload = $('#qr-scan-file')
  upload.accept = artworkAccept
  $('#qr-import').onclick = ()=>upload.click()
  upload.onchange = ()=>{
    const file = upload.files[0]
    upload.value = ''
    if (!file) return
    load('Reading QR code…',async signal=>{
      const image = await decodeArtwork(file,signal)
      try {
        signal.throwIfAborted()
        const value = await scan(image,signal)
        signal.throwIfAborted()
        if (!value) throw new Error('No readable QR code found. Try another image.')
        source.show('text',value)
        $('#qr-fields textarea').focus()
      } finally { image.close?.() }
    })
  }
  function reset(text='') {
    reading?.abort()
    reading = null
    $('.settings').inert = false
    source.show('text',text)
    style.reset()
    $('#qr-fields textarea').focus()
    update()
  }
  $('#qr-reset').onclick = ()=>reset()
  update()
  return {restyle:reset,cancel() {
    reading?.abort()
    reading = null
    $('.settings').inert = false
    invalidate()
    message(status,'')
  },resume() {
    if (!preview.childElementCount) update()
  }}
}
