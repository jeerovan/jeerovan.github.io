import {documentTool,button} from '../shared/document-tool.js'
import {targets} from '../shared/page-selection.mjs'
import {openPdf} from '../pdf/reader.js'
import {preview,convertPages} from './extract.js'
import {bindLanguagePicker,languagePicker} from '../ocr/picker.js'
import {wordFile} from './docx.js'
import {review} from './review.js'

export function wordConverter(root) {
  const {get,show,say,run,cancel,choose,download}=documentTool(root,'pdfword',{
    prompt:'Choose a PDF to convert',
    body:`<div class="doc-grid">
      <div>
        <div class="row spread doc-bar">
          <strong data-local="source"></strong>
          <select data-local="pages" aria-label="Preview page"></select>
        </div>
        <div class="doc-sheet"><canvas data-local="preview"></canvas></div>
      </div>
      <div class="doc-panel">
        <h2>Conversion options</h2>
        <label>Pages<input data-local="range" placeholder="1, 3-5" autocomplete="off"></label>
        <small>Up to 25 pages per document.</small>
        <label>Read text<select data-local="method"><option value="auto">Use OCR for scanned pages</option><option value="ocr">Use OCR for all pages</option></select></label>
        ${languagePicker('word-language',false)}
        <small>Use OCR for all pages if some text is missing. OCR converts printed words and may omit illustrations.</small>
        <label class="check"><input type="checkbox" data-local="tables" checked>Detect simple tables</label>
        <label class="check"><input type="checkbox" data-local="images" checked>Keep pictures on text pages</label>
        ${button('convert','Convert to Word',true)}
        <small>Review the reading order and tables. Line breaks, columns and graphics can change in Word.</small>
      </div>
    </div>
    <div data-local="review" hidden>
      <div class="row spread doc-bar">
        ${button('options','Change options')}
        <label class="check"><input type="checkbox" data-local="breaks" checked>Keep page breaks</label>
        ${button('save','Download DOCX',true)}
      </div>
      <small data-local="report"></small>
      <div data-local="blocks"></div>
      <div class="row">${button('append','Add paragraph')}${button('next','Next page →')}</div>
    </div>`
  })
  const grid=root.querySelector('.doc-grid')
  const language=root.querySelector('#word-language')
  bindLanguagePicker(language,root.querySelector('[role=status]'))
  get('method').onchange=e=>get('images').disabled=e.target.value==='ocr'
  const options=grid.querySelector('.doc-panel')
  const result=get('review')
  let doc,file,pages=[],dirty=false,index=0
  const edit=review(get('blocks'),()=>{dirty=true})
  const count=()=>pages.length||doc.numPages
  const selected=()=>pages[index]
  function list() {
    options.hidden=!!pages.length
    result.hidden=!pages.length
    grid.classList.toggle('reviewing',!!pages.length)
    grid.append(pages.length?result:options)
    get('pages').replaceChildren(...Array.from({length:count()},(_,i)=>new Option('Page '+(pages[i]?.number||i+1),i)))
  }
  function display(i,canvas) {
    index=i
    get('preview').width=0
    canvas.dataset.local='preview'
    get('preview').replaceWith(canvas)
    get('pages').value=i
    get('source').textContent=pages.length?'Original · '+(i+1)+' of '+pages.length:pageCount()
    get('next').disabled=i===count()-1
    if(selected()) {
      const p=selected()
      get('report').textContent=p.empty?'No text detected. This page is included as a picture. Add text or try another language.':
        p.ocr?'Recognized with OCR. Verify spelling and numbers before saving.':'Selectable text · Check the order of the paragraphs and tables.'
      edit.show(p)
    }
    else edit.clear()
  }
  const discard=()=>!dirty||confirm('Discard your changes to the extracted content?')
  const pageCount=()=>doc.numPages+(doc.numPages===1?' page':' pages')
  function reset() {
    doc?.loadingTask.destroy()
    doc=file=null
    pages=[];dirty=false;edit.clear()
    get('preview').width=0
    say('');show(null)
  }
  get('clear').onclick=()=>{if(discard()) reset()}
  choose(input=>{
    if(!discard()) return
    run('Opening document…',async signal=>{
      const pdf=await openPdf(input,signal,{textOnly:true})
      try {
        const first=await preview(pdf,1,signal)
        signal.throwIfAborted()
        reset()
        doc=pdf;file=input
        show(file)
        get('range').value=doc.numPages===1?'1':'1-'+Math.min(doc.numPages,25)
        list();display(0,first)
      } finally {if(pdf!==doc) await pdf.loadingTask.destroy()}
    })
  })
  function go(i) {
    get('pages').value=index
    run('Loading preview…',async signal=>{
      const canvas=await preview(doc,pages[i]?.number||i+1,signal)
      signal.throwIfAborted()
      display(i,canvas)
    })
  }
  get('pages').onchange=e=>go(+e.target.value)
  get('next').onclick=()=>go(+get('pages').value+1)
  get('convert').onclick=()=>run('Extracting text…',async (signal,progress)=>{
    const numbers=targets(get('range').value,doc.numPages,25)
    const settings={tables:get('tables').checked,images:get('images').checked,
      force:get('method').value==='ocr',language:language.value}
    const converted=await convertPages(doc,numbers,settings,signal,progress)
    const first=await preview(doc,converted[0].number,signal)
    signal.throwIfAborted()
    pages=converted
    list();display(0,first)
    const empty=pages.filter(p=>p.empty).map(p=>p.number)
    if(empty.length) say('No text found on pages '+empty.join(', ')+'. These are included as pictures.','warning')
    else say('')
  })
  get('options').onclick=()=>{
    if(!discard()) return
    const number=selected().number
    pages=[];dirty=false;edit.clear()
    list()
    index=number-1
    get('pages').value=index
    get('source').textContent=pageCount()
    say('')
  }
  get('append').onclick=()=>{
    selected().blocks.push({kind:'paragraph',text:''})
    dirty=true
    edit.show(selected())
    get('blocks').querySelector('.word-block:last-child textarea').focus()
  }
  get('save').onclick=()=>run('Preparing Word document…',async signal=>{
    const blob=await wordFile(pages,get('breaks').checked,signal)
    signal.throwIfAborted()
    download(blob,file.name.replace(/\.pdf$/i,'')+'.docx')
    dirty=false
  })
  return {cancel,refresh(){}}
}
