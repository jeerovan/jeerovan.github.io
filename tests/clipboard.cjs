// Requires tests/server.cjs on :8080 and the disposable Worker.
// For Wi-Fi tests, set JEEROVAN_LAN_ORIGIN to the preview origin.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const lan=process.env.JEEROVAN_LAN_ORIGIN
const base=lan||'http://127.0.0.1:8080'
const clipboard='/shared-clipboard/',transfer='/file-transfer/'
const press=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const field=page=>page.locator('.clipboard textarea')
const matches=(page,value)=>page.waitForFunction(text=>document.querySelector('.clipboard textarea')?.value===text,value)
async function home(page){
  await page.locator('.back').click()
  assert.equal(page.url(),base+'/')
  await page.getByRole('button',{name:'Disconnect'}).waitFor()
  assert.equal(await page.locator('.pair a:visible,.pair nav:visible').count(),0)
  assert.equal(await page.locator('.pair button:visible').count(),1)
}
const open=(page,path)=>page.locator('.choice[href="'+path+'"]').click()
async function run(browser){
  const errors=[],sockets=[]
  async function device(width){
    const page=await browser.newPage({viewport:{width,height:850}})
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',ws=>sockets.push(ws))
    if(!lan) await page.addInitScript(()=>{
      window.copies=[]
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copies.push(value)}})
    })
    return page
  }
  const a=await device(1100),b=await device(350)
  await a.goto(base+clipboard)
  await press(a,'Create invitation')
  const qr=await a.locator('.pair canvas:visible').evaluate(el=>el.toDataURL().split(',')[1])
  await b.goto(base+transfer)
  const [picker]=await Promise.all([b.waitForEvent('filechooser'),press(b,'Choose QR image')])
  await picker.setFiles({name:'join.png',mimeType:'image/png',buffer:Buffer.from(qr,'base64')})
  const digits=page=>page.locator('.digits:visible').innerText({timeout:35000})
  assert.equal(await digits(a),await digits(b))
  await press(a,'Codes match')
  assert.equal(await field(a).isVisible(),false)
  await press(b,'Codes match')
  await field(a).waitFor()
  await b.getByText('Choose files',{exact:true}).waitFor()
  for(const page of [a,b]) assert.equal(await page.locator('.pair-tools:visible').count(),0)
  await Promise.all(sockets.map(ws=>ws.isClosed()?null:ws.waitForEvent('close',{timeout:5000})))
  const sample='  नमस्ते 👋\n<em>Plain text</em>\nhttps://example.org/path?test=1  '
  // Exercise the paste event and browser input without changing the OS clipboard.
  await field(a).evaluate((el,value)=>{
    const data=new DataTransfer()
    data.setData('text/plain',value)
    el.focus()
    if(!el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true,bubbles:true}))) throw Error('Text paste blocked')
    el.setRangeText(value)
    el.dispatchEvent(new InputEvent('input',{inputType:'insertFromPaste',bubbles:true}))
  },sample)
  await home(b)
  await open(b,clipboard)
  await matches(b,sample)
  assert.equal(await field(b).count(),1)
  assert.equal(await b.locator('.clipboard :is(.clips,.clip-board a,em,[data-send],[data-choose])').count(),0)
  assert.ok((await field(b).boundingBox()).height>220)
  assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(!lan){
    assert.deepEqual(await b.evaluate(()=>window.copies),[])
    await press(b,'Copy')
    assert.deepEqual(await b.evaluate(()=>window.copies),[sample])
    await b.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Denied')}})
  }
  await press(b,'Copy')
  await b.getByText(/Text selected/).waitFor()
  const url='https://example.org/other'
  await field(b).fill(url)
  await matches(a,url)
  await press(a,'Clear')
  await matches(b,'')
  console.log('Cross-tool QR, automatic two-way Unicode text, links, manual copy and shared clear passed')
  assert.ok(await field(a).evaluate(el=>{
    const data=new DataTransfer()
    data.items.add(new File(['image'],'photo.png',{type:'image/png'}))
    return !el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true,bubbles:true}))
  }))
  const large='x'.repeat(16383)+'🌍'+'界'.repeat(65000)
  await field(a).fill(large)
  await matches(b,large)
  await field(a).fill('x'.repeat(256*1024+1))
  await a.getByText(/too long/i).waitFor()
  assert.equal(await field(b).inputValue(),large)
  await field(a).fill('recovered')
  await matches(b,'recovered')
  await Promise.all([field(a).fill('first'),field(b).fill('second')])
  await a.waitForTimeout(450)
  assert.equal(await field(a).inputValue(),await field(b).inputValue())
  console.log('Image rejection, large text, size limit, recovery and simultaneous edits passed')
  await home(b)
  await open(b,'/image-editor/')
  await field(a).fill('while editing')
  await home(b)
  await open(b,clipboard)
  await matches(b,'while editing')
  await home(a)
  await open(a,transfer)
  await a.locator('.send-files input').setInputFiles({name:'note.txt',mimeType:'text/plain',buffer:Buffer.from('file')})
  await press(a,'Send files')
  await home(b)
  await open(b,transfer)
  await press(b,'Accept')
  await b.locator('.transfer a[download="note.txt"]').waitFor()
  await b.goBack()
  await open(b,clipboard)
  assert.equal(await field(b).inputValue(),'while editing')
  await home(a)
  assert.equal(sockets.length,2)
  await press(a,'Disconnect')
  await b.locator('.pair-status').getByText(/Connection lost/).waitFor({timeout:20000})
  for(const page of [a,b]){
    assert.equal(await field(page).inputValue(),'while editing')
    assert.equal(await field(page).isEditable(),false)
    for(const name of ['copy','clear']) assert.ok(await page.locator('.clip-board [data-'+name+']').isDisabled())
  }
  assert.deepEqual(errors,[])
  console.log('Home, unrelated editor, file approval, history and read-only retention passed')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge'})
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
