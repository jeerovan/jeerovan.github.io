import {prepare} from './pages.js'
import {encode} from '../image/codec.js'

const hex=n=>n.toString(16).padStart(4,'0')
const utf16=char=>char.split('').map(c=>hex(c.charCodeAt(0))).join('')

// Map the document's code points to an invisible glyph. ToUnicode supplies
// actual text for selection, including combining marks and non-BMP edits.
async function searchFont(pdf,pages,PDFString,signal) {
  const codes=new Map()
  for(const page of pages) for(const char of page.result.text) {
    if(!codes.has(char)) codes.set(char,codes.size+1)
  }
  if(codes.size>65535) throw new Error('Too many distinct characters. Export fewer pages together.')
  const response=await fetch(new URL('../../vendor/tesseract-7.0.0/pdf.ttf',import.meta.url),{signal})
  if(!response.ok) throw new Error('Could not load the PDF search font. Retry the download.')
  const font=new Uint8Array(await response.arrayBuffer())
  const ctx=pdf.context
  const ref=spec=>ctx.register(ctx.obj(spec))
  const descriptor=ref({Type:'FontDescriptor',FontName:'GlyphLessFont',Flags:5,FontBBox:[0,-200,500,800],
    ItalicAngle:0,Ascent:800,Descent:-200,CapHeight:700,StemV:80,
    FontFile2:ctx.register(ctx.flateStream(font,{Length1:font.length}))})
  const cidMap=new Uint8Array((codes.size+1)*2)
  const entries=[]
  for(const [char,id] of codes) {
    cidMap[id*2+1]=1
    entries.push(`<${hex(id)}> <${utf16(char)}>`)
  }
  const descendant=ref({Type:'Font',Subtype:'CIDFontType2',BaseFont:'GlyphLessFont',
    CIDSystemInfo:{Registry:PDFString.of('Adobe'),Ordering:PDFString.of('Identity'),Supplement:0},
    FontDescriptor:descriptor,DW:500,CIDToGIDMap:ctx.register(ctx.flateStream(cidMap))})
  let map=`/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /JeerovanOCR def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
`
  for(let i=0;i<entries.length;i+=100) {
    const chunk=entries.slice(i,i+100)
    map+=chunk.length+' beginbfchar\n'+chunk.join('\n')+'\nendbfchar\n'
  }
  map+='endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'
  const id=ref({Type:'Font',Subtype:'Type0',BaseFont:'GlyphLessFont',Encoding:'Identity-H',
    DescendantFonts:[descendant],ToUnicode:ctx.register(ctx.flateStream(map))})
  return {id,codes}
}

const rtl=/[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u

// PDF text matrices advance from left to right. Emit a whole mixed-direction
// line in visual order so readers can reconstruct logical text and spaces.
function visualOrder(str,bidi) {
  const order=bidi.getReorderedIndices(str,bidi.getEmbeddingLevels(str))
  return order.map(i=>{
    const unit=str.charCodeAt(i)
    if(unit>=0xdc00 && unit<=0xdfff) return ''
    return String.fromCodePoint(str.codePointAt(i))
  }).join('')
}

function layer({text,lines},canvas,scale,codes,bidi) {
  const out=['q BT /OCR 1 Tf 3 Tr']
  const rows=text.split('\n').filter(row=>row.trim())
  const num=value=>value.toFixed(4)
  function place(str,{x,y,w,h}) {
    const chars=Array.from(str)
    const value=chars.map(c=>hex(codes.get(c))).join('')
    const width=2*w*scale/chars.length
    const bottom=(canvas.height-y-.8*h)*scale
    out.push(`${num(width)} 0 0 ${num(h*scale)} ${num(x*scale)} ${num(bottom)} Tm <${value}> Tj`)
  }
  rows.forEach((str,i)=>{
    const line=lines[i]
    const bidirectional=rtl.test(str)
    if(bidirectional) str=visualOrder(str,bidi)
    const words=str.trim().split(/\s+/)
    if(!bidirectional && rows.length===lines.length && words.length===line.words.length && words.join(' ')===str) {
      // Give words a common baseline and include the interword spaces.
      // Readers otherwise infer breaks from gaps and can merge Indic words.
      words.forEach((word,j)=>{
        const {x,w}=line.words[j]
        const next=line.words[j+1]
        place(word+(next?' ':''),{...line,x,w:next?Math.max(w,next.x-x):w})
      })
    } else if(rows.length===lines.length) place(str,line)
    else {
      // After inserting/deleting lines the old boxes no longer correspond.
      const h=canvas.height/(rows.length+1)
      place(str,{x:canvas.width*.05,y:h*(i+.5),w:canvas.width*.9,h:Math.min(h*.8,canvas.width/25)})
    }
  })
  out.push('ET Q')
  return out.join('\n')
}

export async function searchLayer(pdf,pages,signal) {
  const {PDFName,PDFString}=await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  const bidi=pages.some(p=>rtl.test(p.result.text))
    ? (await import('../../vendor/bidi-js-1.0.3/bidi.min.mjs')).default() : null
  const {id,codes}=await searchFont(pdf,pages,PDFString,signal)
  return (page,result,canvas,scale)=>{
    page.node.setFontDictionary(PDFName.of('OCR'),id)
    const content=layer(result,canvas,scale,codes,bidi)
    page.node.addContentStream(pdf.context.register(pdf.context.flateStream(content)))
  }
}

export async function searchable(pages,signal,progress) {
  const {PDFDocument}=await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  const pdf=await PDFDocument.create()
  const addText=await searchLayer(pdf,pages,signal)
  for(const [i,source] of pages.entries()) {
    signal.throwIfAborted()
    progress(i+1,pages.length)
    const canvas=await prepare(source,signal)
    try {
      const scale=842/Math.max(canvas.width,canvas.height)
      const width=canvas.width*scale,height=canvas.height*scale
      const image=await pdf.embedJpg(await (await encode(canvas,'image/jpeg',.93)).arrayBuffer())
      const page=pdf.addPage([width,height])
      page.drawImage(image,{width,height})
      addText(page,source.result,canvas,scale)
    } finally {canvas.width=0}
  }
  signal.throwIfAborted()
  return new Blob([await pdf.save()],{type:'application/pdf'})
}
