// Use generated codes and a synthetic video track. Never ask for the machine's camera.
const {chromium} = require('playwright-core')
const QRCode = require('qrcode')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})
const code = async (text,options={})=>({
  name:'screenshot.png',mimeType:'image/png',buffer:await QRCode.toBuffer(text,{width:420,...options})
})

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port
  const url = 'https://example.org/path?from=qr'
  const link = await code(url)
  const errors = []
  const mobile = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  function listen(page) {
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{
      if (new URL(r.url()).origin!==base || r.method()!=='GET') errors.push('Unexpected request')
    })
  }
  listen(mobile)
  await mobile.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}})
  })
  async function capture(name) {
    assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await mobile.screenshot({path:path.join(dir,name+'.png'),fullPage:true})
  }
  await mobile.goto(base+'/')
  await capture('home')
  await mobile.click('.choice[href="/qr-code-scanner/"]')
  for (const width of [320,360,390,768]) {
    await mobile.setViewportSize({width,height:844})
    await capture('qr-'+width)
  }
  await mobile.setViewportSize({width:390,height:844})
  const choose = async (selector,file)=>{
    const [picker] = await Promise.all([mobile.waitForEvent('filechooser'),mobile.click(selector)])
    assert.equal(await picker.element().getAttribute('capture'),null)
    await picker.setFiles(file)
  }
  const contents = '.qr textarea'
  const preview = page=>page.waitForFunction(()=>document.querySelector('.qr video').readyState>=2)
  await choose('.qr [data-pick]',link)
  await mobile.waitForSelector(contents)
  assert.equal(await mobile.inputValue(contents),url)
  assert.equal(await mobile.getAttribute('#qr-open','href'),url)
  assert.equal(mobile.url(),base+'/qr-code-scanner/')
  await capture('result')
  await mobile.click('#qr-copy')
  assert.equal(await mobile.evaluate(()=>window.copied),url)
  await mobile.click('#qr-again')
  const text = 'Café — नमस्ते\n<em>Scan</em>'
  await mobile.evaluate(()=>{
    navigator.mediaDevices.getUserMedia = async options=>{
      window.cameraOptions = options
      throw new DOMException('Denied','NotAllowedError')
    }
  })
  let dialog = false
  mobile.once('filechooser',()=>{dialog=true})
  await mobile.getByRole('button',{name:'Scan',exact:true}).click()
  assert.equal(dialog,false,'Scan opened a file dialog on a touch screen')
  assert.equal(await mobile.evaluate(()=>window.cameraOptions?.video.facingMode.ideal),'environment')
  await mobile.locator('.qr [data-kind=error]').waitFor()
  await mobile.evaluate(()=>{
    navigator.mediaDevices.getUserMedia = async ()=>{
      const frame = document.createElement('canvas')
      const stream = frame.captureStream(15)
      window.touchTrack = stream.getVideoTracks()[0]
      frame.getContext('2d').fillRect(0,0,50,50)
      return stream
    }
  })
  await mobile.click('#qr-camera')
  await preview(mobile)
  await mobile.click('#qr-stop')
  assert.equal(await mobile.evaluate(()=>window.touchTrack.readyState),'ended')
  await mobile.click('#qr-camera')
  await preview(mobile)
  await mobile.evaluate(()=>window.touchTrack.stop())
  await mobile.locator('.qr [data-kind=error]').waitFor()
  assert(await mobile.isVisible('.qr [data-pick]'))
  await mobile.evaluate(()=>Object.defineProperty(navigator,'mediaDevices',{value:undefined}))
  await mobile.click('#qr-camera')
  await mobile.locator('.qr [role=status]').filter({hasText:'HTTPS'}).waitFor()
  assert.equal(dialog,false)
  await choose('.qr [data-pick]',await code(text,{color:{dark:'#ffffff',light:'#000000'}}))
  await mobile.waitForSelector(contents)
  assert.equal(await mobile.inputValue(contents),text)
  assert(await mobile.isHidden('#qr-open'))
  await mobile.click('.back')
  await mobile.goBack()
  await mobile.waitForSelector('.qr .empty')
  assert.equal(await mobile.inputValue(contents),'')
  await choose('.qr [data-pick]','favicon-96x96.png')
  await mobile.locator('.qr [role=status]').filter({hasText:'No QR code'}).waitFor()
  await choose('.qr [data-pick]',await code('javascript:alert(1)'))
  await mobile.waitForSelector(contents)
  assert(await mobile.isHidden('#qr-open'))
  assert.equal(await mobile.locator('#qr-open').count(),0)
  await mobile.click('#qr-again')
  await choose('.qr [data-pick]',{name:'empty.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')})
  await mobile.waitForSelector('.qr [data-kind=error]')
  console.log('Mobile pickers, camera cancellation and interruption, inverted Unicode text, copy, no auto-open, error recovery and history passed.')

  const desktop = await browser.newPage()
  listen(desktop)
  await desktop.goto(base+'/qr-code-scanner/')
  await desktop.evaluate(async data=>{
    const img = new Image()
    img.src = 'data:image/png;base64,'+data
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ccc'
    navigator.mediaDevices.getUserMedia = async options=>{
      if (options.audio!==false) throw new Error('Unexpected audio')
      const stream = canvas.captureStream()
      window.track = stream.getVideoTracks()[0]
      ctx.fillRect(0,0,1280,720)
      window.showCode = ()=>ctx.drawImage(img,430,150)
      return stream
    }
  },link.buffer.toString('base64'))
  await desktop.evaluate(async data=>{
    const img = new Image()
    img.src = 'data:image/png;base64,'+data
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width=3000
    canvas.height=2000
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#ccddee'
    ctx.fillRect(0,0,3000,2000)
    ctx.translate(1700,900)
    ctx.rotate(.2)
    ctx.drawImage(img,0,0)
    const jpg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'))
    const clipboardData=new DataTransfer()
    clipboardData.items.add(new File([jpg],'photo.jpg',{type:'image/jpeg'}))
    document.dispatchEvent(new ClipboardEvent('paste',{clipboardData}))
  },link.buffer.toString('base64'))
  await desktop.waitForSelector(contents)
  assert.equal(await desktop.inputValue(contents),url)
  await desktop.click('#qr-again')
  await desktop.click('#qr-camera')
  await preview(desktop)
  await desktop.evaluate(()=>window.showCode())
  await desktop.waitForSelector(contents)
  assert.equal(await desktop.inputValue(contents),url)
  assert.equal(await desktop.evaluate(()=>window.track.readyState),'ended')
  await desktop.click('#qr-again')
  await desktop.click('#qr-camera')
  await preview(desktop)
  await desktop.click('.back')
  assert.equal(await desktop.evaluate(()=>window.track.readyState),'ended')
  await desktop.click('.choice[href="/qr-code-scanner/"]')
  await desktop.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new Error('Denied')}})
  await desktop.click('#qr-camera')
  await desktop.locator('.qr [role=status]').filter({hasText:'Camera unavailable'}).waitFor()
  assert(await desktop.isVisible('.qr [data-pick]'))
  assert.deepEqual(errors,[])
  console.log('Large rotated JPEG paste, automatic live QR scanning, camera shutdown, permission denial and local-only requests passed.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
