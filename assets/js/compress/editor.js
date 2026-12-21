import {pdfBatch} from '../shared/pdf-batch.js'
import {bytes} from '../shared/controls.js'
import {openPdf} from '../pdf/reader.js'
import {fileWorker} from '../shared/file-worker.js'

async function signature(doc,n) {
  const page=await doc.getPage(n)
  try {
    const text=(await page.getTextContent()).items.map(item=>[item.str,item.transform])
    const links=(await page.getAnnotations()).filter(a=>a.subtype==='Link').map(a=>[a.url,a.dest,a.rect])
    return JSON.stringify([page.view,page.rotate,page.userUnit,text,links])
  } finally {page.cleanup()}
}

export async function reducePDF(file,config,signal,notify) {
  notify('Checking PDF…')
  const original=await openPdf(file,signal,{allowForms:true})
  let check
  try {
    const result=await fileWorker(new URL('./worker.js',import.meta.url),{file,config},signal,notify)
    const {blob,label,images}=result
    signal.throwIfAborted()
    if(blob.size<file.size) {
      check=await openPdf(blob,signal,{allowForms:true})
      if(check.numPages!==original.numPages) throw Error('Page count changed. Keep the original.')
      for(let n=1;n<=check.numPages;n++) {
        signal.throwIfAborted()
        notify('Checking text and links · '+n+' of '+check.numPages)
        if(await signature(original,n)!==await signature(check,n)) throw Error('Could not verify page '+n+'. Keep the original.')
      }
    }
    const over=config.limit>0 && blob.size>config.limit
    const saving=100*(1-blob.size/file.size)
    const size=saving>0?bytes(blob.size)+' · '+saving.toFixed(1)+'% smaller. ':'Original kept at '+bytes(file.size)+'. '
    const detail=images?images+' image'+(images===1?'':'s')+' recompressed. ':'Images unchanged. '
    const target=over?'Above the limit. This is the smallest result found. ':config.limit?'Within the limit. ':''
    return {blob,over,note:target+size+detail+label}
  } finally {
    await original.loadingTask.destroy()
    await check?.loadingTask.destroy()
  }
}

export function compressor(root) {
  const tool=pdfBatch(root,{
    key:'compress',prompt:'Reduce a PDF for upload',pick:'Choose PDFs',accept:'.pdf,application/pdf',
    hint:'Drop up to 20 unsigned PDFs',action:'Compress PDF',compare:true,process:reducePDF,suffix:'-compressed',
    options:`<label>Compression<select data-local="mode">
      <option value="balanced">Balanced</option><option value="high">Higher quality</option>
      <option value="small">Smallest size</option><option value="lossless">Lossless</option>
    </select></label>
    <div class="row">
      <label>Limit per file<input type="number" min="0.001" step="any" data-local="target" inputmode="decimal" placeholder="Optional"></label>
      <label>Unit<select data-local="unit"><option value="1000">KB</option><option value="1000000">MB</option></select></label>
    </div>
    <div class="row"><button data-kb="100">100 KB</button><button data-kb="200">200 KB</button><button data-kb="500">500 KB</button><button data-kb="1000">1 MB</button></div>
    <label class="check"><input type="checkbox" data-local="gray">Convert optimized photos to grayscale</label>
    <small>With a size limit, photo quality and resolution may decrease. Text, links and vector artwork stay intact. Signed PDFs are skipped.</small>`,
    settings(get) {
      const target=get('target'),limit=Number(target.value)*Number(get('unit').value)
      if(target.validity.badInput||target.value&&!(limit>=1)) throw Error('Enter a positive limit or leave the box blank.')
      return {limit:Math.floor(limit),mode:get('mode').value,gray:!get('gray').disabled&&get('gray').checked}
    }
  })
  const {get}=tool
  get('mode').onchange=()=>{get('gray').disabled=get('mode').value==='lossless'}
  for(const preset of root.querySelectorAll('[data-kb]')) preset.onclick=()=>{
    const mb=+preset.dataset.kb===1000
    get('unit').value=mb?'1000000':'1000'
    get('target').value=mb?1:preset.dataset.kb
    get('target').dispatchEvent(new Event('input',{bubbles:true}))
  }
  return tool
}
