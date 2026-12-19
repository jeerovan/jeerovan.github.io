// Browser-only integration tests. No external calls or real customer details.
const {chromium}=require('playwright-core')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const server=require('./server.cjs')
const dir=path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:1300,height:970},hasTouch:true})
  const errors=[]
  page.setDefaultTimeout(7000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  let cancelNext=false
  page.on('dialog',d=>{
    if (!cancelNext) return d.accept()
    cancelNext=false
    return d.dismiss()
  })
  page.on('request',r=>{
    if (r.url().startsWith('http') && (!r.url().startsWith(base+'/') || r.method()!=='GET')) errors.push(r.url())
  })
  const snap=name=>page.screenshot({path:path.join(dir,name+'.png')})
  const key=k=>'.billing [data-key="'+k+'"]'
  const button=k=>'.billing [data-act="'+k+'"]'
  const act=k=>page.click(button(k))
  const set=(k,v)=>page.fill(key(k),v)
  const choose=(k,v)=>page.selectOption(key(k),v)
  const show=async title=>{
    const summary=page.locator('#bill-form > details > summary').filter({hasText:title})
    if (!await summary.evaluate(node=>node.parentElement.open)) await summary.click()
  }
  const download=async k=>{
    const [d]=await Promise.all([page.waitForEvent('download'),act(k)])
    const target=path.join(dir,d.suggestedFilename())
    await d.saveAs(target)
    return fs.readFileSync(target)
  }
  const upload=async(k,buffer,name='doc.jeerobill')=>page.setInputFiles('.billing [data-file='+k+']',{buffer,name,mimeType:'application/octet-stream'})
  const loadPdf=(data,qr=false)=>page.evaluate(async({data,qr})=>{
    const base='/assets/vendor/pdfjs-6.5.438/'
    const lib=await import(base+'pdf.min.mjs')
    lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs'
    const task=lib.getDocument({data:Uint8Array.from(atob(data),s=>s.charCodeAt(0)),standardFontDataUrl:location.origin+base+'standard_fonts/',useWasm:false})
    const pdf=await task.promise
    let text='',code='',image
    for(let i=1;i<=pdf.numPages;i++) {
      const p=await pdf.getPage(i)
      text+=(await p.getTextContent()).items.map(s=>s.str).join(' ')
      if (i!==1) continue
      const canvas=document.createElement('canvas')
      const viewport=p.getViewport({scale:2})
      canvas.width=viewport.width
      canvas.height=viewport.height
      await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise
      image=canvas.toDataURL().split(',')[1]
      if (qr) {
        const {scan}=await import('/assets/js/qr/reader.js')
        code=await scan(canvas,new AbortController().signal)
      }
    }
    const count=pdf.numPages
    await task.destroy()
    return {count,text,code,image}
  },{data:data.toString('base64'),qr})
  await page.goto(base+'/')
  await page.click('.choice[href="/invoice-generator/"]')
  await act('pdf')
  await page.waitForSelector('#bill-status[data-kind=error]')
  await choose('kind','quote')
  await set('seller','Cedar Design Co.')
  await set('sellerInfo','16 Station Road, Pune\nhello@example.com')
  await set('buyer','West Avenue Books')
  await set('buyerInfo','43 Oak Street, Mumbai')
  await set('description','Illustration and cover design')
  await set('qty','2')
  await set('price','1500')
  await show('Taxes')
  await choose('tax','split')
  await page.fill('#bill-taxes [data-key=rate]','18')
  await page.fill('#bill-form > details > .bill-fields [data-key=discount]','10')
  await show('Payment')
  await choose('qr','UPI')
  await set('vpa','demo@example')
  await page.waitForSelector(button('pdf')+':enabled')
  assert.match(await page.textContent('.bill-balance'),/3,186.00/)
  await page.evaluate(()=>scrollTo(0,0))
  await snap('quote')
  const quote=await download('save')
  assert.equal(JSON.parse(quote).document.kind,'quote')
  await act('convert')
  assert.equal(await page.inputValue(key('kind')),'invoice')
  await set('paid','1186')
  await page.waitForSelector(button('pdf')+':enabled')
  assert.match(await page.textContent('.bill-balance'),/2,000.00/)
  const result=await loadPdf(await download('pdf'),true)
  fs.writeFileSync(path.join(dir,'pdf-render.png'),Buffer.from(result.image,'base64'))
  assert.equal(result.count,1)
  assert.match(result.text,/Cedar Design/)
  assert.match(result.text,/CGST/)
  assert.match(result.text,/SGST/)
  assert.match(result.code,/am=2000\.00/)
  assert.match(result.code,/pa=demo@example/)
  const png=await download('png')
  assert.equal(png.readUInt32BE(0),0x89504e47)
  assert.match((await download('csv')).toString(),/Illustration/)
  assert.equal(await page.evaluate(()=>localStorage.length),0)
  const saved=await download('save')
  await act('convert')
  assert.equal(await page.inputValue(key('kind')),'receipt')
  assert.match(await page.textContent('.bill-balance'),/1,186.00/)
  assert(await page.isHidden(key('paid')))
  const receipt=await loadPdf(await download('pdf'))
  assert.match(receipt.text,/Payment toward/)
  assert(!receipt.text.includes('demo@example'))
  console.log('Quote to invoice to partial receipt, split tax, QR scan from PDF, PNG and CSV passed.')
  await upload('open',saved)
  await page.waitForFunction(()=>document.querySelector('.billing [data-key=kind]').value==='invoice')
  await act('library')
  await act('remember')
  const backup=await download('backup')
  await act('erase')
  assert.equal(await page.locator('.bill-record').count(),0)
  await upload('restore',backup)
  await page.waitForSelector('.bill-record')
  await act('duplicate')
  assert.notEqual(await page.inputValue(key('number')),JSON.parse(saved).document.number)
  await act('new')
  await page.selectOption('[data-reuse=seller]',{index:1})
  assert.equal(await page.inputValue(key('seller')),'Cedar Design Co.')
  await page.selectOption('[data-reuse=buyer]',{index:1})
  await page.selectOption('[data-reuse=item]',{index:1})
  assert.equal(await page.locator('.bill-item').count(),1,'Reuse should fill the untouched first item')
  assert.equal(await page.inputValue(key('price')),'1500')
  await set('qty','3')
  await page.selectOption('[data-reuse=item]',{index:1})
  assert.equal(await page.locator('.bill-item').count(),2)
  assert.equal(await page.locator(key('qty')).first().inputValue(),'3')
  await set('paid','100')
  const original=await page.inputValue(key('number'))
  cancelNext=true
  await act('duplicate')
  assert(!cancelNext,'Duplicating a modified draft should warn before clearing payment information')
  assert.equal(await page.inputValue(key('number')),original)
  assert.equal(await page.inputValue(key('paid')),'100')
  assert.match((await download('csv')).toString(),/Illustration/)
  const bad=JSON.parse(saved)
  bad.document.logo='https://example.com/bad.png'
  await upload('open',Buffer.from(JSON.stringify(bad)))
  await page.waitForSelector('#bill-status[data-kind=error]')
  assert.equal(await page.inputValue(key('seller')),'Cedar Design Co.')
  console.log('Editable files, library backup and restore, reusable profile and invalid input passed.')
  const long=JSON.parse(saved)
  long.document.qr='None'
  long.document.items=Array.from({length:62},(_,i)=>({...long.document.items[0],description:'Project '+(i+1)+' · '+('line details '.repeat(6))}))
  long.document.notes='End of document'
  await upload('open',Buffer.from(JSON.stringify(long)))
  await page.waitForSelector('.bill-pages:visible')
  await act('next')
  assert.match(await page.textContent('.bill-pages span'),/^Page 2/)
  const doc=await loadPdf(await download('pdf'))
  assert(doc.count>3)
  assert.match(doc.text,/Project 62/)
  assert.match(doc.text,/End of document/)
  assert.equal((await download('png')).readUInt32BE(0),0x504b0304)
  await page.evaluate(()=>{window.print=()=>window.printed=document.querySelectorAll('#print-pages canvas').length})
  await act('print')
  assert.equal(await page.evaluate(()=>window.printed),doc.count)
  console.log('Pagination, ZIP and print passed on '+doc.count+' pages.')
  const other=JSON.parse(saved)
  other.document.number='PO-079'
  other.document.kind='purchase'
  other.document.reference='Original 54'
  other.document.bank='Private bank details'
  other.document.items[0].description='=2+2'
  await upload('open',Buffer.from(JSON.stringify(other)))
  await page.waitForFunction(()=>document.querySelector('.billing [data-key=kind]').value==='purchase')
  for (const kind of ['purchase','credit','delivery','proforma']) {
    if (kind!=='purchase') await choose('kind',kind)
    await page.waitForSelector(button('pdf')+':enabled')
    const doc=await loadPdf(await download('pdf'))
    const csv=(await download('csv')).toString()
    assert(csv.includes("'=2+2"))
    if (kind==='delivery') {
      assert(await page.isHidden(key('price')))
      assert(!/1,500|INR|CGST|Tax added/.test(doc.text))
      assert(!csv.includes('1500'))
      assert.match(doc.text,/Received by/)
    }
    if (kind==='credit') assert.match(doc.text,/Credit amount/)
    if (kind==='purchase') assert.match(doc.text,/SUPPLIER/)
    if (kind!=='proforma') assert(!doc.text.includes('Private bank details'))
    else assert(doc.text.includes('Private bank details'))
  }
  await act('zoom')
  await act('larger')
  assert.equal(await page.locator('#bill-zoom canvas').evaluate(c=>c.style.width),'150%')
  await act('close')
  await page.setViewportSize({width:360,height:800})
  await act('zoom')
  assert.equal(await page.locator('#bill-zoom canvas').evaluate(c=>c.style.width),'200%')
  await act('smaller')
  assert.equal(await page.locator('#bill-zoom canvas').evaluate(c=>c.style.width),'150%')
  await act('close')
  await page.setViewportSize({width:1200,height:900})
  await act('convert')
  assert.equal(await page.inputValue(key('kind')),'invoice')
  console.log('Proforma, purchase, credit, unpriced delivery, CSV escaping and preview zoom passed.')
  await upload('open',quote)
  await page.waitForFunction(()=>document.querySelector('.billing [data-key=kind]').value==='quote')
  await page.click('.back')
  await page.click('.choice[href="/signature-maker/"]')
  await page.click('[data-mode=type]')
  await page.fill('#sign-name','Sam')
  await page.waitForSelector('#sign-save:enabled')
  await page.goBack()
  await page.click('.choice[href="/invoice-generator/"]')
  await show('Notes')
  await act('use')
  await page.waitForSelector(button('no-signature'))
  await page.setInputFiles('.billing [data-file=logo]',path.resolve('assets/previews/invoice.png'))
  await page.waitForSelector('#bill-palette button')
  await page.locator('#bill-palette button').first().click()
  await show('Template')
  for(const style of ['Minimal','Creative','Corporate','GST','Thermal']) {
    await choose('template',style)
    await page.waitForSelector(button('pdf')+':enabled')
  }
  const thermal=await loadPdf(await download('pdf'))
  fs.writeFileSync(path.join(dir,'thermal.png'),Buffer.from(thermal.image,'base64'))
  for(const width of [320,360,390,680,768,900,1200]) {
    await page.setViewportSize({width,height:810})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
    if (width===360) {
      await page.evaluate(()=>scrollTo(0,0))
      await snap('phone')
    }
  }
  await act('send')
  await page.waitForURL(base+'/pdf-editor/')
  await page.waitForSelector('#page-view canvas:visible',{timeout:10000})
  assert.deepEqual(errors,[])
  console.log('Logo, signature, presets, responsive layouts and PDF handoff passed.')
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try {await run(browser)} finally {await browser.close();server.close()}
})
