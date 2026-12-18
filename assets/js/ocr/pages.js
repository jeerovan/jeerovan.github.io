import {decode,detect,encode} from '../image/codec.js'
import {openPdf,renderPage} from '../pdf/reader.js'
import {findDocument} from '../image/document-edges.js'
import {orient,rectify} from '../image/perspective.js'

export const limit=25
const maxEdge=3300
const blank=(width,height)=>Object.assign(document.createElement('canvas'),{width,height})

export async function original(page,signal,edge=maxEdge) {
  const image=await decode(page.blob,signal)
  try {
    signal.throwIfAborted()
    const scale=Math.min(1,edge/Math.max(image.width,image.height),Math.sqrt(8200000/(image.width*image.height)))
    const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale))
    const canvas=page.turns%2?blank(h,w):blank(w,h)
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.translate(canvas.width/2,canvas.height/2)
    ctx.rotate(page.turns*Math.PI/2)
    ctx.drawImage(image,-w/2,-h/2,w,h)
    return canvas
  } finally {image.close?.()}
}

export async function prepare(page,signal) {
  const canvas=await original(page,signal,page.correction?maxEdge:2400)
  if(!page.correction) return canvas
  return rectify(canvas,orient(page.correction,page.turns),signal,{maxEdge:2400,releaseSource:true})
}

// Preserve selectable text when available. OCR remains available per page for
// mixed documents where the searchable layer misses part of a scan.
async function embedded(doc,number,canvas,signal) {
  const page=await doc.getPage(number)
  try {
    const {items}=await page.getTextContent()
    signal.throwIfAborted()
    const scale=canvas.width/page.getViewport({scale:1}).width
    const viewport=page.getViewport({scale})
    const lines=[]
    let text='',line
    for(const item of items) {
      if(!item.str && !item.hasEOL) continue
      const value=item.str?.trim()
      if(value) {
        const [x,bottom]=viewport.convertToViewportPoint(item.transform[4],item.transform[5])
        const h=Math.max(item.height*scale,1),y=bottom-h,w=Math.max(item.width*scale,1)
        if(!line || Math.abs(line.y-y)>h*.7) {
          line={x,y,w,h,words:[]}
          lines.push(line)
          if(text) text+='\n'
        } else {
          line.w=Math.max(line.w,x+w-line.x)
          if(x>line.end+h*.12 && !text.endsWith(' ')) text+=' '
        }
        line.end=x+w
      }
      if(item.str) text+=item.str
      if(item.hasEOL) line=null
    }
    return text.trim()?{text:text.trim(),lines,embedded:true}:null
  } catch {
    signal.throwIfAborted()
    return null
  } finally {page.cleanup()}
}

export async function importFile(file,room,signal,progress) {
  const isPdf=file.type==='application/pdf' || /\.pdf$/i.test(file.name) || await file.slice(0,5).text()==='%PDF-'
  signal.throwIfAborted()
  const full=new Error('Use batches of up to '+limit+' pages. Split larger PDFs in the PDF editor.')
  if(!room) throw full
  if(!isPdf) {
    await detect(file)
    const page={name:file.name,blob:file,turns:0}
    const canvas=await original(page,signal)
    try {
      const points=findDocument(canvas)
      if(points) page.correction={points,ratio:0}
      page.auto=page.correction
      return [page]
    } finally {canvas.width=0}
  }
  const doc=await openPdf(file,signal,{textOnly:true})
  const pages=[]
  try {
    if(doc.numPages>room) throw full
    for(let number=1;number<=doc.numPages;number++) {
      progress(number,doc.numPages)
      signal.throwIfAborted()
      const canvas=await renderPage(doc,{number,turns:0},signal,2400,false,3)
      try {
        const result=await embedded(doc,number,canvas,signal)
        const blob=await encode(canvas,'image/jpeg',.95)
        signal.throwIfAborted()
        pages.push({name:file.name+' · '+number,blob,turns:0,result})
      } finally {canvas.width=0}
    }
    return pages
  } finally {await doc.loadingTask.destroy()}
}
