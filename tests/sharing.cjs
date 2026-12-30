// Start tests/server.cjs on 8080. Pair through the disposable Worker.
// Capture only generated pictures. Real Edge WebRTC transports and decodes the video.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const base='http://127.0.0.1:8080'
const lan=process.env.JEEROVAN_LAN_ORIGIN
const screen='/screen-sharing/'
const camera='/remote-camera/'
const press=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const video=page=>page.locator('.broadcast:visible video:visible')
async function open(page,path){
  await page.locator('.back').click()
  await page.locator('.choice[href="'+path+'"]').click()
}
async function pair(a,b){
  await a.goto(base+screen)
  await press(a,'Create invitation')
  const link=await a.locator('.invite-link:visible').inputValue()
  if(lan){
    await b.goto(lan+screen)
    await b.getByLabel('Invitation code').fill(await a.locator('.invite-code:visible').innerText())
  }else await b.goto(link)
  await press(b,'Join')
  const digits=p=>p.locator('.digits:visible').innerText({timeout:35000})
  assert.equal(await digits(a),await digits(b))
  await press(a,'Codes match')
  assert.equal(await button(a,'Share screen').isVisible(),false)
  await press(b,'Codes match')
  await button(a,'Share screen').waitFor()
}
async function frame(page,color){
  await page.waitForFunction(expected=>{
    const el=document.querySelector('section:not([hidden]) .broadcast video')
    if(!el||el.hidden||el.readyState<2) return false
    const c=document.createElement('canvas'),ctx=c.getContext('2d')
    ctx.drawImage(el,0,0,10,10)
    const rgb=ctx.getImageData(2,2,1,1).data
    return rgb[expected]>170&&rgb[(expected+1)%3]<90
  },color)
}
function fakeCapture(){
  const Native=RTCPeerConnection
  window.pcs=[]
  window.RTCPeerConnection=class extends Native{
    constructor(...args){super(...args);window.pcs.push(this)}
  }
  window.calls=[]
  window.tracks=[]
  window.color='red'
  async function capture(type,options){
    calls.push({type,options})
    if(window.deny) throw new DOMException('denied','NotAllowedError')
    if(window.delay) await new Promise(resolve=>{window.grant=resolve})
    const c=document.createElement('canvas')
    c.width=640;c.height=360
    const ctx=c.getContext('2d')
    const stream=c.captureStream(15)
    const track=stream.getVideoTracks()[0]
    if(type==='camera'&&window.inputs){
      track.getSettings=()=>({deviceId:options.video.deviceId?.exact||window.inputs[0]})
    }
    tracks.push(track)
    function draw(){
      if(track.readyState==='ended') return
      ctx.fillStyle=window.color
      ctx.fillRect(0,0,640,360)
      ctx.fillStyle='white'
      ctx.fillRect(400+Date.now()%120,90,40,40)
      setTimeout(draw,65)
    }
    draw()
    return stream
  }
  navigator.mediaDevices.getDisplayMedia=opts=>capture('display',opts)
  navigator.mediaDevices.getUserMedia=opts=>capture('camera',opts)
  navigator.mediaDevices.enumerateDevices=async()=>window.inputs?.map(deviceId=>({kind:'videoinput',deviceId}))||[]
}
async function stopped(page){
  // Edge can retain an ended track on a sender after the whole connection closes.
  await page.waitForFunction(()=>tracks.every(t=>t.readyState==='ended')&&
    pcs[0].getSenders().every(s=>!s.track||(pcs[0].connectionState==='closed'&&s.track.readyState==='ended')))
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.broadcast video')].every(el=>!el.srcObject)))
  assert.equal(await video(page).count(),0)
}
async function run(browser){
  const errors=[],sockets=[]
  async function device(width){
    const page=await browser.newPage({viewport:{width,height:850}})
    page.setDefaultTimeout(13000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',ws=>sockets.push(ws))
    if(!lan||width===1100) await page.addInitScript(fakeCapture)
    return page
  }
  const a=await device(1100),b=await device(350)
  await pair(a,b)
  for(const page of [a,b]) assert.deepEqual(await page.evaluate(()=>window.calls||[]),[])
  await a.evaluate(()=>{window.deny=true})
  await press(a,'Share screen')
  await a.getByText(/cancelled or blocked/).waitFor()
  await a.evaluate(()=>{window.deny=false})
  await press(a,'Share screen')
  await button(b,'View screen').waitFor()
  assert.equal(await a.evaluate(()=>pcs[0].getSenders().some(s=>s.track)),false)
  assert.equal(await a.evaluate(()=>calls[1].options.audio),false)
  await press(b,'Decline')
  await stopped(a)
  await press(a,'Share screen')
  await press(b,'View screen')
  await frame(b,0)
  // A browser may pause inline video when the viewer backgrounds the tab.
  await video(b).evaluate(el=>el.pause())
  await press(b,'Play video')
  assert.equal(await video(b).evaluate(el=>el.paused),false)
  await a.evaluate(()=>{window.color='blue'})
  await frame(b,2)
  assert.deepEqual(await b.evaluate(()=>window.calls||[]),[])
  assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await press(a,'Pause')
  await b.getByText(/Sharing paused/).waitFor()
  assert.equal(await a.evaluate(()=>tracks.at(-1).enabled),false)
  await press(a,'Resume')
  await frame(b,2)
  await press(b,'Stop viewing')
  await stopped(a)
  console.log('Screen approval, decline, live frames, pause, resume and viewer stop passed')
  if(lan){
    await open(a,camera)
    await open(b,camera)
    await press(a,'Preview camera')
    await press(a,'Share camera')
    await press(b,'View camera')
    await frame(b,2)
    await press(a,'Stop sharing')
    await stopped(a)
    assert.equal(sockets.length,2)
    assert.deepEqual(errors,[])
    console.log('Localhost screen and camera to Wi-Fi viewer passed')
    return
  }
  await press(b,'Share screen')
  await press(a,'View screen')
  await frame(a,0)
  await b.evaluate(()=>{const t=tracks.at(-1);t.stop();t.dispatchEvent(new Event('ended'))})
  await button(a,'Share screen').waitFor()
  await stopped(b)
  await a.evaluate(()=>{window.delay=true})
  await press(a,'Share screen')
  await a.waitForFunction(()=>!!window.grant)
  await open(a,'/shared-clipboard/')
  await a.evaluate(()=>window.grant())
  await a.waitForFunction(()=>tracks.length===3)
  await stopped(a)
  await open(b,'/shared-clipboard/')
  await a.locator('.clipboard textarea').fill('same connection')
  await b.waitForFunction(()=>document.querySelector('.clipboard textarea').value==='same connection')
  console.log('Reverse sharing, browser stop, late permission and connection reuse passed')
  await a.evaluate(()=>{navigator.mediaDevices.getUserMedia=undefined})
  await open(b,camera)
  assert.ok(await button(b,'Preview camera').isDisabled())
  await open(a,camera)
  await a.getByText(/This browser can watch/).waitFor()
  await press(b,'Preview camera')
  await frame(b,0)
  assert.equal(await video(a).count(),0)
  assert.equal(await button(a,'View camera').isVisible(),false)
  assert.equal(await b.evaluate(()=>pcs[0].getSenders().some(s=>s.track)),false)
  await press(b,'Switch camera')
  await b.waitForFunction(()=>calls.filter(c=>c.type==='camera').length===2)
  assert.deepEqual(await b.evaluate(()=>calls.filter(c=>c.type==='camera').map(({options})=>[options.audio,options.video.facingMode.ideal])),[[false,'environment'],[false,'user']])
  assert.equal(await b.evaluate(()=>tracks.at(-2).readyState),'ended')
  await press(b,'Share camera')
  await press(a,'View camera')
  await frame(a,0)
  const [download]=await Promise.all([a.waitForEvent('download'),press(a,'Save snapshot')])
  assert.ok(download.suggestedFilename().endsWith('.png'))
  const png=await fs.readFile(await download.path())
  assert.equal(png.toString('ascii',1,4),'PNG')
  assert.ok(png.readUInt32BE(16)>0&&png.readUInt32BE(20)>0)
  await open(b,'/file-transfer/')
  await stopped(b)
  await a.locator('.broadcast [role=status]').filter({hasText:'Open Remote Camera'}).waitFor()
  assert.equal(await video(a).count(),0)
  console.log('Private camera preview, lens switch, video-only sharing, viewer-only browser, snapshot and navigation cleanup passed')
  await open(b,camera)
  await b.evaluate(()=>{window.inputs=['only']})
  await press(b,'Preview camera')
  await frame(b,0)
  assert.equal(await button(b,'Switch camera').isVisible(),false)
  await press(b,'Close camera')
  await stopped(b)
  await b.evaluate(()=>{window.inputs=['built-in','external']})
  await press(b,'Preview camera')
  await frame(b,0)
  await press(b,'Switch camera')
  await frame(b,0)
  assert.equal(await b.evaluate(()=>calls.at(-1).options.video.deviceId.exact),'external')
  await press(b,'Share camera')
  await press(a,'View camera')
  await frame(a,0)
  assert.equal(sockets.length,2)
  assert.ok(sockets.every(ws=>ws.isClosed()))
  for(const page of [a,b]) assert.equal(await page.evaluate(()=>pcs.length),1)
  await press(a,'Disconnect')
  await b.locator('.pair-status').getByText(/Connection lost/).waitFor({timeout:20000})
  await stopped(b)
  console.log('Single-camera controls, switching external cameras and disconnect cleanup passed')
  assert.deepEqual(errors,[])
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge'})
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
