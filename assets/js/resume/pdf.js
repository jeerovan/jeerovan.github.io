import {openPdf} from '../pdf/reader.js'
import {jpegBytes} from './photo.js'

const normalize=s=>s.normalize('NFKC').replace(/\s/g,'')
const color=(rgb,hex)=>rgb(...hex.match(/\w\w/g).map(c=>parseInt(c,16)/255))

// Verify page boundaries and the actual copy order in the serialized file.
async function verify(blob,book,signal) {
  const pdf=await openPdf(blob,signal,{textOnly:true})
  try {
    if(pdf.numPages!==book.pages.length) throw Error('Page count changed during export.')
    for(const [index,ops] of book.pages.entries()) {
      signal.throwIfAborted()
      const page=await pdf.getPage(index+1)
      try {
        const {items}=await page.getTextContent()
        const expected=ops.filter(op=>op.type==='text').map(op=>op.value).join('')
        if(normalize(items.map(i=>i.str).join(''))!==normalize(expected))
          throw Error('Could not verify text on page '+(index+1)+'. Try another font or download DOCX.')
      } finally {page.cleanup()}
    }
  } finally {await pdf.loadingTask.destroy()}
}

export async function pdf(book,signal) {
  const {PDFDocument,PDFHexString,rgb,pushGraphicsState,popGraphicsState,translate,scale}=
    await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  signal.throwIfAborted()
  const doc=await PDFDocument.create()
  const fonts=new Map()
  async function fontFor(op) {
    const key=op.font==='Serif'?(op.bold?'Times-Bold':'Times-Roman'):
      (op.font==='Sans'?'Helvetica':'Courier')+(op.bold?'-Bold':'')
    if(!fonts.has(key)) fonts.set(key,await doc.embedFont(key))
    const font=fonts.get(key)
    try {font.encodeText(op.value);return font} catch {}
    // Extended Latin, Greek and Cyrillic use local TrueType fonts. Never turn
    // a name or an unsupported character into a non-selectable image.
    const face=op.bold?'Bold':'Regular'
    if(!fonts.has(face)) {
      await import('../../vendor/fontkit-1.1.1/fontkit.js')
      doc.registerFontkit(globalThis.fontkit)
      const path=new URL('../../vendor/pdfjs-6.5.438/standard_fonts/LiberationSans-'+face+'.ttf',import.meta.url)
      const response=await fetch(path,{signal})
      if(!response.ok) throw Error('Could not load the local PDF font. Reload and retry.')
      const extended=await doc.embedFont(await response.arrayBuffer(),{subset:true,features:{liga:false,kern:false}})
      fonts.set(face,{extended,chars:new Set(extended.getCharacterSet())})
    }
    const {extended,chars}=fonts.get(face)
    const missing=Array.from(op.value).find(c=>!chars.has(c.codePointAt(0)))
    if(missing) throw Error('The PDF fonts cannot display “'+missing+'”. Use DOCX or TXT to preserve this text.')
    return extended
  }
  for(const ops of book.pages) {
    signal.throwIfAborted()
    const page=doc.addPage([book.w,book.h])
    for(const op of ops) {
      const top=book.h-op.y
      if(op.type==='image') {
        const portrait=await doc.embedJpg(jpegBytes(book.assets.portrait))
        page.drawImage(portrait,{x:op.x,y:top-op.h,width:op.w,height:op.h})
        continue
      }
      const ink=color(rgb,op.color)
      if(op.type==='rect') {
        page.drawRectangle({x:op.x,y:top-op.h,width:op.w,height:op.h,color:ink})
        continue
      }
      const font=await fontFor(op)
      const natural=font.widthOfTextAtSize(op.value,op.size)
      page.pushOperators(pushGraphicsState(),translate(op.x,top-op.size),scale(op.width/(natural || 1),1))
      page.drawText(op.value,{font,size:op.size,x:0,y:0,color:ink})
      page.pushOperators(popGraphicsState())
      for(const link of op.links) {
        const x=op.x+link.x
        const annotation=doc.context.obj({
          Type:'Annot',Subtype:'Link',Rect:[x,top-op.size*1.2,x+link.w,top],
          Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFHexString.of(Array.from(
            new TextEncoder().encode(link.url),b=>b.toString(16).padStart(2,'0')).join(''))}
        })
        page.node.addAnnot(doc.context.register(annotation))
      }
    }
  }
  const blob=new Blob([await doc.save()],{type:'application/pdf'})
  signal.throwIfAborted()
  await verify(blob,book,signal)
  return blob
}
