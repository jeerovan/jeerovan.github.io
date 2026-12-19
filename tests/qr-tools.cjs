// Run with the same Edge / Playwright setup as words-qr.cjs.
const {chromium} = require('playwright-core')
const {PDFDocument} = require('pdf-lib')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('request',r=>{
    if (new URL(r.url()).origin!==base || r.method()!=='GET') errors.push(new URL(r.url()).origin)
  })
  page.on('pageerror',e=>errors.push(e.message))
  const click = s=>page.click(s)
  const choose = type=>page.selectOption('#qr-type',type)
  const set = (name,value)=>page.fill('#qr-fields [name='+name+']',value)
  const status = '.generator [role=status]'
  const ready = async (ok=true)=>{
    await page.waitForSelector(status+':is([data-kind=success],[data-kind=warning],[data-kind=error])')
    assert.equal(await page.getAttribute(status,'data-kind')!=='error',ok,await page.textContent(status))
    return page.textContent('#qr-data pre')
  }
  async function save(selector,name) {
    const [file] = await Promise.all([page.waitForEvent('download'),click(selector)])
    await file.saveAs(path.join(dir,name))
    return fs.readFileSync(path.join(dir,name))
  }
  async function layout(label,width) {
    await page.setViewportSize({width,height:870})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' '+width)
    await page.screenshot({path:path.join(dir,label+'-'+width+'.png'),fullPage:true})
  }
  await page.goto(base+'/qr-code-generator/')
  const link = 'https://example.org/a?i=2&n=3'
  await set('text',link)
  await click('[data-shape=round]')
  await click('#qr-style details:has(#qr-gradient) summary')
  await click('#qr-join')
  await click('#qr-gradient')
  await click('#qr-round')
  await click('#qr-transparent')
  await click('#qr-style details:last-of-type summary')
  await page.fill('#qr-caption','Scan & visit <shop>')
  await click('#qr-frame')
  await page.fill('#qr-width','1024')
  await page.setInputFiles('[data-art=logo] input','favicon.svg')
  assert.equal(await ready(),link)
  assert(await page.evaluate(()=>{
    const c = document.querySelector('#qr-art canvas')
    return c.width===1024 && c.height>1024 && c.getContext('2d').getImageData(0,0,1,1).data[3]===0
  }))
  await layout('branding',320)
  await layout('branding',1200)
  const svg = await save('#qr-files [download$=svg]','logo.svg')
  assert(svg.toString().includes('Scan &amp; visit &lt;shop&gt;'))
  await save('#qr-files [download$=png]','logo.png')
  await page.locator('#qr-ink').evaluate(el=>{el.value='#ffffff';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await ready(false)
  assert(await page.isHidden('#qr-files'))
  await click('#qr-reset')
  await page.setInputFiles('#qr-scan-file',path.join(dir,'logo.png'))
  assert.equal(await ready(),link)
  await click('.back')
  await click('.choice[href="/qr-code-scanner/"]')
  await page.setInputFiles('#qr-gallery',path.join(dir,'logo.svg'))
  await click('#qr-redesign')
  assert.equal(await ready(),link)
  assert.equal(page.url(),base+'/qr-code-generator/')
  await set('text','https://example.org/')
  await page.setInputFiles('[data-art=photo] input','tests/baseline/converted.jpg')
  await ready()
  await click('#qr-crop summary')
  await page.locator('#qr-zoom').fill('145')
  await page.locator('#qr-x').fill('75')
  await ready()
  await page.setInputFiles('[data-art=logo] input','favicon.svg')
  assert.equal(await ready(),'https://example.org/')
  await click('#qr-reset')
  console.log('Styled SVG and PNG, logo, caption escaping, contrast limits and both redesign routes passed.')
  for (const [type,fields,expected] of [
    ['wifi',{ssid:'Cafe;5',password:'a:b,cd\\e'},'WIFI:T:WPA;S:Cafe\\;5;P:a\\:b\\,cd\\\\e;;'],
    ['contact',{full:'Ada Test',org:'A,B',mobile:'+1 202 555 0100',mail:'test@example.org'},/FN:Ada Test\r\nORG:A\\,B\r\nTEL;TYPE=CELL:\+12025550100/],
    ['whatsapp',{phone:'+1 202 555 0100',body:'Tea & coffee'},'https://wa.me/12025550100?text=Tea%20%26%20coffee'],
    ['review',{url:'https://g.page/r/example/review',business:'Cafe'},'https://g.page/r/example/review'],
    ['email',{mail:'test@example.org',subject:'Hello & tea',body:'a\nb'},'mailto:test@example.org?subject=Hello%20%26%20tea&body=a%0Ab'],
    ['phone',{phone:'+1 202 555 0100'},'tel:+12025550100'],
    ['sms',{phone:'+1 202 555 0100',body:'tea?'},'sms:+12025550100?body=tea%3F'],
    ['location',{place:'A & B'},'https://www.google.com/maps/search/?api=1&query=A%20%26%20B'],
    ['event',{title:'Team, review',start:'2028-07-21T15:00',end:'2028-07-21T16:00'},/BEGIN:VEVENT[\s\S]*SUMMARY:Team\\, review/],
    ['upi',{vpa:'sample@invalid',payee:'Sample Name',amount:'19.5',note:'A & B'},'upi://pay?pa=sample@invalid&pn=Sample%20Name&am=19.50&cu=INR&tn=A%20%26%20B']
  ]) {
    await choose(type)
    for (const [name,value] of Object.entries(fields)) await set(name,value)
    const actual = await ready()
    if (typeof expected==='string') assert.equal(actual,expected,type)
    else assert.match(actual,expected)
    if (type==='wifi') {
      await layout(type,390)
      await page.selectOption('[name=security]','nopass')
      assert.equal(await ready(),'WIFI:T:nopass;S:Cafe\\;5;;')
    }
    if (type==='contact') assert.equal((await save('[download="contact.vcf"]','contact.vcf')).toString(),actual+'\r\n')
    if (type==='event') await layout(type,320)
  }
  assert(await page.isHidden('#qr-style'))
  await set('amount','-3')
  await ready(false)
  await set('amount','')
  await set('vpa','sample@bank&am=53')
  await ready(false)
  console.log('Structured payloads, Wi-Fi escaping, vCard download, UPI syntax and invalid values passed.')
  await choose('batch')
  await page.setInputFiles('#qr-csv',{name:'labels.csv',mimeType:'text/csv',
    buffer:Buffer.from('name,text\r\n"Tea, 1","one, ""value"""\r\nEmpty,\r\nCoffee,Two\r\n')})
  assert.equal(await ready(),'one, "value"')
  const exported = async format=>{
    await click('[data-format='+format+']')
    await page.waitForSelector('#qr-exports p:is([data-kind=success],[data-kind=warning],[data-kind=error])')
    assert(await page.isVisible('#qr-exports a'),await page.textContent('#qr-exports p'))
    return save('#qr-exports a',format+(format==='pdf'?'.pdf':'.zip'))
  }
  for (const format of ['png','svg']) {
    const data = await exported(format)
    assert.equal(data.readUInt16LE(data.length-12),2)
    assert(data.includes('003-Coffee.'+format))
    assert.match(await page.textContent('#qr-exports pre'),/2 · Missing text/)
  }
  assert.equal((await PDFDocument.load(await exported('pdf'))).getPageCount(),1)
  await layout('labels',390)
  await set('list',Array.from({length:7},(_,i)=>'Label '+i).join('\n'))
  await ready()
  await page.selectOption('#qr-layout','6')
  assert.equal((await PDFDocument.load(await exported('pdf'))).getPageCount(),2)
  await click('[data-format=svg]')
  await click('#qr-cancel')
  assert(await page.isHidden('#qr-exports a'))
  await set('list','name,text\n"A,B",bad"')
  await ready(false)
  assert(await page.isHidden('#qr-exports'))
  assert.deepEqual(errors,[])
  console.log('CSV parsing, PNG and SVG ZIPs, failed rows, A4 pagination, cancellation and local requests passed.')
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
