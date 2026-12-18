import {encode} from '../image/codec.js'

const measure=document.createElement('canvas').getContext('2d')
const mmPerInch=25.4
const fontName='Arial, sans-serif'
const hex='#111111'
const escapeXml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const measureText=(value,size,bold)=>{
  measure.font=(bold?'bold ':'')+size+'px '+fontName
  return measure.measureText(value).width
}

// Use whole printer dots for every bar. Keep the white margins inside
// the label even when the sheet has a printer alignment adjustment.
export function label(item,format,cfg,codec) {
  const encoder=new codec[format](item.value,{flat:true})
  if(!encoder.valid()) throw Error('The value cannot be encoded in this format.')
  const bits=encoder.encode().data
  const retail=format!=='CODE128',short=format==='EAN8',upc=format==='UPC'
  const dpmm=cfg.dpi/mmPerInch,px=mm=>Math.round(mm*dpmm)
  const width=px(cfg.w),height=px(cfg.h),padding=px(1)
  if(width*height>12000000) throw Error('Choose a lower resolution for this label size.')
  const safeW=width-2*(padding+px(Math.abs(cfg.dx)))
  const safeH=height-2*(padding+px(Math.abs(cfg.dy)))
  const center=width/2+px(cfg.dx)
  const top=Number(cfg.product && !!item.name) || Number(cfg.price && !!item.price)
  const details=[cfg.variant && item.variant,cfg.sku && item.sku && 'SKU '+item.sku].filter(Boolean).join('  ·  ')
  const font=Math.round(cfg.font*cfg.dpi/72)
  const line=Math.ceil(font*1.18),small=Math.round(font*.84)
  const head=top*line+(details?Math.ceil(small*1.24):0)
  const available=safeH-head
  const quiet=retail?12:10
  const modules=bits.length+2*quiet
  const target=Math.floor(safeW/modules)
  const barUnits=short?55.25:69.25
  const dot=retail?Math.min(target,Math.floor(available/(barUnits+12)),Math.floor(dpmm*.66)):
    Math.min(target,Math.max(2,px(.55)))
  const digits=retail?Math.round(dot*9.7):cfg.digits?Math.round(cfg.dpi*9/72):0
  const foot=digits?Math.ceil(digits*1.22):0
  const barsH=retail?Math.ceil(dot*barUnits):Math.floor((available-foot)*cfg.bar/100)
  if(retail && dot<Math.ceil(.264*dpmm)) throw Error('Retail bars need more room. Use a larger label, hide extra text or reduce the font.')
  if(dot<2 || dot/dpmm<.16) throw Error('Too many characters for this label width. Choose a wider label or a shorter value.')
  if(barsH<px(6) || barsH+foot>available) throw Error('Not enough height for the bars. Increase label height or hide extra text.')
  const x=Math.round(center-bits.length*dot/2)
  const y=Math.round((height-head-barsH-foot)/2)+px(cfg.dy)+head
  const text=[],bars=[],warnings=[]
  function write(value,cx,cy,size,bold=false,limit=safeW) {
    if(!value) return
    const length=measureText(value,size,bold)
    if(length>limit) {
      const scaled=Math.floor(size*limit/length)
      if(scaled<cfg.dpi*5.5/72) throw Error('Text would be too small. Shorten “'+value.slice(0,24)+'” or choose a wider label.')
      size=scaled
      warnings.push('Text scaled to fit.')
    }
    text.push({value,cx,cy,size,bold,width:measureText(value,size,bold)})
  }
  const title=cfg.product?item.name:'',price=cfg.price?item.price:''
  const topY=y-head+line*.43
  if(title && price) {
    const cost=Math.min(safeW*.43,measureText(price,font,true))
    const rest=safeW-cost-px(1.5)
    write(title,center-(safeW-rest)/2,topY,font,true,rest)
    write(price,center+(safeW-cost)/2,topY,font,true,cost)
  } else write(title || price,center,topY,font,true)
  write(details,center,y-small*.78,small)
  for(const match of bits.matchAll(/1+/g)) {
    const start=match.index
    const guard=retail && (start<(upc?10:3) || start>=bits.length-(upc?10:3) || Math.abs(start-(bits.length-1)/2)<=2)
    bars.push({x:x+start*dot,y,w:match[0].length*dot,h:barsH+(guard?5*dot:0)})
  }
  const baseline=y+barsH+foot/2
  if(retail) {
    const middle=short?4:6
    const data=short || upc?item.value:item.value.slice(1)
    if(!short) write(item.value[0],x-6*dot,baseline,digits)
    if(upc) write(item.value.at(-1),x+(bits.length+6)*dot,baseline,digits)
    for(let i=upc?1:0;i<data.length-(upc?1:0);i++) {
      write(data[i],x+(6.5+i*7+(i>=middle?5:0))*dot,baseline,digits)
    }
  } else {
    if(cfg.digits) write(item.value,center,baseline,digits)
    if(dot/dpmm<.25) warnings.push('Narrow bars. Test a printed sample before printing in bulk.')
  }
  return {width,height,bars,text,row:y+Math.floor(barsH/2),dot,value:item.value,format,warnings:[...new Set(warnings)]}
}

export function paintLabel(spec) {
  const canvas=Object.assign(document.createElement('canvas'),{width:spec.width,height:spec.height})
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='white'
  ctx.fillRect(0,0,spec.width,spec.height)
  ctx.fillStyle='#000'
  for(const {x,y,w,h} of spec.bars) ctx.fillRect(x,y,w,h)
  ctx.fillStyle=hex
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for(const {value,cx,cy,size,bold} of spec.text) {
    ctx.font=(bold?'bold ':'')+size+'px '+fontName
    ctx.fillText(value,cx,cy)
  }
  return canvas
}

// Read the rendered pixels with an independent decoder. UPC-A has the
// same bar pattern as EAN-13 with an additional leading zero.
export function verifyRow(ctx,x,y,width,spec,codec) {
  const rgba=ctx.getImageData(x,y,width,1).data
  const bits=new codec.BitArray(width)
  for(let i=0;i<width;i++) if(rgba[4*i]<128) bits.set(i)
  const Reader=spec.format==='CODE128'?codec.Code128Reader:spec.format==='EAN8'?codec.EAN8Reader:codec.EAN13Reader
  let value
  try {value=new Reader().decodeRow(0,bits,null).getText()} catch {}
  const expected=spec.format==='UPC'?'0'+spec.value:spec.value
  if(value!==expected) throw Error('Could not read back the bars. Increase the label width or printer resolution.')
}

export function verifyCanvas(canvas,spec,codec) {
  verifyRow(canvas.getContext('2d'),0,spec.row,spec.width,spec,codec)
}

function svg(spec,cfg) {
  const paths=spec.bars.map(b=>`M${b.x} ${b.y}h${b.w}v${b.h}h-${b.w}Z`).join('')
  const text=spec.text.map(t=>`<text x="${t.cx}" y="${t.cy}" font-size="${t.size}" font-weight="${t.bold?700:400}" textLength="${t.width}" lengthAdjust="spacingAndGlyphs">${escapeXml(t.value)}</text>`).join('')
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${cfg.w}mm" height="${cfg.h}mm" viewBox="0 0 ${spec.width} ${spec.height}"><rect width="100%" height="100%" fill="white"/><path d="${paths}"/><g text-anchor="middle" dominant-baseline="central" font-family="${fontName}" xml:space="preserve">${text}</g></svg>`],{type:'image/svg+xml'})
}

export async function imageFile(spec,cfg,type,codec,signal) {
  const canvas=paintLabel(spec)
  try {
    const blob=type==='svg'?svg(spec,cfg):await encode(canvas,'image/png')
    const img=new Image()
    img.src=URL.createObjectURL(blob)
    try {
      await img.decode()
      signal.throwIfAborted()
      const ctx=canvas.getContext('2d')
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(img,0,0,spec.width,spec.height)
      verifyCanvas(canvas,spec,codec)
      return blob
    } finally {URL.revokeObjectURL(img.src)}
  } finally {canvas.width=0}
}
