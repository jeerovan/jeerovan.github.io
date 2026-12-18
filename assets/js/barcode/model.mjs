import {csv} from '../shared/table.mjs'

export const formats={CODE128:'Code 128',EAN13:'EAN-13',EAN8:'EAN-8',UPC:'UPC-A'}
export const fields={code:'Barcode',name:'Product',variant:'Variant',price:'Price',sku:'SKU',copies:'Copies'}
const keys=Object.keys(fields)
const lengths={EAN13:13,EAN8:8,UPC:12}
const aliases={code:['code','barcode','value','text','ean','upc','gtin'],name:['product','title','name','productname'],
  variant:['variant','option','size','variation'],price:['price','amount'],sku:['sku','item','itemnumber'],copies:['copies','qty','quantity','count','labels']}
const clean=v=>v.toLowerCase().replace(/[\s_-]/g,'')

export function parseTable(text,separator='auto') {
  if(!text.trim()) throw Error('Paste a list or open a spreadsheet saved as CSV or TSV.')
  const first=text.split(/\r?\n/,1)[0]
  const delimiter=separator==='auto'?(first.includes('\t')?'\t':first.includes(';')?';':','):separator
  const rows=csv(text,delimiter,501)
  if(!rows.length) throw Error('No entries found.')
  const width=Math.max(...rows.map(row=>row.length))
  if(width>50) throw Error('Choose a file with up to 50 columns.')
  const titles=rows[0].map(clean)
  const guessed=Object.fromEntries(keys.map(k=>[k,titles.findIndex(t=>aliases[k].includes(t))]))
  const header=guessed.code>=0 || guessed.sku>=0 && Object.values(guessed).filter(i=>i>=0).length>1
  if(guessed.code<0) guessed.code=guessed.sku>=0?guessed.sku:0
  const mapping=header?guessed:Object.fromEntries(keys.map((k,i)=>[k,i<width?i:-1]))
  return {rows,width,header,mapping}
}

export function tableRows({rows,header,mapping}) {
  return rows.slice(header?1:0).map((row,i)=>({
    ...Object.fromEntries(keys.map(k=>[k,row[mapping[k]] ?? ''])),line:i+(header?2:1)
  }))
}

export function sequence({prefix,start,count,step,copies}) {
  if(!/^\d{1,32}$/.test(start)) throw Error('Enter up to 32 digits for the first number. Leading zeros are kept.')
  if(!Number.isInteger(count) || count<1 || count>500) throw Error('Choose 1 to 500 different numbers.')
  if(!Number.isSafeInteger(step) || step<1 || step>1000000) throw Error('Use a whole-number step from 1 to 1,000,000.')
  return Array.from({length:count},(_,i)=>({
    code:prefix+String(BigInt(start)+BigInt(i*step)).padStart(start.length,'0'),copies,line:i+1
  }))
}

export function checkDigit(body) {
  let total=0
  for(let i=body.length-1,w=3;i>=0;i--,w=4-w) total+=Number(body[i])*w
  return String((10-total%10)%10)
}

export function normalize(code,format) {
  if(!code.trim()) throw Error('Enter a barcode value.')
  if(format==='CODE128') {
    if(!/^[\x20-\x7e]{1,80}$/.test(code)) throw Error('Use up to 80 printable ASCII characters for Code 128.')
    return code
  }
  const n=lengths[format]
  if(!/^[0-9]+$/.test(code) || ![n-1,n].includes(code.length))
    throw Error('Enter '+(n-1)+' digits to calculate the check digit or '+n+' digits to verify it.')
  const body=code.slice(0,n-1),digit=checkDigit(body)
  if(code.length===n && code.at(-1)!==digit) throw Error('Incorrect check digit. Expected '+digit+' for this number.')
  return body+digit
}

// Never pick the first product silently when two rows share an identifier.
export function validate(rows,format) {
  if(rows.length>500) throw Error('Use up to 500 product rows per batch.')
  if(!rows.length) throw Error('Add at least one product row.')
  const groups=new Map(),issues=[]
  for(const row of rows) {
    try {
      const value=normalize(row.code,format)
      const copies=String(row.copies ?? '').trim() || '1'
      if(!/^\d+$/.test(copies) || +copies<1 || +copies>1000) throw Error('Copies must be a whole number from 1 to 1,000.')
      const info=['name','variant','price','sku'].map(k=>(row[k] || '').trim())
      if(info.some(v=>v.length>160 || /[\x00-\x1f]/.test(v))) throw Error('Keep each product field on one line and within 160 characters.')
      const [name,variant,price,sku]=info
      if(!groups.has(value)) groups.set(value,[])
      groups.get(value).push({value,name,variant,price,sku,copies:+copies,line:row.line,added:row.code!==value})
    } catch(e) {issues.push({line:row.line,reason:e.message})}
  }
  const items=[]
  for(const group of groups.values()) {
    if(group.length===1) items.push(group[0])
    else for(const row of group) issues.push({line:row.line,reason:'Duplicate barcode '+row.value+'. Use one row and set Copies, or assign distinct codes.'})
  }
  const count=items.reduce((n,t)=>n+t.copies,0)
  if(count>1000) throw Error('Split this batch into at most 1,000 printed labels.')
  return {items,issues:issues.sort((a,b)=>a.line-b.line),count}
}

// Dimensions are stored in mm independently of the displayed unit.
export const presets={
  a4:{title:'A4 · 24 labels (3 × 8)',paper:'A4',w:63.5,h:33.9,gx:2.5,gy:0,left:7.25,top:12.9},
  a4large:{title:'A4 · 14 labels (2 × 7)',paper:'A4',w:99.1,h:38.1,gx:2.5,gy:0,left:4.65,top:15.15},
  letter:{title:'Letter · 30 labels (3 × 10)',paper:'Letter',w:66.675,h:25.4,gx:3.175,gy:0,left:4.7625,top:12.7},
  letterlarge:{title:'Letter · 10 labels (2 × 5)',paper:'Letter',w:101.6,h:50.8,gx:4.7625,gy:0,left:3.96875,top:12.7},
  roll:{title:'Thermal · 50 × 25 mm',paper:'Roll',w:50,h:25},
  rolllarge:{title:'Thermal · 60 × 40 mm',paper:'Roll',w:60,h:40},
  shipping:{title:'Thermal · 4 × 6 in',paper:'Roll',w:101.6,h:152.4}
}
export const paperSize={A4:[210,297],Letter:[215.9,279.4]}
export const measures=['w','h','gx','gy','left','top','dx','dy']
export const flags=['product','variant','sku','price','digits','guides']
export const defaults={...presets.a4,preset:'a4',unit:'mm',dpi:300,start:1,dx:0,dy:0,
  product:true,variant:true,sku:true,price:true,digits:true,guides:false,font:10,bar:100}

export function layout(cfg,count) {
  const {w,h,paper,dx,dy,dpi,font,bar}=cfg
  if(!measures.every(k=>Number.isFinite(cfg[k])) || w<15 || h<10 || w>210 || h>297)
    throw Error('Use label widths from 15 to 210 mm and heights from 10 to 297 mm.')
  if(![203,300,600].includes(dpi) || !Number.isFinite(font) || font<6 || font>24 ||
    !Number.isFinite(bar) || bar<60 || bar>100) throw Error('Check printer resolution, text size and bar height.')
  if(Math.abs(dx)>10 || Math.abs(dy)>10) throw Error('Keep printer offsets within 10 mm.')
  const roll=paper==='Roll'
  const {left,top,gx,gy}=roll?{left:0,top:0,gx:0,gy:0}:cfg
  if([left,top,gx,gy].some(n=>n<0 || n>300)) throw Error('Margins and gaps must be between 0 and 300 mm.')
  const [pw,ph]=roll?[w,h]:paperSize[paper]
  const cols=Math.floor((pw-left+gx+.00001)/(w+gx)),rows=Math.floor((ph-top+gy+.00001)/(h+gy))
  if(cols<1 || rows<1) throw Error('The label and margins do not fit this paper.')
  const capacity=cols*rows,start=roll?0:cfg.start-1
  if(!Number.isInteger(start) || start<0 || start>=capacity) throw Error('Start at a position from 1 to '+capacity+'.')
  const pages=Math.ceil((start+count)/capacity)
  function slot(n) {
    const index=(start+n)%capacity
    return {x:left+index%cols*(w+gx),y:top+Math.floor(index/cols)*(h+gy),page:Math.floor((start+n)/capacity)}
  }
  return {cols,rows,capacity,pw,ph,pages,slot}
}

export function readTemplate(json) {
  const {version,settings,format}=JSON.parse(json) || {}
  if(version!=='Jeerovan barcode labels 1' || !settings || !Object.hasOwn(formats,format)) throw Error('Choose a saved barcode template.')
  const cfg=Object.fromEntries(Object.keys(defaults).map(k=>[k,settings[k]]))
  if(!['A4','Letter','Roll'].includes(cfg.paper) || !['mm','in'].includes(cfg.unit) ||
    !flags.every(k=>typeof cfg[k]==='boolean')) throw Error('Invalid template settings.')
  layout(cfg,1)
  return {settings:{...cfg,preset:'custom',title:''},format}
}
