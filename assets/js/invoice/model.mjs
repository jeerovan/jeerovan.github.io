export const kinds={invoice:'Invoice',quote:'Quotation',receipt:'Payment receipt',proforma:'Proforma invoice',
  purchase:'Purchase order',credit:'Credit note',delivery:'Delivery challan'}
export const prefixes={invoice:'INV',quote:'QUO',receipt:'REC',proforma:'PRO',purchase:'PO',credit:'CN',delivery:'DC'}
export function features(kind) {
  return {
    pricing:kind!=='delivery',
    request:['invoice','quote','proforma'].includes(kind),
    conversion:['invoice','quote','proforma'].includes(kind),
    endDate:({invoice:'Due date',quote:'Valid until',proforma:'Valid until',purchase:'Deliver by'})[kind],
    total:({receipt:'Amount received',credit:'Credit amount',purchase:'Order total'})[kind] || 'Total',
    recipient:({receipt:'Received from',credit:'Credit to',purchase:'Supplier',delivery:'Deliver to',quote:'Prepared for'})[kind] || 'Bill to'
  }
}
export const taxes={none:'No tax',split:'CGST + SGST',igst:'IGST',gst:'GST',vat:'VAT',sales:'Sales tax',custom:'Custom'}
export const designs=['Professional','Minimal','Corporate','GST','Creative','Thermal']
export const currencies=['INR','USD','EUR','GBP','AUD','CAD','AED','SAR','SGD','NZD','ZAR','HKD','JPY','CNY','CHF','BRL','MXN','PKR','BDT','LKR','NPR','MYR','IDR','PHP','THB','KRW','NGN','KES','KWD','BHD','OMR','QAR']
export const item=()=>({description:'',qty:'1',unit:'',price:'',discount:'',discountMode:'%',rate:'',code:''})
export function today() {
  const now=new Date()
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function blank(kind='invoice') {
  return {
    kind,number:prefixes[kind]+'-001',date:today(),due:'',reference:'',order:'',currency:'INR',dateStyle:'DD MMM YYYY',
    seller:'',sellerInfo:'',buyer:'',buyerInfo:'',ship:'',sellerTax:'',buyerTax:'',place:'',
    items:[item()],tax:'none',taxName:'',rate:'',pricing:'Exclusive',discountMode:'%',discount:'',shipping:'',extra:'',chargeRate:'',
    round:'Exact',paid:'',method:'',transaction:'',bank:'',qr:'None',vpa:'',link:'',terms:'',notes:'',
    template:'Professional',font:'Sans',accent:'#205448',paper:'A4',words:'Yes',watermark:'',footer:'',logo:'',signature:''
  }
}

const formats=new Map()
function formatFor(currency) {
  if (!formats.has(currency)) {
    const places=new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits
    const number=new Intl.NumberFormat(currency==='INR'?'en-IN':'en-US',{minimumFractionDigits:places,maximumFractionDigits:places})
    formats.set(currency,{places,number})
  }
  return formats.get(currency)
}
export const digits=currency=>formatFor(currency).places
export function money(n,d) {
  const {places,number}=formatFor(d.currency)
  return number.format(n/10**places)
}
export function displayDate(value,style) {
  if (!value) return ''
  const [y,m,d]=value.split('-')
  if (style==='DD/MM/YYYY') return [d,m,y].join('/')
  if (style==='MM/DD/YYYY') return [m,d,y].join('/')
  if (style==='DD MMM YYYY') return [d,'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[+m-1],y].join(' ')
  return value
}

// Parse exact decimal strings. All monetary values use integer currency subunits.
// Round only once per line operation, including proportional discount allocation.
function check(ok,msg) { if (!ok) throw new Error(msg) }
function bounded(n) {
  check(Number.isSafeInteger(n) && Math.abs(n)<1e14,'Amount is too large. Reduce the quantity or rate.')
  return n
}
function decimal(value,places,label) {
  if (!value) return 0
  const [whole,fraction='']=value.split('.')
  check(/^(?:\d+\.?\d*|\.\d+)$/.test(value) && fraction.length<=places,
    label+' must be nonnegative with at most '+places+' decimal places.')
  return bounded(Number(whole+fraction.padEnd(places,'0')))
}
function ratio(value,n,den) {
  const divisor=BigInt(den)
  return bounded(Number((BigInt(value)*BigInt(n)+divisor/2n)/divisor))
}
function rate(text,label) {
  const n=decimal(text,2,label)
  check(n<=10000,label+' cannot exceed 100%.')
  return n
}
function discount(gross,line,places) {
  const cut=line.discountMode==='%' ? ratio(gross,rate(line.discount,'Discount'),10000) : decimal(line.discount,places,'Discount')
  check(cut<=gross,'A discount exceeds the amount it applies to.')
  return cut
}
export function calculate(d) {
  const mode=features(d.kind)
  if (!mode.pricing) {
    const lines=d.items.map((line,i)=>({qty:decimal(line.qty,4,'Quantity for item '+(i+1))}))
    return {lines,rows:[],status:'',total:0,balance:0,paid:0}
  }
  const places=digits(d.currency)
  const taxed=d.tax!=='none',inclusive=taxed && d.pricing==='Inclusive'
  const subtotalLines=d.items.map((l,i)=>{
    const qty=decimal(l.qty,4,'Quantity for item '+(i+1))
    const price=decimal(l.price,Math.max(4,places),'Unit price')
    const gross=ratio(price,qty,10**(8-places))
    const cut=discount(gross,l,places)
    return {gross,cut,net:gross-cut,rate:taxed ? rate(l.rate || d.rate,'Tax rate') : 0}
  })
  const subtotal=bounded(subtotalLines.reduce((sum,l)=>sum+l.net,0))
  const cut=discount(subtotal,d,places)
  const shipping=decimal(d.shipping,places,'Shipping'),extra=decimal(d.extra,places,'Other charges')
  const charges=bounded(shipping+extra)
  let cumulative=0,allocated=0,base=0,tax=0
  const apply=(net,pct)=>{
    const amount=ratio(net,pct,inclusive ? 10000+pct : 10000)
    const taxable=inclusive ? net-amount : net
    base=bounded(base+taxable)
    tax=bounded(tax+amount)
    return {base:taxable,tax:amount,total:taxable+amount}
  }
  const lines=subtotalLines.map(l=>{
    cumulative+=l.net
    const portion=subtotal ? ratio(cut,cumulative,subtotal)-allocated : 0
    allocated+=portion
    return {...l,portion,...apply(l.net-portion,l.rate)}
  })
  const charge=apply(charges,taxed && charges ? rate(d.chargeRate || d.rate,'Charge tax') : 0)
  const before=bounded(base+tax),unit=10**places
  const total=d.round==='Whole' ? bounded(ratio(before,1,unit)*unit) : before
  const paid=d.kind==='invoice' ? decimal(d.paid,places,'Payment') : d.kind==='receipt' ? total : 0
  check(paid<=total,'The payment exceeds the total.')
  const balance=total-paid
  const status=d.kind==='receipt' ? 'Received' : d.kind!=='invoice' ? '' :
    !balance && total ? 'Paid' : d.due && d.due<today() ? 'Overdue' : paid ? 'Partially paid' : 'Unpaid'
  const taxRows=!taxed ? [] : d.tax==='split' ? [['CGST',Math.floor(tax/2)],['SGST',tax-Math.floor(tax/2)]] :
    [[d.tax==='custom' ? d.taxName || 'Tax' : taxes[d.tax],tax]]
  const rows=[[inclusive?'Subtotal incl. tax':'Subtotal',subtotal]]
  if (cut) rows.push(['Discount',-cut])
  if (shipping) rows.push(['Shipping',shipping])
  if (extra) rows.push(['Other charges',extra])
  if (taxed) rows.push(['Before tax',base],...taxRows)
  if (total!==before) rows.push(['Rounding',total-before])
  rows.push([mode.total,total])
  if (d.kind==='invoice' && paid) rows.push(['Paid',paid],['Balance due',balance])
  return {subtotal,cut,lines,base,tax,charge,total,balance,paid,status,rows,places,inclusive}
}
export function validate(d) {
  const mode=features(d.kind)
  check(d.number.trim() && d.date,'Enter the document number and issue date.')
  check(d.seller.trim() && d.buyer.trim(),'Enter both business and recipient names.')
  check(!mode.endDate || !d.due || d.due>=d.date,'The end date cannot be before the issue date.')
  check(!mode.pricing || d.tax!=='custom' || d.taxName.trim(),'Name your custom tax.')
  check(d.kind!=='credit' || d.reference.trim(),'Enter the original invoice number for the credit note.')
  d.items.forEach((line,i)=>{
    check(line.description.trim() && Number(line.qty)>0 && (!mode.pricing || line.price!==''),
      'Enter a description, positive quantity'+(mode.pricing?' and price':'')+' for item '+(i+1)+'.')
  })
}

const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
function spell(n,indian) {
  if (n<20) return small[n]
  if (n<100) return 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')[Math.floor(n/10)]+(n%10 ? '-'+small[n%10] : '')
  const groups=indian ? [[1e7,'crore'],[1e5,'lakh']] : [[1e12,'trillion'],[1e9,'billion'],[1e6,'million']]
  const [size,word]=[...groups,[1000,'thousand'],[100,'hundred']].find(([size])=>n>=size)
  return spell(Math.floor(n/size),indian)+' '+word+(n%size ? ' '+spell(n%size,indian) : '')
}
export function words(total,currency) {
  const unit=10**digits(currency),india=currency==='INR'
  const whole=Math.floor(total/unit),part=total%unit
  const label=india ? (whole===1 ? 'rupee' : 'rupees') : currency
  const fraction=!part ? '' : india ? ' and '+spell(part,true)+(part===1?' paisa':' paise') : ' and '+part+'/'+unit
  return spell(whole,india)+' '+label+fraction+' only'
}
