import {openPdf} from '../pdf/reader.js'
import {convertPages} from '../pdfword/extract.js'
import {structure} from '../pdfword/layout.mjs'
import {targets} from '../shared/page-selection.mjs'
import {recognizer,recognizePage} from '../ocr/engine.js'
import {importFile,prepare} from '../ocr/pages.js'
import {rectangle} from './table.mjs'

async function screenshot(file,settings,signal,progress) {
  const [page]=await importFile(file,1,signal,progress)
  const canvas=await prepare(page,signal)
  const engine=recognizer(settings.language,signal,p=>progress('Reading table · '+Math.round(p*100)+'%'))
  try {
    await engine.start(progress)
    const {result}=await recognizePage(engine,canvas,{contrast:true,onTurn:()=>progress('Checking orientation…')})
    const words=result.lines.flatMap(line=>line.words.map(word=>({...word,text:word.value})))
    return [{number:1,blocks:structure(words),ocr:true}]
  } finally {engine.close();canvas.width=0}
}

export async function readTables(file,settings,signal,progress) {
  let pages
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)) {
    const doc=await openPdf(file,signal,{textOnly:true})
    try {
      const numbers=targets(settings.range||'1-'+Math.min(doc.numPages,25),doc.numPages,25)
      pages=await convertPages(doc,numbers,{...settings,tables:true,images:false},signal,progress)
    } finally {await doc.loadingTask.destroy()}
  } else pages=await screenshot(file,settings,signal,progress)
  const tables=[],missing=[]
  for(const page of pages) {
    const grids=page.blocks.filter(b=>b.kind==='table')
    if(!grids.length) missing.push(page.number)
    grids.forEach(({grid},i)=>tables.push({title:'Page '+page.number+' · Table '+(i+1),rows:rectangle(grid)}))
  }
  if(!tables.length) throw Error('No aligned table detected. Crop to the table or try a clearer image. You can also paste rows as text.')
  const notice=(pages.some(p=>p.ocr)?'Read with OCR. Verify numbers and columns. ':'Check the detected columns. ')+
    (missing.length?'No tables found on pages '+missing.join(', ')+'.':'')
  return tables.map(t=>({...t,notice}))
}
