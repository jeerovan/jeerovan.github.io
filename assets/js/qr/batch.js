import {generate} from './art.js'
import {zip} from '../favicon/zip.js'
import {encode} from '../image/codec.js'
import {bytes,message} from '../shared/controls.js'

// Two columns, with quoted fields and escaped double quotes. Plain lists
// bypass CSV parsing entirely so commas in URLs and messages stay intact.
export function records(input) {
  const text = input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  if (text.length>512000) throw new Error('Choose a smaller list (up to 512 KB).')
  const rows = []
  const add = (name,value)=>{
    if (rows.length>=200) throw new Error('Split the list into batches of up to 200 codes.')
    rows.push({name:name.trim(),text:value})
  }
  if (!/^"?name"?,("?text"?|"?url"?)\s*(\n|$)/i.test(text)) {
    for (const line of text.split('\n')) if (line.trim()) add('',line)
  } else {
    let row = [], cell = '', quoted = false, closed = false
    for (let i=text.split('\n',1)[0].length+1;i<=text.length;i++) {
      const c = text[i] ?? '\n'
      if (quoted) {
        if (c!=='"') cell+=c
        else if (text[i+1]==='"') { cell+='"'; i++ }
        else { quoted = false; closed = true }
      } else if (c===',' || c==='\n') {
        row.push(cell)
        cell = ''
        closed = false
        if (c==='\n') {
          if (row.length===2) add(...row)
          else if (row.length!==1 || row[0].trim()) throw new Error('Expected name and text in CSV record '+(rows.length+1)+'.')
          row = []
        }
      } else if (!cell && !closed && c==='"') quoted = true
      else if (closed || c==='"') throw new Error('Check CSV quotes near record '+(rows.length+1)+'.')
      else cell+=c
    }
    if (quoted) throw new Error('Close the final quoted field in the CSV.')
  }
  if (!rows.length) throw new Error('Paste a list or choose a CSV file.')
  return rows
}

async function sheet(count) {
  const {PDFDocument} = await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  const doc = await PDFDocument.create()
  const [cols,rows] = count===1 ? [1,1] : count===6 ? [2,3] : [3,4]
  const w = (595.28-48)/cols, h = (841.89-48)/rows
  let page, previous, image
  return {
    async add(index,{png,canvas},name) {
      if (index%count===0) page = doc.addPage([595.28,841.89])
      const x = 24+index%cols*w, y = 24+(rows-1-Math.floor(index/cols)%rows)*h
      const width = Math.min(w-14,(h-(name?34:14))*canvas.width/canvas.height)
      const height = width*canvas.height/canvas.width
      if (previous!==png) image = await doc.embedPng(await png.arrayBuffer())
      previous = png
      page.drawImage(image,{x:x+(w-width)/2,y:y+(h-height)/2+(name?8:0),width,height})
      if (name) {
        const strip = document.createElement('canvas')
        strip.width = Math.ceil((w-12)*4)
        strip.height = 64
        const ctx = strip.getContext('2d')
        ctx.textAlign = 'center'
        ctx.font = '44px sans-serif'
        ctx.fillText(name,strip.width/2,47,strip.width)
        const label = await doc.embedPng(await (await encode(strip,'image/png')).arrayBuffer())
        page.drawImage(label,{x:x+6,y:y+(h-height)/2-10,width:w-12,height:16})
      }
      // Release decoded image data before preparing the next label.
      await doc.flush()
    },
    async save() { return new Blob([await doc.save()],{type:'application/pdf'}) }
  }
}

export function exportsPanel(root) {
  root.innerHTML = `
    <div class="row" id="qr-zip" hidden>
      <button data-format="png">ZIP of PNGs</button><button data-format="svg">ZIP of SVGs</button>
    </div>
    <div class="row">
      <label>A4 layout<select id="qr-layout"><option value="1">1 per page</option><option value="6">6 labels</option><option value="12">12 labels</option></select></label>
      <button data-format="pdf">Prepare PDF</button>
    </div>
    <button id="qr-cancel" hidden>Cancel export</button>
    <p aria-live="polite"></p>
    <details hidden><summary>Skipped records</summary><pre></pre></details>`
  const $ = s=>root.querySelector(s)
  const link = document.createElement('a'), log = $('p'), cancel = $('#qr-cancel'), layout = $('select')
  link.className = 'button primary'
  const buttons = [...root.querySelectorAll('button[data-format]')]
  let task, current
  function clear() {
    task?.abort()
    task = null
    if (link.href) URL.revokeObjectURL(link.href)
    link.removeAttribute('href')
    link.remove()
    cancel.hidden = $('details').hidden = true
    $('pre').textContent = ''
    message(log,'')
    for (const b of buttons) b.disabled = false
    layout.disabled = false
  }
  async function build(format) {
    clear()
    task = new AbortController()
    const {signal} = task
    const {items,options,batch,first} = current
    for (const b of buttons) b.disabled = true
    layout.disabled = true
    cancel.hidden = false
    const errors = [], files = {}
    let done = 0, size = 0
    try {
      message(log,'Preparing export…')
      const pdf = format==='pdf' && await sheet(Number(layout.value))
      for (const [i,item] of items.entries()) {
        signal.throwIfAborted()
        message(log,'Checking '+(i+1)+' of '+items.length+'…')
        let result
        try {
          if (!item.text.trim()) throw new Error('Missing text.')
          result = item===first?.item ? first.result : await generate(item.text,options,signal)
        } catch (error) {
          signal.throwIfAborted()
          if (!batch) throw error
          errors.push((i+1)+' · '+error.message)
          continue
        }
        size += (pdf ? result.png : result[format]).size
        if (size>48*1024*1024) throw new Error('Export exceeds 48 MB. Reduce the width or split the list.')
        if (pdf) {
          if (batch) await pdf.add(done,result,item.name)
          else for (let i=0;i<Number(layout.value);i++) {
            signal.throwIfAborted()
            await pdf.add(i,result,'')
          }
        } else {
          const stem = item.name.replace(/[^\p{L}\p{N}_ -]/gu,'_').slice(0,64).trim() || 'qr'
          files[String(i+1).padStart(3,'0')+'-'+stem+'.'+format] = new Uint8Array(await result[format].arrayBuffer())
        }
        done++
      }
      signal.throwIfAborted()
      $('details').hidden = !errors.length
      $('pre').textContent = errors.join('\n')
      if (!done) throw new Error('No codes passed verification. Check skipped records.')
      const file = pdf ? await pdf.save() : zip(files)
      signal.throwIfAborted()
      link.href = URL.createObjectURL(file)
      link.download = pdf ? 'qr-print.pdf' : 'qr-'+format+'.zip'
      link.textContent = 'Download '+(pdf?'PDF':'ZIP')+' · '+bytes(file.size)
      log.after(link)
      message(log,done+' readable'+(errors.length?', '+errors.length+' skipped.':'.'),errors.length?'warning':'success')
    } catch (error) {
      if (!signal.aborted) message(log,error.message,'error')
    } finally {
      if (!signal.aborted) {
        for (const b of buttons) b.disabled = false
        cancel.hidden = true
        layout.disabled = false
        task = null
      }
    }
  }
  for (const b of buttons) b.onclick = ()=>build(b.dataset.format)
  layout.onchange = cancel.onclick = clear
  return {
    clear() { clear(); current = null; root.hidden = true },
    display(data) {
      if (current?.batch!==data.batch) layout.value = data.batch ? '12' : '1'
      current = data
      $('#qr-zip').hidden = !data.batch
      root.hidden = false
    }
  }
}
