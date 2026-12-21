import {importFile,limit,prepare} from '../ocr/pages.js'
import {improveContrast} from '../ocr/prepare.js'

export async function importScans(files,used,signal,progress) {
  if(used+files.length>limit) throw Error('Scan up to '+limit+' pages in one document.')
  const pages=[]
  for(const [i,file] of files.entries()) {
    progress('Finding edges · '+(i+1)+' of '+files.length)
    if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)||await file.slice(0,5).text()==='%PDF-')
      throw Error('Choose photos to scan. For an existing PDF, use the PDF Editor or OCR.')
    const [page]=await importFile(file,1,signal,()=>{})
    pages.push({...page,filter:'paper'})
  }
  return pages
}

export async function scanImage(page,signal) {
  const canvas=await prepare(page,signal)
  signal.throwIfAborted()
  if(page.filter!=='color') improveContrast(canvas)
  if(page.filter==='ink') {
    const ctx=canvas.getContext('2d')
    for(let y=0;y<canvas.height;y+=100) {
      const pixels=ctx.getImageData(0,y,canvas.width,Math.min(100,canvas.height-y))
      const data=pixels.data
      for(let i=0;i<data.length;i+=4) data[i]=data[i+1]=data[i+2]=data[i]>175?255:0
      ctx.putImageData(pixels,0,y)
    }
  }
  return canvas
}

// Place both sides on one A4 sheet, preserving the aspect of each correction.
export async function cardSheet(pages,signal) {
  if(pages.length!==2) throw Error('Add exactly two photos for an ID card, front first and back second.')
  const sheet=Object.assign(document.createElement('canvas'),{width:1654,height:2339})
  const ctx=sheet.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='white'
  ctx.fillRect(0,0,sheet.width,sheet.height)
  for(const [i,page] of pages.entries()) {
    const image=await scanImage(page,signal)
    const scale=Math.min(1000/image.width,840/image.height)
    const w=image.width*scale,h=image.height*scale
    ctx.drawImage(image,(sheet.width-w)/2,(i?1660:680)-h/2,w,h)
    image.width=0
  }
  return sheet
}
