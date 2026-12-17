import {kinds,money,displayDate,words,features} from './model.mjs'

const meter=document.createElement('canvas').getContext('2d')
const ink='#212932',muted='#4a5660'
export function fontCSS({font,size,bold}) {
  return (bold?'bold ':'')+size+'px '+({Sans:'Arial',Serif:'"Times New Roman"',Mono:'"Courier New"'})[font]
}
function wrap(text,style,width) {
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

// Coordinates are printer points. Preview, print, PNG and PDF consume the same pages.
export function layout(d,c,assets) {
  const mode=features(d.kind)
  const roll=d.paper==='80 mm'
  const [w,h]=roll?[227,567]:d.paper==='Letter'?[612,792]:[595,842]
  const margin=roll?11:36,span=w-2*margin,right=w-margin,bottom=h-margin-19
  const size=roll?8:10,step=size+4
  const minimal=d.template==='Minimal',bold=d.template==='Corporate',creative=d.template==='Creative'
  const accent=minimal ? ink : d.accent
  const rgb=accent.match(/\w\w/g).map(n=>parseInt(n,16))
  const dark=rgb.reduce((sum,v,i)=>sum+v*[.299,.587,.114][i],0)<150
  const tone=dark ? accent : ink,contrast=dark?'#ffffff':ink
  const pale='#'+rgb.map(n=>Math.round(234+n*.08).toString(16)).join('')
  const font=d.font,pages=[]
  let commands,y
  const rect=(x,top,width,height,color)=>commands.push({type:'rect',x,y:top,w:width,h:height,color})
  function text(value,x,top,max,options={}) {
    if (!value) return
    const op={type:'text',value:String(value),x,y:top,max,size,font,color:ink,...options}
    meter.font=fontCSS(op)
    op.width=Math.min(max,meter.measureText(op.value).width)
    if (op.end) op.x-=op.width
    commands.push(op)
  }
  function image(name,x,top,bw,bh) {
    const el=assets[name]
    if (!el) return
    const k=Math.min(bw/el.width,bh/el.height)
    commands.push({type:'image',name,x,y:top,w:el.width*k,h:el.height*k})
  }
  function start() {
    if (pages.length>=100) throw new Error('This document exceeds 100 pages. Split it into smaller documents.')
    commands=[]
    pages.push(commands)
    rect(0,0,w,h,'#ffffff')
    if (!minimal) rect(0,0,w,creative?12:5,accent)
    y=margin+(roll ? 5 : 0)
    if (pages.length>1) {
      text(kinds[d.kind]+'  /  '+d.number,margin,y,span*.6,{bold:true,color:tone})
      text(d.seller,right,y,span*.37,{end:true})
      y+=step+8
    }
  }
  function room(height) { if (y+height>bottom) start() }
  const price=n=>money(n,d)
  const date=v=>displayDate(v,d.dateStyle)
  const field=(label,value)=>value ? label+' '+value : ''
  const label={bold:true,color:tone,size:size-1}
  function paragraph(title,value) {
    if (!value) return
    room(step*2+8)
    text(title,margin,y,span,label)
    y+=step
    for (const line of wrap(value,{font,size},span)) {
      room(step)
      text(line,margin,y,span)
      y+=step
    }
    y+=7
  }
  start()
  const logo=assets.logo ? (roll?38:64) : 0
  if (bold) rect(0,0,w,y+(roll?42:60),accent)
  if (creative) rect(margin-5,y-5,span+10,(roll?43:61),pale)
  if (d.template==='GST') rect(margin-7,y,3,roll?32:46,accent)
  if (logo) image('logo',margin,y,logo-6,roll?32:50)
  const headWidth=span-logo
  text(kinds[d.kind],margin+logo,y,headWidth*.64,{size:roll?15:28,bold:!minimal,color:bold?contrast:tone})
  text(d.number,right,y+2,headWidth*.34,{size:roll?9:13,bold:true,end:true,color:bold?contrast:ink})
  y+=roll?21:35
  const dates=[date(d.date),mode.endDate && field(mode.endDate,d.due && date(d.due))].filter(Boolean).join('   /   ')
  text(dates,margin+logo,y,headWidth*.72,{size:size-1,color:bold?contrast:muted})
  text(c.status,right,y,headWidth*.28,{...label,end:true,color:bold?contrast:tone})
  y+=step+(bold?20:12)
  rect(margin,y-5,span,1,accent)
  const taxed=mode.pricing && d.tax!=='none'
  const indian=['split','igst','gst'].includes(d.tax)
  const taxId=taxed ? (indian ? 'GSTIN' : 'Tax ID') : ''
  function party(title,name,info,id) {
    const lines=[{value:title,...label},{value:name || '—',bold:true}]
    for (const s of [info,taxId && field(taxId,id)]) if (s) lines.push({value:s})
    return lines.flatMap(l=>wrap(l.value,{font,size,...l},roll?span:span*.47).map(value=>({...l,value})))
  }
  const left=party('FROM',d.seller,d.sellerInfo,d.sellerTax)
  const other=party(mode.recipient.toUpperCase(),d.buyer,d.buyerInfo,d.buyerTax)
  if (roll) left.push({value:''},...other.splice(0))
  for(let i=0;i<Math.max(left.length,other.length);i++) {
    room(step)
    for(const [j,line] of [left[i],other[i]].entries()) {
      if (line) text(line.value,margin+j*span*.53,y,roll?span:span*.47,line)
    }
    y+=step
  }
  y+=8
  if (!['receipt','credit'].includes(d.kind)) paragraph('SHIP TO',d.ship)
  const refs=[field(d.kind==='credit'?'Original invoice':'Ref.',d.reference),d.kind!=='purchase' && field('PO',d.order),taxed && indian && field('Place of supply',d.place)].filter(Boolean)
  if (refs.length) paragraph('DETAILS',refs.join('   /   '))
  const cols=!mode.pricing ? [.55,.78,1] : taxed ? [.36,.51,.67,.81,1] : [.43,.58,.78,1]
  const titles=mode.pricing ? ['Description','Qty','Rate',...(taxed?['Tax']:[]),d.currency] : ['Description','HSN / SAC','Qty']
  function cells(labels,top,style) {
    const pad=roll?3:6
    for (const [i,v] of labels.entries()) {
      const prev=cols[i-1] || 0
      text(v,i ? margin+span*cols[i]-pad : margin+pad,top,span*(cols[i]-prev)-2*pad,{end:!!i,...style})
    }
  }
  function tableHead() {
    room(step*2+14)
    rect(margin,y,span,step+6,bold || creative ? accent : pale)
    cells(titles,y+4,{bold:true,color:bold || creative ? contrast : tone,size:size-1})
    y+=step+6
  }
  tableHead()
  d.items.forEach((item,i)=>{
    const l=c.lines[i]
    const details=[indian && taxed && field('HSN/SAC',item.code),l.cut && 'Item discount '+price(l.cut),
      l.portion && 'Discount share '+price(l.portion),taxed && 'Base '+price(l.base)+' @ '+l.rate/100+'%'].filter(Boolean)
    const lines=wrap(item.description || 'Item '+(i+1),{font,size},span*cols[0]-(roll?6:12))
    const extra=details.length ? wrap(details.join('   /   '),{font,size:size-1},span-12) : []
    const needed=step*(lines.length+extra.length)+8
    if (y+Math.min(needed,bottom-margin-step*3-32)>bottom) { start();tableHead() }
    y+=4
    const quantity=[item.qty,item.unit].filter(Boolean).join(' ')
    const unitPrice=mode.pricing && (item.price.split('.')[1] || '').length<=c.places ?
      price(Math.round(Number(item.price)*10**c.places)) : item.price
    cells(mode.pricing ? ['',quantity,unitPrice,...(taxed?[price(l.tax)]:[]),price(l.total)] : ['',item.code,quantity],y,{})
    for (const [list,meta] of [[lines,false],[extra,true]]) for (const line of list) {
      if (y+step>bottom) { start();tableHead() }
      text(line,margin+(roll?3:6),y,meta?span-12:span*cols[0]-(roll?6:12),meta ? {size:size-1,color:muted} : {})
      y+=step
    }
    y+=4
    rect(margin,y-1,span,.6,'#d7dadb')
  })
  if (taxed) {
    y+=5
    room(step)
    text((c.inclusive?'Tax included':'Tax added')+(c.charge.tax?'   /   Tax on charges '+price(c.charge.tax):''),margin,y,span,{size:size-1,color:muted})
    y+=step
  }
  const rw=roll?span:span*.55
  const withQR=!!assets.qr
  const block=Math.max(c.rows.length*(step+4)+14,withQR && !roll?124:0)
  room(block)
  y+=9
  const top=y
  for(const [i,[key,value]] of c.rows.entries()) {
    const final=i===c.rows.length-1
    const style=final ? {bold:true,color:contrast} : {}
    if (final) rect(right-rw,y-3,rw,step+5,accent)
    text(key,right-rw+4,y,rw*.47,style)
    text((final?d.currency+' ':'')+price(value),right-4,y,rw*.5,{end:true,...style})
    y+=step+4
  }
  if (withQR) {
    if (roll) room(114)
    const py=roll ? y+4 : top
    image('qr',margin,py,96,96)
    text('Scan to pay',margin,py+97,96,label)
    y=Math.max(y,py+112)
  }
  y+=8
  if (mode.pricing && d.words==='Yes') paragraph('TOTAL IN WORDS',words(c.total,d.currency))
  if (mode.request) {
    paragraph('PAYMENT DETAILS',[d.bank,withQR && (d.qr==='UPI' ? 'UPI ID '+d.vpa : d.link)].filter(Boolean).join('\n'))
  }
  if (d.kind!=='receipt') paragraph('TERMS',d.terms)
  if (c.paid) paragraph('PAYMENT',[d.method,d.transaction].filter(Boolean).join(' / '))
  paragraph(d.kind==='credit'?'REASON FOR CREDIT':'NOTES',d.notes)
  if (!mode.pricing) {
    room(50)
    y+=22
    rect(margin,y,span*.7,.7,ink)
    text('Received by / Date',margin,y+3,span,label)
    y+=step+10
  }
  if (assets.signature) {
    room(65)
    image('signature',margin,y,135,43)
    text('Authorized signature',margin,y+48,145,label)
  }
  pages.forEach((page,i)=>{
    commands=page
    if (d.watermark) text(d.watermark,margin,h*.47,span,{size:roll?26:60,bold:true,color:accent,opacity:.1})
    rect(margin,bottom+4,span,.7,accent)
    text(d.footer || d.seller,margin,bottom+9,span*.75,{size:size-1,color:muted})
    text((i+1)+' / '+pages.length,right,bottom+9,span*.2,{end:true,size:size-1,color:muted})
  })
  return {w,h,pages,assets}
}
