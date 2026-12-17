import {fontCSS} from './layout.js'
import {encode} from '../image/codec.js'
import {zip} from '../favicon/zip.js'
import {kinds,features} from './model.mjs'

function drawText(ctx,op,x,y) {
  ctx.font=fontCSS(op)
  ctx.fillStyle=op.color
  ctx.globalAlpha=op.opacity ?? 1
  ctx.fillText(op.value,x,y+op.size,op.max)
  ctx.globalAlpha=1
}

export function paint(book,index,scale,target=document.createElement('canvas')) {
  target.width=Math.round(book.w*scale)
  target.height=Math.round(book.h*scale)
  const ctx=target.getContext('2d')
  ctx.scale(scale,scale)
  for(const op of book.pages[index]) {
    if (op.type==='text') drawText(ctx,op,op.x,op.y)
    if (op.type==='rect') {
      ctx.fillStyle=op.color
      ctx.fillRect(op.x,op.y,op.w,op.h)
    }
    if (op.type==='image') ctx.drawImage(book.assets[op.name],op.x,op.y,op.w,op.h)
  }
  return target
}

export async function pdf(book,signal) {
  const {PDFDocument,rgb}=await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  const doc=await PDFDocument.create()
  const fonts={},images={}
  const color=hex=>rgb(...hex.match(/\w\w/g).map(s=>parseInt(s,16)/255))
  const embed=async canvas=>doc.embedPng(await (await encode(canvas,'image/png')).arrayBuffer())
  for(const ops of book.pages) {
    signal.throwIfAborted()
    const page=doc.addPage([book.w,book.h])
    for(const op of ops) {
      const x=op.x,top=book.h-op.y
      if (op.type==='rect') {
        page.drawRectangle({x,y:top-op.h,width:op.w,height:op.h,color:color(op.color)})
      } else if (op.type==='image') {
        images[op.name] ||= await embed(book.assets[op.name])
        page.drawImage(images[op.name],{x,y:top-op.h,width:op.w,height:op.h})
      } else {
        const fontName=op.font==='Serif' ? (op.bold?'Times-Bold':'Times-Roman') :
          (op.font==='Sans'?'Helvetica':'Courier')+(op.bold?'-Bold':'')
        const font=fonts[fontName] ||= await doc.embedFont(fontName)
        // Keep text selectable when encodable. Preserve other scripts using browser shaping.
        let natural
        try { natural=font.widthOfTextAtSize(op.value,op.size) } catch { natural=null }
        if (natural!=null && natural<=op.max*1.12) {
          page.drawText(op.value,{x,y:top-op.size,size:op.size*Math.min(1,op.width/(natural || 1)),
            font,color:color(op.color),opacity:op.opacity ?? 1})
        } else {
          const canvas=document.createElement('canvas')
          canvas.width=Math.ceil((op.width+4)*3)
          canvas.height=Math.ceil(op.size*5)
          const ctx=canvas.getContext('2d')
          ctx.scale(3,3)
          drawText(ctx,op,2,op.size*.18)
          page.drawImage(await embed(canvas),{x:x-2,y:top+op.size*.18-canvas.height/3,width:canvas.width/3,height:canvas.height/3})
        }
      }
    }
  }
  return new Blob([await doc.save()],{type:'application/pdf'})
}

export async function png(book,signal) {
  const files={}
  for(let i=0;i<book.pages.length;i++) {
    signal.throwIfAborted()
    const page=paint(book,i,3)
    const blob=await encode(page,'image/png')
    page.width=1
    if (book.pages.length===1) return blob
    files['page-'+String(i+1).padStart(3,'0')+'.png']=new Uint8Array(await blob.arrayBuffer())
  }
  return zip(files)
}

export function printBook(book) {
  const pages=document.createElement('div')
  pages.id='print-pages'
  const style=document.createElement('style')
  style.textContent='@page { size: '+book.w+'pt '+book.h+'pt; margin: 0 }'
  pages.append(style)
  try {
    for(let i=0;i<book.pages.length;i++) pages.append(paint(book,i,Math.min(2,Math.sqrt(50000000/(book.pages.length*book.w*book.h)))))
    document.body.append(pages)
    window.print()
  } finally {pages.remove()}
}

function cell(value) {
  const s=String(value)
  // Keep spreadsheet programs from interpreting free text as a formula.
  const safe=typeof value==='string' && (/^\s*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) ? "'"+s : s
  return '"'+safe.replaceAll('"','""')+'"'
}
export function csv(d,c) {
  const value=n=>(n/10**c.places).toFixed(c.places)
  const mode=features(d.kind)
  const rows=[[kinds[d.kind],d.number,d.date,mode.pricing?d.currency:''],['Business',d.seller],[mode.recipient,d.buyer],
    ['Item','HSN/SAC','Quantity','Unit','Rate','Item discount','Document discount share','Base','Tax %','Tax','Amount']]
  if (!mode.pricing) rows[3]=['Item','HSN/SAC','Quantity','Unit']
  d.items.forEach((item,i)=>{
    if (!mode.pricing) return rows.push([item.description,item.code,item.qty,item.unit])
    const l=c.lines[i]
    rows.push([item.description,['split','igst','gst'].includes(d.tax)?item.code:'',item.qty,item.unit,item.price,value(l.cut),value(l.portion),
      value(l.base),l.rate/100,value(l.tax),value(l.total)])
  })
  rows.push([], ...c.rows.map(([key,n])=>[key,Number(value(n))]))
  return new Blob(['\ufeff',rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
}
