// Run with playwright-core. Only the invitation and SDP exchange are local fixtures.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const server=require('./server.cjs')

const press=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const text=page=>page.locator('.clipboard textarea')
const status=page=>page.locator('.pair-status span').textContent()
const waitText=(page,value)=>page.waitForFunction(v=>document.querySelector('.clipboard textarea')?.value===v,value)
const board=page=>page.locator('.drawing canvas')
async function open(page,path){
  await page.locator('.back').click()
  await page.locator('.choice[href="/'+path+'/"]').click()
}
async function draw(page,y){
  const box=await board(page).boundingBox()
  await page.mouse.move(box.x+box.width*.2,box.y+box.height*y)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width*.8,box.y+box.height*y,{steps:4})
  await page.mouse.up()
}
const painted=page=>board(page).evaluate(c=>c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0]<200)

async function run(browser){
  const url='http://127.0.0.1:'+server.address().port+'/shared-clipboard/'
  let host
  const errors=[]
  async function device(){
    const page=await browser.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.routeWebSocket(/.*/,ws=>{
      const send=message=>ws.send(JSON.stringify(message))
      if(ws.url().endsWith('/create')){
        host=ws
        return send({type:'invite',code:'ABCDEFGHJKLM',seconds:120})
      }
      const inviter=host
      inviter.onMessage(data=>ws.send(data))
      ws.onMessage(data=>inviter.send(data))
      send({type:'joined'})
      inviter.send(JSON.stringify({type:'paired'}))
    })
    await page.addInitScript(()=>{
      // Playwright's WebSocket fixture uses URL.parse even in older Chromium.
      URL.parse??=((...args)=>new URL(...args))
      window.RTCPeerConnection=class extends RTCPeerConnection{
        createDataChannel(name,options){
          const channel=super.createDataChannel(name,options)
          if(name==='whiteboard') channel.addEventListener('message',event=>{
            if(event.data.startsWith('[')&&JSON.parse(event.data)[1]==='end') window.receivedStroke=true
          })
          if(name==='media'){
            window.pc=this
            window.control=channel
          }
          return channel
        }
      }
    })
    await page.clock.install()
    await page.goto(url)
    return page
  }
  const a=await device(),b=await device()
  async function pair(){
    await press(a,'Create invitation')
    await a.locator('.invite-code:visible').waitFor()
    await b.getByLabel('Invitation code').fill(await a.locator('.invite-code').innerText())
    await press(b,'Join')
    const digits=p=>p.locator('.digits:visible').innerText({timeout:35000})
    assert.equal(await digits(a),await digits(b))
    await press(a,'Codes match')
    await press(b,'Codes match')
    for(const page of [a,b]) await page.locator('.pair.connected').waitFor()
  }
  await pair()
  await text(a).fill('paired')
  await waitText(b,'paired')
  // A reply can arrive just after the next probe on a slow but working channel.
  await a.evaluate(()=>{
    window.sent=0
    let previous
    const send=control.send.bind(control)
    control.send=data=>{
      if(JSON.parse(data).type!=='pong') return send(data)
      if(previous) send(previous)
      previous=data
      window.sent++
    }
  })
  await b.evaluate(()=>{
    window.replies=0
    control.addEventListener('message',({data})=>{
      if(JSON.parse(data).type==='pong') window.replies++
    })
  })
  for(let n=1;n<=3;n++){
    await b.clock.fastForward(10000)
    await a.waitForFunction(i=>window.sent>=i,n)
    if(n>1) await b.waitForFunction(i=>window.replies>=i-1,n)
  }
  assert.match(await status(b),/Connected directly/)
  // Drop replies in one direction while leaving both transports open.
  await a.evaluate(()=>{
    const send=control.send.bind(control)
    control.send=data=>{if(JSON.parse(data).type!=='pong') send(data)}
  })
  await b.clock.runFor(31000)
  assert.match(await status(b),/Reconnecting/)
  assert.equal(await text(b).isEditable(),false)
  await b.clock.runFor(30000)
  assert.match(await status(b),/Connection lost/)
  for(const page of [a,b]){
    await page.getByRole('button',{name:'Create invitation'}).waitFor()
    assert.equal(await text(page).inputValue(),'paired')
    assert.ok(await text(page).isVisible())
    assert.equal(await text(page).isEditable(),false)
    for(const name of ['Copy','Clear']) assert.ok(await page.getByRole('button',{name,exact:true}).isDisabled())
  }
  await press(a,'Create invitation')
  await press(a,'Cancel')
  assert.equal(await text(a).inputValue(),'paired')
  await pair()
  for(const page of [a,b]){
    assert.equal(await text(page).inputValue(),'')
    assert.ok(await text(page).isEditable())
  }
  await text(b).fill('fresh')
  await waitText(a,'fresh')
  await open(a,'shared-whiteboard')
  await draw(a,.5)
  await b.waitForFunction(()=>window.receivedStroke)
  await press(b,'Disconnect')
  await a.getByRole('button',{name:'Create invitation'}).waitFor()
  await open(b,'shared-whiteboard')
  for(const page of [a,b]){
    assert.ok(await board(page).isVisible())
    assert.ok(await painted(page))
    assert.equal(await page.locator('.drawing-tools :enabled').count(),0)
    for(const name of ['Clear','Undo','Redo']) assert.ok(await page.getByRole('button',{name,exact:true}).isDisabled())
    assert.ok(await page.getByRole('button',{name:'Save PNG'}).isEnabled())
    const image=()=>board(page).evaluate(c=>c.toDataURL())
    const before=await image()
    await draw(page,.25)
    await open(page,'shared-clipboard')
    assert.equal(await text(page).inputValue(),'fresh')
    await open(page,'shared-whiteboard')
    assert.ok(await image()===before)
  }
  await pair()
  for(const page of [a,b]){
    assert.equal(await painted(page),false)
    assert.ok(await page.getByRole('button',{name:'Undo'}).isDisabled())
  }
  await press(a,'Disconnect')
  await b.getByRole('button',{name:'Create invitation'}).waitFor()
  for(const page of [a,b]){
    assert.equal(await board(page).isVisible(),false)
    await open(page,'shared-clipboard')
    assert.equal(await text(page).isVisible(),false)
  }
  assert.deepEqual(errors,[])
  console.log('Heartbeat loss, read-only clipboard and board, cancellation, fresh pairing and empty cleanup passed')
}

;(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch(process.env.JEEROVAN_BROWSER?
    {executablePath:process.env.JEEROVAN_BROWSER}:{channel:'msedge'})
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
