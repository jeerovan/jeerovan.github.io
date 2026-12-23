// Run tests/server.cjs first. Edge supplies test patterns and tones, never physical devices.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const path='/private-video-call/'
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const click=(page,name)=>button(page,name).click()
async function tracks(page,kinds){
  await page.waitForFunction(expected=>pcs[0].getSenders().filter(s=>s.track?.readyState==='live')
    .map(s=>s.track.kind).sort().join()===expected,kinds)
}
async function stopped(page){
  await tracks(page,'')
  await page.waitForFunction(()=>opened.every(t=>t.readyState==='ended')&&
    [...document.querySelectorAll('.call-room video,.call-room audio')].every(el=>!el.srcObject))
}
async function playing(page){
  await page.waitForFunction(async()=>{
    const stats=Array.from((await pcs[0].getStats()).values())
    return ['video','audio'].every(kind=>stats.some(s=>s.type==='inbound-rtp'&&s.kind===kind&&s.bytesReceived>0))&&
      [...document.querySelectorAll('.call-room video,.call-room audio')].every(el=>el.srcObject&&!el.paused&&el.readyState>=2)
  })
}
async function run(browser){
  const sockets=[],errors=[]
  async function device(width){
    const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<500})
    page.setDefaultTimeout(12000)
    page.on('pageerror',error=>errors.push(error.message))
    page.on('websocket',ws=>sockets.push(ws))
    await page.addInitScript(()=>{
      window.pcs=[]
      window.opened=[]
      window.requests=[]
      window.RTCPeerConnection=class extends RTCPeerConnection{
        constructor(...args){super(...args);pcs.push(this)}
      }
      const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia=async options=>{
        requests.push(options)
        if(window.deny) throw new DOMException('Permission denied','NotAllowedError')
        const stream=await capture(options)
        opened.push(...stream.getTracks())
        if(window.delay) await new Promise(resolve=>{window.grant=resolve})
        return stream
      }
    })
    return page
  }
  const a=await device(1100),b=await device(350)
  assert.equal((await a.goto('http://127.0.0.1:8080'+path)).status(),200)
  await click(a,'Create invitation')
  await b.goto(await a.locator('.invite-link:visible').inputValue())
  await click(b,'Join')
  const digits=p=>p.locator('.digits:visible').innerText({timeout:35000})
  assert.equal(await digits(a),await digits(b))
  await click(a,'Codes match')
  await click(b,'Codes match')
  await button(a,'Start call').waitFor()
  for(const p of [a,b]) assert.equal(await p.evaluate(()=>requests.length),0)
  await a.evaluate(()=>{window.delay=true})
  await click(a,'Start call')
  await button(b,'Answer').waitFor()
  await a.waitForFunction(()=>window.grant)
  assert.equal(await b.evaluate(()=>requests.length),0)
  await tracks(a,'')
  await click(b,'Decline')
  await button(a,'Start call').waitFor()
  await a.evaluate(()=>{window.delay=false;window.grant()})
  await stopped(a)
  await click(a,'Camera on')
  await click(a,'Start call')
  await click(b,'Answer')
  await tracks(a,'audio')
  await tracks(b,'audio,video')
  assert.equal(await a.evaluate(()=>requests.at(-1).video),false)
  await click(a,'Camera off')
  for(const p of [a,b]) await playing(p)
  const desktop=await a.locator('.call-remote').boundingBox()
  await a.mouse.move(desktop.x+25,desktop.y+20)
  await a.mouse.down()
  await a.mouse.move(desktop.x-100,desktop.y+85,{steps:4})
  await a.mouse.up()
  assert.ok((await a.locator('.call-remote').boundingBox()).x<desktop.x-80)
  const remote=b.locator('.call-remote')
  const before=await remote.boundingBox()
  const touch=await b.context().newCDPSession(b)
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:before.x+25,y:before.y+20}]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:1,y:820}]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await touch.detach()
  const after=await remote.boundingBox()
  assert.ok(before.x>after.x+40&&before.y<after.y-40)
  await b.setViewportSize({width:320,height:690})
  const tile=await remote.boundingBox(),stage=await b.locator('.call-stage').boundingBox()
  assert.ok(tile.x>=stage.x&&tile.y+tile.height<=stage.y+stage.height+1)
  await click(b,'Swap views')
  assert.ok((await remote.boundingBox()).width>tile.width)
  const floating=b.locator('.call-local')
  const x=(await floating.boundingBox()).x
  await floating.press('ArrowRight')
  assert.ok((await floating.boundingBox()).x>x)
  for(const p of [a,b]) assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await a.waitForFunction(()=>pcs[0].getSenders().find(s=>s.track?.kind==='video').getParameters().encodings[0].maxBitrate>0)
  // Override only the local estimate. The media, connection and sender settings remain real.
  await a.evaluate(()=>{
    const pc=pcs[0],stats=pc.getStats.bind(pc)
    pc.getStats=async()=>{
      const report=new Map(await stats())
      for(const s of report.values()) if(s.type==='candidate-pair') s.availableOutgoingBitrate=92000
      return report
    }
    window.restore=()=>{pc.getStats=stats}
  })
  await a.waitForFunction(()=>pcs[0].getSenders().every(s=>{
    const p=s.getParameters().encodings[0]
    return s.track.kind==='video'?p.maxBitrate===65000&&p.maxFramerate===7:p.maxBitrate===40000&&p.priority==='high'
  }))
  await a.evaluate(()=>window.restore())
  await playing(b)
  await click(a,'Mic on')
  await tracks(a,'video')
  assert.equal(await a.evaluate(()=>opened.filter(t=>t.kind==='audio').at(-1).readyState),'ended')
  await click(a,'Camera on')
  await tracks(a,'')
  assert.ok(await a.locator('.call-quality').isHidden())
  await b.locator('.call-remote video').waitFor({state:'hidden'})
  await click(a,'Mic off')
  await tracks(a,'audio')
  await b.waitForFunction(()=>document.querySelector('.call-room audio').readyState>=2)
  await click(b,'End call')
  for(const p of [a,b]) await stopped(p)
  await a.waitForFunction(()=>pcs[0].getSenders().every(s=>!s.getParameters().encodings[0]?.maxBitrate))
  await b.evaluate(()=>{window.deny=true})
  await click(b,'Start call')
  assert.equal(await b.locator('.call-local.floating').count(),0)
  await click(a,'Answer')
  await b.locator('.call-room [data-kind=error]').waitFor()
  await tracks(b,'')
  await b.evaluate(()=>{window.deny=false})
  await click(b,'Camera off')
  await tracks(b,'video')
  await b.evaluate(()=>{
    const camera=opened.at(-1)
    camera.stop()
    camera.dispatchEvent(new Event('ended'))
  })
  await tracks(b,'')
  await button(b,'Camera off').waitFor()
  await click(b,'Camera off')
  await tracks(b,'video')
  await a.locator('.back').click()
  for(const p of [a,b]) await stopped(p)
  const open=(p,href)=>p.locator('.choice[href="'+href+'"]').click()
  await b.locator('.back').click()
  for(const p of [a,b]) await open(p,'/remote-camera/')
  await click(a,'Preview camera')
  await click(a,'Share camera')
  await click(b,'View camera')
  await tracks(a,'video')
  assert.equal(await a.evaluate(()=>requests.at(-1).audio),false)
  assert.ok(await a.evaluate(()=>pcs[0].getSenders().every(s=>!s.getParameters().encodings[0]?.maxBitrate)))
  await click(a,'Stop sharing')
  for(const p of [a,b]){
    await stopped(p)
    await p.locator('.back').click()
    await open(p,path)
  }
  await click(a,'Start call')
  await click(b,'Answer')
  await button(b,'End call').waitFor()
  await tracks(b,'video')
  await tracks(a,'audio')
  await click(a,'Disconnect')
  for(const p of [a,b]){
    await stopped(p)
    assert.equal(await p.evaluate(()=>pcs.length),1)
  }
  assert.equal(sockets.length,2)
  assert.deepEqual(errors,[])
  console.log('Edge call checks passed for consent, two-way audio/video, dragging, swap, independent controls, recovery and cleanup.')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--mute-audio']})
  try{await run(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
