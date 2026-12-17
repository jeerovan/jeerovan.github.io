import {blank,item,features,today,money,calculate,validate} from './model.mjs'
import {view,itemView} from './view.js'
import {layout} from './layout.js'
import {readLibrary,storeLibrary,parse,json,nextNumber,artwork,imageFor,swatches} from './files.js'
import {paint,pdf,png,printBook,csv} from './output.js'
import {message,downloadFile,bytes} from '../shared/controls.js'
import {payload} from '../qr/content.js'
import {generate} from '../qr/art.js'

const defaults={Professional:'#205448',Minimal:'#252c33',Corporate:'#20385f',GST:'#19556b',Creative:'#863947',Thermal:'#151515'}
export function invoiceMaker(root,{getSignature,openPDF}) {
  root.classList.add('billing')
  root.innerHTML=view()
  const $=s=>root.querySelector(s)
  const btn=k=>$('[data-act="'+k+'"]')
  const file=k=>$('[data-file="'+k+'"]')
  const field=k=>$('[data-key="'+k+'"]:not(#bill-items *)')
  const label=k=>field(k).closest('label')
  const list=$('#bill-items'),error=$('#bill-error'),status=$('#bill-status')
  const canvas=$('.bill-stage canvas'),library=$('#bill-library')
  const zoom=$('#bill-zoom'),large=zoom.querySelector('canvas')
  status.onclick=()=>tell('')
  const exports=[...$('.bill-exports').querySelectorAll('button')]
  let records=[],storageFailed=false
  function loadRecords() {
    try { records=readLibrary(); storageFailed=false }
    catch { records=[]; storageFailed=true }
  }
  loadRecords()
  const used=records.map(r=>({number:r.number}))
  let d=blank(),page=0,book,result,dirty=false,request,task,qrCache
  let assets={}
  function tell(text,kind='') {
    message(status,text,kind)
    if (text) {
      status.hidden=false
      clearTimeout(tell.timer)
      if (kind!=='error') tell.timer=setTimeout(()=>status.hidden=true,5500)
    }
  }
  function button(title,fn) {
    const el=document.createElement('button')
    el.textContent=title
    el.onclick=fn
    return el
  }
  function fill(container,record) {
    for(const el of container.querySelectorAll('[data-key]')) el.value=record[el.dataset.key]
  }
  function addRow(line) {
    const row=document.createElement('div')
    row.className='bill-item'
    row.innerHTML=itemView()
    fill(row,line)
    row.querySelector('details').open=!!line.discount
    list.append(row)
    return row
  }
  function refresh() {
    list.replaceChildren()
    fill($('#bill-form'),d)
    d.items.forEach(addRow)
    const palette=$('#bill-palette')
    palette.replaceChildren()
    if (assets.logo) {
      palette.append('Use a logo color')
      for(const color of swatches(assets.logo)) {
        const b=button('',()=>{
          field('accent').value=d.accent=color.toLowerCase()
          changed()
        })
        b.setAttribute('aria-label','Use '+color)
        b.style.background=color
        palette.append(b)
      }
    }
    page=0
    update()
  }
  function numbering(kind) {return nextNumber(kind,[...used,...records])}
  function remember() {
    used.push({number:d.number})
  }
  function create(kind,source) {
    const next=blank(kind)
    Object.assign(next,source,{kind,number:numbering(kind),date:today(),due:'',paid:'',transaction:'',method:''})
    return next
  }
  function sync() {
    const mode=features(d.kind)
    const invoice=d.kind==='invoice',receipt=d.kind==='receipt',taxed=mode.pricing && d.tax!=='none'
    const india=['split','igst','gst'].includes(d.tax)
    const show=(k,on)=>label(k).hidden=!on
    btn('convert').hidden=!mode.conversion
    btn('convert').textContent=invoice?'Create receipt':'Convert to invoice'
    show('due',!!mode.endDate)
    label('due').firstChild.nodeValue=mode.endDate || 'Due date'
    label('buyer').firstChild.nodeValue=d.kind==='purchase'?'Supplier name':'Customer name'
    label('buyerInfo').firstChild.nodeValue=d.kind==='purchase'?'Supplier address and contact':'Customer address and contact'
    label('buyerTax').firstChild.nodeValue=(d.kind==='purchase'?'Supplier':'Customer')+(india?' GSTIN':' tax ID')
    label('reference').firstChild.nodeValue=d.kind==='credit'?'Original invoice number':'Reference'
    label('notes').firstChild.nodeValue=d.kind==='credit'?'Reason for credit':'Notes'
    show('order',d.kind!=='purchase')
    show('ship',!receipt && d.kind!=='credit')
    show('terms',!receipt)
    for (const k of ['bank','qr']) show(k,mode.request)
    for (const k of ['currency','words']) show(k,mode.pricing)
    field('tax').closest('details').hidden=!mode.pricing
    field('paid').closest('details').hidden=!mode.request && !receipt
    $('.bill-sub').hidden=!mode.pricing
    show('paid',invoice)
    for (const k of ['method','transaction']) show(k,receipt || invoice && Number(d.paid)>0)
    $('#bill-taxes').hidden=!taxed
    $('#bill-split').hidden=d.tax!=='split'
    show('taxName',d.tax==='custom')
    show('place',india)
    show('chargeRate',taxed && (+d.shipping>0 || +d.extra>0))
    label('sellerTax').firstChild.nodeValue=india?'Business GSTIN':'Business tax ID'
    show('vpa',mode.request && d.qr==='UPI')
    show('link',mode.request && d.qr==='Payment link')
    $('#bill-qr-note').hidden=!mode.request || d.qr==='None'
    btn('no-logo').hidden=!d.logo
    btn('no-signature').hidden=!d.signature
    for (const [i,row] of [...list.children].entries()) {
      row.querySelector('[data-index]').textContent='Item '+(i+1)
      row.querySelector('[data-act=remove]').disabled=list.children.length===1
      row.querySelector('[data-label=rate]').hidden=!taxed
      row.querySelector('[data-label=code]').hidden=mode.pricing && !india
      row.querySelector('[data-label=rate]').parentElement.hidden=mode.pricing && !taxed
      row.querySelector('[data-label=price]').hidden=row.querySelector('details').hidden=!mode.pricing
      row.querySelector('[data-amount]').parentElement.hidden=!mode.pricing
    }
  }
  function preview() {
    if (!book) return
    const n=book.pages.length
    page=Math.max(0,Math.min(page,n-1))
    paint(book,page,2,canvas)
    if (zoom.open) {
      paint(book,page,3,large)
      zoom.querySelector('span').textContent='Page '+(page+1)+' of '+n
      btn('previous').disabled=!page
      btn('following').disabled=page===n-1
      large.parentElement.scrollTop=0
    }
    canvas.hidden=false
    $('.bill-pages').hidden=n===1
    $('.bill-pages span').textContent='Page '+(page+1)+' of '+n
    btn('prev').disabled=!page
    btn('next').disabled=page===n-1
    btn('png').textContent=n>1?'PNG ZIP':'PNG'
  }
  function payment() {
    if (!features(d.kind).request || !result.balance || d.qr==='None') return ''
    if (d.qr==='UPI') {
      if (d.currency!=='INR') throw new Error('UPI needs INR. Change currency or choose another QR option.')
      return payload('upi',{vpa:d.vpa.trim(),payee:d.seller.trim(),amount:(result.balance/100).toFixed(2),note:d.number})
    }
    let url
    try {url=new URL(d.link)} catch {}
    if (url?.protocol!=='https:' || url.username || url.password) throw new Error('Enter a valid HTTPS payment link.')
    return url.href
  }
  async function update() {
    request?.abort()
    request=new AbortController()
    const {signal}=request
    sync()
    book=null
    result=null
    message(error,'')
    for (const b of [...exports,btn('zoom')]) b.disabled=true
    try {
      result=calculate(d)
      const {balance,total,status:state,lines,rows}=result
      const mode=features(d.kind)
      $('#bill-state').textContent=state
      const format=n=>d.currency+' '+money(n,d)
      $('#bill-subtotal').textContent=mode.pricing?format(result.subtotal):''
      $('.bill-balance span').textContent=!mode.pricing?'Items':d.kind==='invoice'?'Balance due':mode.total
      $('.bill-balance strong').textContent=mode.pricing?format(d.kind==='invoice'?balance:total):lines.length
      $('.bill-totals').hidden=!mode.pricing
      $('.bill-totals div').replaceChildren(...rows.map(([key,value])=>{
        const el=document.createElement('div')
        el.className='row spread'
        const amount=document.createElement('strong')
        amount.textContent=format(value)
        el.append(key,amount)
        return el
      }))
      for(const [i,row] of [...list.children].entries()) {
        row.querySelector('[data-amount]').textContent=mode.pricing?format(lines[i].total):''
        row.querySelector('.bill-line-note').textContent=lines[i].tax ? 'Tax '+money(lines[i].tax,d) : 'Line total'
      }
      const text=payment()
      if (text && qrCache?.text!==text) {
        message(error,'Checking QR code…')
        const {canvas}=await generate(text,{shape:'square',ink:'#000000'},signal)
        signal.throwIfAborted()
        qrCache={text,canvas}
        message(error,'')
      }
      book=layout(d,result,{...assets,qr:text && qrCache.canvas})
      preview()
      for (const b of [...exports,btn('zoom')]) b.disabled=false
    } catch(reason) {
      if (signal.aborted) return
      if (!result) {
        $('#bill-subtotal').textContent=$('.bill-balance strong').textContent=$('#bill-state').textContent='—'
        $('.bill-totals').hidden=true
        for (const el of list.querySelectorAll('[data-amount],.bill-line-note')) el.textContent=''
      }
      canvas.hidden=$('.bill-pages').hidden=true
      message(error,reason.message,'error')
    }
  }
  function changed() {
    dirty=true
    tell('')
    update()
  }
  root.oninput=e=>{
    const el=e.target,k=el.dataset.key
    if (!k) return
    const row=el.closest('.bill-item')
    const record=row?d.items[[...list.children].indexOf(row)]:d
    if (k==='kind') {
      if (dirty && !confirm('Switch document type? A new number will be assigned and payment and due date fields will reset.')) {
        el.value=d.kind
        return
      }
      if (dirty) remember()
      d=create(el.value,d)
      refresh()
    } else {
      record[k]=el.value
      if (k==='template') {
        d.accent=field('accent').value=defaults[d.template]
        d.paper=field('paper').value=d.template==='Thermal'?'80 mm':d.paper==='80 mm'?'A4':d.paper
        d.font=field('font').value=d.template==='Minimal'?'Serif':d.template==='Thermal'?'Mono':'Sans'
        if (d.template==='GST' && d.tax==='none') d.tax=field('tax').value='split'
      }
    }
    changed()
  }
  function insert(line) {
    d.items.push(line)
    const el=addRow(line)
    changed()
    el.querySelector('textarea').focus()
  }
  list.onclick=e=>{
    const b=e.target.closest('button')
    if (!b) return
    const row=b.closest('.bill-item'),index=[...list.children].indexOf(row)
    if (b.dataset.act==='clone') return insert({...d.items[index]})
    if (d.items.length===1) return
    d.items.splice(index,1)
    row.remove()
    changed()
  }
  btn('add').onclick=()=>insert(item())
  btn('previous').onclick=btn('prev').onclick=()=>{page--;preview()}
  btn('following').onclick=btn('next').onclick=()=>{page++;preview()}
  btn('zoom').onclick=()=>{
    zoom.showModal()
    const narrow=large.parentElement.clientWidth<500
    large.style.width=narrow && d.paper!=='80 mm' ? '200%' : '100%'
    large.parentElement.scrollLeft=0
    preview()
  }
  btn('larger').onclick=()=>{large.style.width=Math.min(350,parseInt(large.style.width)+50)+'%'}
  btn('smaller').onclick=()=>{large.style.width=Math.max(100,parseInt(large.style.width)-50)+'%'}
  btn('close').onclick=()=>zoom.close()
  zoom.onclose=()=>{large.width=1}
  btn('jump').onclick=()=>$('#bill-preview').scrollIntoView({block:'start'})
  btn('back').onclick=()=>$('#bill-form').scrollIntoView({block:'start'})
  btn('library').onclick=()=>{
    library.hidden=false
    library.open=!library.open
    if (library.open) library.scrollIntoView({block:'nearest'})
  }
  async function run(fn) {
    if (task) return
    const current=task=new AbortController()
    root.inert=true
    tell('')
    try {await fn(current.signal)}
    catch(e) {if (!current.signal.aborted) tell(e.message,'error')}
    finally { if (task===current) {task=null; root.inert=false} }
  }
  async function replace(next,signal,edited=true) {
    const media={}
    for(const k of ['logo','signature']) if (next[k]) media[k]=await imageFor(next[k])
    signal.throwIfAborted()
    d=next
    if (!edited) remember()
    assets=media
    dirty=edited
    qrCache=null
    refresh()
    $('#bill-form').scrollIntoView({block:'start'})
  }
  const discard=()=>!dirty || confirm('Replace the current draft? Save a file first to keep your changes.')
  btn('new').onclick=()=>run(signal=>{
    if (!discard()) return
    remember()
    return replace(create(d.kind),signal,false)
  })
  btn('duplicate').onclick=()=>run(signal=>{
    if (dirty && !confirm('Replace this draft with a copy that resets the document number, dates and payment details? Save the original first to keep it.')) return
    remember()
    return replace(create(d.kind,d),signal)
  })
  btn('convert').onclick=()=>run(signal=>{
    validate(d)
    const c=calculate(d)
    if (d.kind==='invoice' && !c.paid) {
      field('paid').closest('details').open=true
      field('paid').scrollIntoView({block:'center'})
      throw new Error('Enter the amount paid before creating a receipt.')
    }
    if (dirty && !confirm('Convert this draft? Save the original as a file first if you need both versions.')) return
    remember()
    const next=create(d.kind==='invoice'?'receipt':'invoice',d)
    next.reference=d.number
    if (next.kind==='receipt') {
      next.method=d.method
      next.transaction=d.transaction
      next.qr='None'
      next.bank=next.vpa=next.link=next.terms=next.ship=''
      if (c.balance) {
        Object.assign(next,{tax:'none',shipping:'',extra:'',discount:'',round:'Exact',
          items:[{...item(),description:'Payment toward '+d.number,price:(c.paid/10**c.places).toFixed(c.places)}]})
      }
    }
    return replace(next,signal)
  })

  for(const k of ['logo','signature','open','restore']) {
    btn(k).onclick=()=>file(k).click()
    file(k).onchange=e=>{
      const f=e.target.files[0]
      e.target.value=''
      if (!f) return
      run(async signal=>{
        if (k==='logo' || k==='signature') return attach(k,f,signal)
        if (f.size>32000000) throw new Error('Choose an editable billing file under 32 MB.')
        let data
        try {data=JSON.parse(await f.text())} catch {throw new Error('Cannot read this file. Choose a billing file or backup.')}
        signal.throwIfAborted()
        if (k==='open') {
          const next=parse(data)
          if (discard()) await replace(next,signal,false)
        } else {
          const restored=parse(data,true)
          if (confirm('Replace the saved billing library on this device with '+restored.length+' records?')) saveRecords(restored)
        }
      })
    }
  }
  async function attach(key,f,signal) {
    const url=await artwork(f,signal)
    const image=await imageFor(url)
    signal.throwIfAborted()
    assets[key]=image
    d[key]=url
    dirty=true
    refresh()
  }
  btn('use').onclick=()=>run(async signal=>{
    const f=await getSignature()
    if (!f) throw new Error('Create or select a signature in Signature Maker first.')
    await attach('signature',f,signal)
  })
  for(const k of ['logo','signature']) btn('no-'+k).onclick=()=>{
    delete assets[k]
    d[k]=''
    dirty=true
    refresh()
  }
  const stem=()=>d.number.replace(/[^\w.-]/g,'-') || 'document'
  function download(blob,name) {
    downloadFile({blob,name},status)
    if (status.dataset.kind==='error') throw new Error(status.textContent)
    tell('Download started · '+bytes(blob.size),'success')
  }
  btn('save').onclick=()=>run(()=>{
    const blob=json(d)
    if (blob.size>32000000 || d.items.length>4000) throw new Error('Split this draft before saving. It is too large to reopen.')
    download(blob,stem()+'.jeerobill')
    remember()
  })
  for(const b of exports) b.onclick=()=>run(async signal=>{
    validate(d)
    if (!book) throw new Error('Check your document before exporting.')
    const type=b.dataset.act
    if (type==='print') printBook(book)
    else if (type==='csv') download(csv(d,result),stem()+'.csv')
    else {
      tell('Preparing document…')
      const isPNG=type==='png'
      const blob=await (isPNG ? png : pdf)(book,signal)
      signal.throwIfAborted()
      const name=stem()+(isPNG ? book.pages.length===1?'.png':'.zip' : '.pdf')
      if (type==='send') openPDF(new File([blob],name,{type:blob.type}))
      else download(blob,name)
    }
    remember()
  })
  function saveRecords(next) {
    storeLibrary(next)
    records=next
    storageFailed=false
    showRecords()
    tell('Library updated on this device.','success')
  }
  function showRecords() {
    const container=$('#bill-records')
    container.replaceChildren()
    if (storageFailed) container.textContent='Cannot read the saved library. You can still save individual files.'
    else if (!records.length) container.textContent='No saved records yet. Save a document to reuse business, customer and item details.'
    btn('backup').disabled=!records.length
    for (const [index,record] of records.entries()) {
      const row=document.createElement('div')
      row.className='row bill-record'
      const title=document.createElement('span')
      title.textContent=[record.number,record.buyer,record.date].filter(Boolean).join(' · ')
      row.append(title,button('Open',()=>run(signal=>discard() && replace(structuredClone(record),signal,false))),
        button('Delete',()=>run(()=>{if (confirm('Delete this saved copy?')) saveRecords(records.filter((_,i)=>i!==index))})))
      container.append(row)
    }
    for(const select of root.querySelectorAll('[data-reuse]')) {
      const mode=select.dataset.reuse,items=mode==='item'
      const values=new Map()
      for (const r of records) for (const s of items?r.items:[r]) {
        if (items && !s.description.trim()) continue
        const name=items?s.description+' · '+r.currency+' '+s.price:s[mode]
        if (name.trim() && !values.has(name)) values.set(name,{source:s,currency:r.currency})
      }
      select.replaceChildren(new Option('Choose saved details',''),...[...values.keys()].map(name=>new Option(name,name)))
      select.parentElement.hidden=!values.size
      select.onchange=()=>{
        const choice=values.get(select.value)
        select.value=''
        if (!choice) return
        const {source,currency}=choice
        if (items) {
          if (currency!==d.currency) return tell('Choose an item in '+d.currency+'. Prices are not converted.','error')
          // Fill only an untouched row. Keep partial entries, even without a description.
          const empty=Object.entries(item())
          if (empty.every(([k,v])=>d.items.at(-1)[k]===v)) {
            d.items.pop()
            list.lastElementChild.remove()
          }
          return insert({...source,qty:'1'})
        }
        const keys=mode==='seller'?['seller','sellerInfo','sellerTax','logo','signature','template','font','accent','bank','vpa','link','footer']:
          ['buyer','buyerInfo','buyerTax','ship','place']
        const next={...d}
        for (const key of keys) next[key]=source[key]
        run(signal=>replace(next,signal))
      }
    }
  }
  btn('remember').onclick=()=>run(()=>{
    if (!d.number.trim()) throw new Error('Enter a document number before saving.')
    if (d.items.length>4000) throw new Error('Split this draft before saving. It is too large to reopen.')
    if (storageFailed) throw new Error('Storage unavailable. Save a file instead.')
    const rest=records.filter(r=>r.number!==d.number || r.kind!==d.kind)
    if (rest.length!==records.length && !confirm('Overwrite the saved copy of '+d.number+'?')) return
    saveRecords([structuredClone(d),...rest])
    remember()
    dirty=false
  })
  btn('erase').onclick=()=>run(()=>{
    if (confirm('Delete all saved billing data from this browser? The current draft will stay open.')) saveRecords([])
  })
  btn('backup').onclick=()=>download(json(records,true),'billing-backup.json')
  window.addEventListener('storage',()=>{
    loadRecords()
    showRecords()
  })
  d.number=numbering('invoice')
  showRecords()
  refresh()
  return {cancel(){
    if (zoom.open) zoom.close()
    task?.abort()
    task=null
    root.inert=false
    tell('')
  }}
}
