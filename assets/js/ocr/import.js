import {pdfText,renderPage} from '../pdf/reader.js'
import {importFile,prepare} from './pages.js'
import {recognizer,recognizePage} from './engine.js'

// Share one model worker across the scanned pages of a file. Plain text and
// selectable PDF pages never start a worker or request language data.
export async function readDocument(file,signal,language,progress,onPage) {
  const pdf=file.type==='application/pdf' || /\.pdf$/i.test(file.name) || await file.slice(0,5).text()==='%PDF-'
  signal.throwIfAborted()
  if(!pdf && !/^image\/(jpeg|png|webp|hei[cf])$/i.test(file.type) && !/\.(jpe?g|png|webp|hei[cf])$/i.test(file.name)) return null
  if(!pdf && !language) throw new Error('Choose an OCR language to read an image.')
  let engine,label,recognized=0
  async function read(canvas,where) {
    try {
      signal.throwIfAborted()
      if(!engine) {
        progress('Loading OCR…')
        engine=recognizer(language,signal,p=>progress(label+Math.round(p*100)+'%'))
        await engine.start(progress)
      }
      label='OCR · '+where+' · '
      progress(label+'0%')
      const {result}=await recognizePage(engine,canvas,{
        contrast:true,onTurn(){label='Checking rotation · '+where+' · '}
      })
      if(result.text.trim()) recognized++
      return result.text.trim()
    } finally {canvas.width=0}
  }
  try {
    if(!pdf) {
      const [page]=await importFile(file,1,signal)
      const text=await read(await prepare(page,signal),'Image')
      if(!text) throw new Error('No printed text found. Check the language or adjust the corners in OCR.')
      return {text,note:'Image · OCR · Check the recognized text.'}
    }
    const scan=async(doc,number)=>{
      const canvas=await renderPage(doc,{number,turns:0},signal,2400,false,3)
      return read(canvas,`Page ${number} of ${doc.numPages}`)
    }
    const {text,total,blank}=await pdfText(file,signal,(n,count,content)=>{
      progress(`Reading PDF page ${n} of ${count}…`)
      onPage?.(content)
    },language?scan:null)
    const count=n=>n+(n===1?' page':' pages')
    const note='PDF · '+count(total)+(recognized?' · OCR on '+count(recognized)+'. Check the text.':'')+
      (blank?' · Skipped '+count(blank)+(language?' without readable text.':' without selectable text.'):'')
    return {text,note,blank}
  } finally {engine?.close()}
}
