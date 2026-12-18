// Shared printer-point text layout and canvas preview for documents.
const meter=document.createElement('canvas').getContext('2d')
export function fontCSS({font,size,bold}) {
  return (bold?'bold ':'')+size+'px '+({Sans:'Arial',Serif:'"Times New Roman"',Mono:'"Courier New"'})[font]
}

export function wrap(text,style,width) {
  meter.font=fontCSS(style)
  const out=[]
  for(const part of String(text).split('\n')) {
    let line=''
    for(const word of part.split(/\s+/)) {
      const next=(line?line+' ':'')+word
      if (meter.measureText(next).width<=width) { line=next; continue }
      if (line) out.push(line)
      line=''
      for(const c of word) {
        if (line && meter.measureText(line+c).width>width) { out.push(line); line='' }
        line+=c
      }
    }
    out.push(line)
  }
  return out
}

export function drawText(ctx,op,x,y) {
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
