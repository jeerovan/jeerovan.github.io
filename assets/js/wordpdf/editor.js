import {pdfBatch} from '../shared/pdf-batch.js'
import {fileWorker} from '../shared/file-worker.js'
import {reducePDF} from '../compress/editor.js'

export function wordPDF(root) {
  return pdfBatch(root,{
    key:'wordpdf',prompt:'Choose Word documents',pick:'Choose Word files',
    accept:'.docx,.doc,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    hint:'DOCX or legacy DOC · Up to 20 files',action:'Convert to PDF',suffix:'',
    options:`<div class="row">
      <label>Paper<select data-local="paper"><option value="">Original</option><option value="a4">A4</option><option value="letter">Letter</option><option value="legal">Legal</option></select></label>
      <label>Orientation<select data-local="orientation"><option value="">Original</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
    </div>
    <label>Margins<select data-local="margin"><option value="">Original</option><option value="36">Narrow · 0.5 inch</option><option value="54">Moderate · 0.75 inch</option><option value="72">Normal · 1 inch</option></select></label>
    <label class="check"><input data-local="numbers" type="checkbox">Add page numbers at bottom right</label>
    <label>Size limit per PDF (KB)<input type="number" data-local="limit" min="1" placeholder="Optional"></label>
    <small>Uses local substitute fonts. Check page breaks, non-Latin text and graphics. DOC support is limited. The size limit can reduce photo quality.</small>`,
    settings(get) {
      const limit=get('limit')
      if(limit.validity.badInput||limit.value&&Number(limit.value)<1) throw Error('Enter a positive file size or leave the limit blank.')
      return {paper:get('paper').value,orientation:get('orientation').value,margin:Number(get('margin').value),
        numbers:get('numbers').checked,limit:Number(limit.value)*1000}
    },
    async process(file,config,signal,progress) {
      if(!/\.docx?$/i.test(file.name)) throw Error('Choose a DOCX or DOC file.')
      progress('Reading Word document…')
      const result=await fileWorker(new URL('./worker.js',import.meta.url),{file,config},signal,progress)
      if(config.limit) {
        const compressed=await reducePDF(result.blob,{limit:config.limit,mode:'high',gray:false},signal,progress)
        return {...compressed,note:result.note+' '+compressed.note}
      }
      return result
    }
  })
}
