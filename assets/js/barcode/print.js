import {PDFDocument,StandardFonts,rgb,setFillingRgbColor,rectangle,fill,pushGraphicsState,popGraphicsState} from '../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'
import {encode} from '../image/codec.js'
import {openPdf} from '../pdf/reader.js'
import {verifyRow} from './label.js'

const pt=72/25.4
const outline=rgb(.68,.68,.68)
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))

// Keep the bars as vector paths. Only non-Latin captions need a raster
// fallback because the built-in PDF fonts cannot represent them.
async function caption(doc,page,fonts,cache,t,x,y,sx,sy) {
  const font=t.bold?fonts.bold:fonts.regular
  const center=x+t.cx*sx,middle=y-t.cy*sy
  if(/^[\x20-\x7e]+$/.test(t.value)) {
    const size=Math.min(t.size*sy,t.width*sx/font.widthOfTextAtSize(t.value,1))
    page.drawText(t.value,{font,size,x:center-font.widthOfTextAtSize(t.value,size)/2,y:middle-size*.34})
    return
  }
  let image=cache.get(t)
  if(!image) {
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(t.width)+6
    canvas.height=Math.ceil(t.size*1.5)
    const ctx=canvas.getContext('2d')
    ctx.font=(t.bold?'bold ':'')+t.size+'px Arial, sans-serif'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(t.value,canvas.width/2,canvas.height/2)
    image=await doc.embedPng(await (await encode(canvas,'image/png')).arrayBuffer())
    await doc.flush()
    cache.set(t,image)
    canvas.width=0
  }
  const width=image.width*sx,height=image.height*sy
  page.drawImage(image,{x:center-width/2,y:middle-height/2,width,height})
}

async function drawLabel(doc,page,fonts,cache,spec,cfg,sheet,slot) {
  const x=slot.x*pt,y=(sheet.ph-slot.y)*pt
  const sx=cfg.w*pt/spec.width,sy=cfg.h*pt/spec.height
  if(cfg.guides) page.drawRectangle({x,y:y-cfg.h*pt,width:cfg.w*pt,height:cfg.h*pt,borderColor:outline,borderWidth:.3})
  page.pushOperators(pushGraphicsState(),setFillingRgbColor(0,0,0),
    ...spec.bars.map(b=>rectangle(x+b.x*sx,y-(b.y+b.h)*sy,b.w*sx,b.h*sy)),fill(),popGraphicsState())
  for(const text of spec.text) await caption(doc,page,fonts,cache,text,x,y,sx,sy)
}

// Decode the actual PDF after serialization, using small horizontal bands
// so that a 600 dpi sheet never needs a full-page bitmap.
async function checkPDF(blob,sheet,cfg,pages,codec,signal,progress) {
  const doc=await openPdf(blob,signal)
  try {
    if(doc.numPages!==pages.length) throw Error('PDF page count changed.')
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    for(const [n,rows] of pages.entries()) {
      signal.throwIfAborted()
      progress('Checking PDF page '+(n+1)+' of '+pages.length)
      const page=await doc.getPage(n+1)
      const viewport=page.getViewport({scale:cfg.dpi/72}),scale=cfg.dpi/25.4
      if(Math.abs(viewport.width-sheet.pw*scale)>.01 || Math.abs(viewport.height-sheet.ph*scale)>.01) throw Error('PDF sheet dimensions changed.')
      canvas.width=Math.ceil(viewport.width)
      try {
        const lines=rows.map(({spec,x,y})=>({spec,x:Math.round(x*scale),y:Math.round(y*scale+spec.row)})).sort((a,b)=>a.y-b.y)
        for(let i=0;i<lines.length;) {
          signal.throwIfAborted()
          const y=lines[i].y-1
          let end=i+1
          while(end<lines.length && lines[end].y-y<240) end++
          canvas.height=lines[end-1].y-y+2
          const task=page.render({canvasContext:ctx,viewport,transform:[1,0,0,1,0,-y]})
          const abort=()=>task.cancel()
          signal.addEventListener('abort',abort,{once:true})
          try {await task.promise} finally {signal.removeEventListener('abort',abort)}
          for(;i<end;i++) {
            const line=lines[i]
            try {verifyRow(ctx,line.x,line.y-y,line.spec.width,line.spec,codec)}
            catch(e) {throw Error('Page '+(n+1)+' · '+line.spec.value+' · '+e.message)}
          }
        }
      } finally {page.cleanup();canvas.width=0}
    }
  } finally {await doc.loadingTask.destroy()}
}

export async function labelsPDF(entries,sheet,cfg,codec,signal,progress) {
  const doc=await PDFDocument.create()
  const fonts={regular:await doc.embedFont(StandardFonts.Helvetica),bold:await doc.embedFont(StandardFonts.HelveticaBold)}
  const cache=new Map(),pages=[]
  let n=0,page
  for(const {spec,item} of entries) {
    for(let i=0;i<item.copies;i++) {
      signal.throwIfAborted()
      const slot=sheet.slot(n++)
      if(slot.page===pages.length) {
        page=doc.addPage([sheet.pw*pt,sheet.ph*pt])
        pages.push([])
      }
      if(n%20===1) {
        progress('Drawing label '+n)
        await pause()
      }
      await drawLabel(doc,page,fonts,cache,spec,cfg,sheet,slot)
      pages.at(-1).push({...slot,spec})
    }
  }
  const blob=new Blob([await doc.save()],{type:'application/pdf'})
  signal.throwIfAborted()
  await checkPDF(blob,sheet,cfg,pages,codec,signal,progress)
  return blob
}

export async function calibrationPDF(sheet,cfg) {
  const doc=await PDFDocument.create()
  const page=doc.addPage([sheet.pw*pt,sheet.ph*pt])
  const width=Math.min(100,Math.floor((sheet.pw-4)/10)*10)
  const x=(sheet.pw-width)*pt/2,y=sheet.ph*pt/2
  for(let i=0;i<sheet.capacity;i++) {
    const slot=sheet.slot(i)
    page.drawRectangle({x:(slot.x+cfg.dx)*pt,y:(sheet.ph-slot.y-cfg.h-cfg.dy)*pt,width:cfg.w*pt,height:cfg.h*pt,borderColor:outline,borderWidth:.5})
  }
  page.drawLine({start:{x,y},end:{x:x+width*pt,y},thickness:1})
  for(let i=0;i<=width;i+=5) page.drawLine({start:{x:x+i*pt,y},end:{x:x+i*pt,y:y+(i%10?3:6)},thickness:.6})
  const label=width+' mm',font=await doc.embedFont(StandardFonts.Helvetica)
  page.drawText(label,{x:sheet.pw*pt/2-font.widthOfTextAtSize(label,8)/2,y:y-10,font,size:8})
  return new Blob([await doc.save()],{type:'application/pdf'})
}
