// Start tests/server.cjs on port 8080 and wrangler dev on 8787.
// Use --remote to exercise the loopback-only Jeerovan-Dev deployment instead.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const url='http://127.0.0.1:8080/file-transfer/'
const remote=process.argv.includes('--remote')

async function run(browser){
  const errors=[],sockets=[]
  async function device(width){
    const page=await browser.newPage({viewport:{width,height:840}})
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',ws=>sockets.push(ws))
    if(!remote) await page.route('**/connect/session.js',async route=>{
      const body=await fs.readFile(path.resolve('assets/js/connect/session.js'),'utf8')
      await route.fulfill({contentType:'text/javascript',body:body.replace('wss://jeerovan-dev.tojeevansingh.workers.dev','ws://127.0.0.1:8787')})
    })
    return page
  }
  const host=await device(980),guest=await device(360)
  const press=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  await host.clock.install()
  await host.addInitScript(()=>{
    window.RTCPeerConnection=class extends RTCPeerConnection{
      createDataChannel(...args){
        const channel=super.createDataChannel(...args)
        if(channel.label==='media'){
          window.peer=this
          window.control=channel
        }
        return channel
      }
    }
  })
  await host.goto(url)
  await press(host,'Create invitation')
  const link=await host.locator('.transfer .invite-link:visible').inputValue()
  assert.ok(link.startsWith(url+'#join='))
  await host.addScriptTag({url:'/assets/vendor/jsqr-1.4.0/jsQR.js'})
  const scanned=await host.locator('.transfer canvas').evaluate(canvas=>{
    const {width,height}=canvas
    return window.jsQR(canvas.getContext('2d').getImageData(0,0,width,height).data,width,height)?.data
  })
  assert.equal(scanned,link)
  assert.equal(sockets.length,1)
  await guest.goto(link)
  await guest.getByText(/Invitation received/).waitFor()
  assert.equal(guest.url(),url)
  assert.equal(sockets.length,1)
  await guest.goto(url)
  const scan=guest.getByRole('button',{name:'Scan QR code',exact:true})
  await scan.waitFor()
  const image=await host.locator('.transfer canvas').evaluate(el=>el.toDataURL())
  const file={name:'invitation.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')}
  async function read(button,photo,camera){
    const [picker]=await Promise.all([guest.waitForEvent('filechooser'),button.click()])
    assert.equal(await picker.element().getAttribute('capture'),camera?'environment':null)
    await picker.setFiles(photo)
  }
  const choose=guest.getByRole('button',{name:'Choose QR image',exact:true})
  await read(choose,{...file,buffer:Buffer.from('not an image')},false)
  await guest.locator('.pair [data-kind=error]').waitFor()
  const unrelated=await guest.evaluate(async()=>{
    const {default:encoder}=await import('/assets/vendor/qrcode-1.5.4/encoder.mjs')
    const {modules}=encoder.create('https://example.org/file-transfer/#join=ABCD2345EFGH')
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=modules.size*6
    const context=canvas.getContext('2d')
    for(let y=0;y<modules.size;y++) for(let x=0;x<modules.size;x++){
      if(modules.get(y,x)) context.fillRect(x*6,y*6,6,6)
    }
    return canvas.toDataURL().split(',')[1]
  })
  await read(choose,{...file,buffer:Buffer.from(unrelated,'base64')},false)
  await guest.getByText(/not an invitation/).waitFor()
  assert.equal(await guest.getByLabel('Invitation code').inputValue(),'')
  assert.equal(guest.url(),url)
  const live=await guest.evaluate(()=>!!navigator.mediaDevices?.getUserMedia)
  if(live){
    await guest.evaluate(()=>{
      navigator.mediaDevices.getUserMedia=async options=>{
        window.scanOptions=options
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=384
        // Publish each change, including frames drawn right after playback starts.
        const stream=canvas.captureStream()
        window.scanTrack=stream.getVideoTracks()[0]
        const ctx=canvas.getContext('2d')
        ctx.fillStyle='#fff'
        ctx.fillRect(0,0,384,384)
        window.showCode=async src=>{
          const pic=new Image()
          pic.src=src
          await pic.decode()
          ctx.fillRect(0,0,384,384)
          ctx.drawImage(pic,(canvas.width-pic.width)/2,(canvas.height-pic.height)/2)
        }
        return stream
      }
    })
    await scan.click()
    await guest.getByText(/Center the invitation/).waitFor()
    await press(guest,'Cancel')
    assert.equal(await guest.evaluate(()=>window.scanTrack.readyState),'ended')
    await scan.click()
    await guest.getByText(/Center the invitation/).waitFor()
    assert.equal(await guest.evaluate(()=>window.scanOptions.video.facingMode.ideal),'environment')
    await guest.evaluate(src=>window.showCode(src),'data:image/png;base64,'+unrelated)
    await guest.getByText(/not an invitation/).waitFor()
    assert.equal(await guest.evaluate(()=>window.scanTrack.readyState),'live')
    assert.equal(sockets.length,1)
    await guest.evaluate(src=>window.showCode(src),image)
  }else{
    await read(scan,file,true)
  }
  const digits=await host.locator('.transfer .digits:visible').innerText({timeout:35000})
  if(live) assert.equal(await guest.evaluate(()=>window.scanTrack.readyState),'ended')
  assert.equal(sockets.length,2)
  console.log('QR validation, automatic pairing and camera cleanup passed')
  assert.match(digits,/^\d{3} \d{3}$/)
  assert.equal(await guest.locator('.transfer .digits:visible').innerText(),digits)
  await press(host,'Codes match')
  assert.equal(await host.getByText('Choose files',{exact:true}).isVisible(),false)
  await press(guest,'Codes match')
  for(const page of [host,guest]){
    await page.getByText('Choose files',{exact:true}).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  assert.equal(sockets.length,2)
  await Promise.all(sockets.map(ws=>ws.isClosed()?null:ws.waitForEvent('close',{timeout:5000})))
  assert.ok(sockets.every(ws=>ws.isClosed()&&ws.url().endsWith('/v1/'+(ws===sockets[0]?'create':'join'))))
  assert.deepEqual(errors,[])
  console.log('Matching verification digits on two Edge devices, mutual approval and closed signaling sockets passed')
  // Simulate a temporary ICE interruption while the real transport remains open.
  await host.evaluate(()=>{
    Object.defineProperty(peer,'iceConnectionState',{value:'disconnected',configurable:true})
    peer.dispatchEvent(new Event('iceconnectionstatechange'))
  })
  await host.clock.fastForward(20000)
  assert.equal(await host.evaluate(()=>peer.connectionState),'connected')
  await host.evaluate(()=>{
    delete peer.iceConnectionState
    peer.dispatchEvent(new Event('iceconnectionstatechange'))
  })
  console.log('The same connection survived a simulated 20-second ICE interruption')
  await host.evaluate(()=>{
    window.pongs=0
    control.addEventListener('message',({data})=>{
      const {type}=JSON.parse(data)
      if(type==='pong') window.pongs++
      if(type==='unavailable') window.mediaUnavailable=true
    })
  })
  async function expectPong(){
    const before=await host.evaluate(()=>window.pongs)
    await host.clock.fastForward(10000)
    await host.waitForFunction(n=>window.pongs>n,before,{timeout:3000})
  }
  await expectPong()
  await expectPong()
  console.log('Two idle ping/pong exchanges passed after signaling closed')
  // A media negotiation failure leaves the other paired tools available.
  await host.evaluate(()=>control.send(JSON.stringify({type:'unavailable'})))
  await host.waitForFunction(()=>window.mediaUnavailable)
  await expectPong()
  console.log('Ping/pong continued after the peer reported media unavailable')
  const pick=(page,files)=>page.locator('.send-files input[type=file]').setInputFiles(files)
  const files=[
    {name:'sample.bin',mimeType:'application/octet-stream',buffer:Buffer.alloc(3*1024*1024+21,176)},
    {name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)},
    {name:'नमस्ते.txt',mimeType:'text/plain',buffer:Buffer.from('Hello from the other browser')}
  ]
  files[0].buffer[123456]=71
  await pick(host,files)
  await press(host,'Send files')
  await guest.getByRole('heading',{name:'Incoming files'}).waitFor()
  assert.equal(await guest.locator('.transfer a[download]').count(),0)
  await press(guest,'Accept')
  await host.getByText('Transfer complete.',{exact:true}).waitFor({timeout:30000})
  for(const file of files){
    const link=guest.locator('.transfer a[download="'+file.name+'"]')
    const [download]=await Promise.all([guest.waitForEvent('download'),link.click()])
    assert.equal(download.suggestedFilename(),file.name)
    const bytes=await fs.readFile(await download.path())
    assert.ok(bytes.equals(file.buffer))
  }
  assert.deepEqual(errors,[])
  assert.equal(sockets.length,2)
  console.log('Approved multi-file transfer after signaling closed, byte comparison, empty and Unicode files passed')
  const large=async page=>page.locator('.send-files input[type=file]').evaluate(input=>{
    const payload=new Uint8Array(1024*1024)
    payload[0]=91
    payload[payload.length-1]=77
    const data=new DataTransfer()
    data.items.add(new File(Array(257).fill(payload),'large.bin'))
    input.files=data.files
    input.dispatchEvent(new Event('change'))
  })
  await pick(guest,[files[2]])
  await press(guest,'Send files')
  await press(host,'Decline')
  await guest.getByText(/other device declined/).waitFor()
  await large(guest)
  await press(guest,'Send files')
  await host.getByText('Accept and save…',{exact:true}).waitFor()
  // Replace the OS dialog only. Use Edge's real file writer in a temporary origin.
  await host.evaluate(()=>{
    window.showSaveFilePicker=async ({suggestedName})=>
      (await navigator.storage.getDirectory()).getFileHandle(suggestedName,{create:true})
  })
  await press(host,'Accept and save…')
  await host.locator('.transfer progress:visible').waitFor()
  await press(guest,'Cancel transfer')
  await host.getByText(/other device declined/).waitFor()
  assert.equal(await host.locator('.transfer a[download]').count(),0)
  await pick(guest,[files[2]])
  await press(guest,'Send files')
  await press(host,'Accept')
  await guest.getByText('Transfer complete.',{exact:true}).waitFor()
  await host.locator('.transfer a[download]').waitFor()
  console.log('Reverse direction, decline, cancellation during a disk write and immediate retry passed')
  if(process.argv.includes('--large')){
    await large(guest)
    await press(guest,'Send files')
    await press(host,'Accept and save…')
    await host.locator('.transfer progress:visible').waitFor()
    const switchTo=tool=>Promise.all([host,guest].map(async page=>{
      await page.locator('.back').click()
      await page.locator('.choice[href="/'+tool+'/"]').click()
    }))
    await switchTo('shared-clipboard')
    await host.getByLabel('Text or link',{exact:true}).fill('sent while receiving a file')
    await guest.waitForFunction(()=>document.querySelector('.clipboard textarea').value==='sent while receiving a file')
    assert.ok(await guest.locator('.transfer progress').evaluate(el=>el.value<100))
    await switchTo('file-transfer')
    assert.equal(sockets.length,2)
    await host.getByText('File saved to disk.',{exact:true}).waitFor({timeout:180000})
    const check=await host.evaluate(async()=>{
      const dir=await navigator.storage.getDirectory()
      const file=await (await dir.getFileHandle('large.bin')).getFile()
      const block=1024*1024
      for(let i=0;i<257;i++){
        const bytes=new Uint8Array(await file.slice(i*block,(i+1)*block).arrayBuffer())
        if(bytes[0]!==91||bytes[block-1]!==77||bytes.subarray(1,block-1).some(x=>x!==0)) return false
      }
      return file.size===257*block
    })
    assert.equal(check,true)
    console.log('Clipboard during 257 MiB file transfer on one connection, saved and verified byte for byte')
  }
  await press(guest,'Disconnect')
  await host.locator('.pair-status').getByText(/Connection lost/).waitFor()
  await host.locator('.transfer a[download]').waitFor()
  await host.locator('.back').click()
  await host.goto(url)
  assert.equal(await host.locator('.transfer a[download]').count(),0)
  await press(guest,'Create invitation')
  const code=await guest.locator('.invite-code:visible').innerText()
  await host.getByLabel('Invitation code').fill(code.toLowerCase())
  await press(host,'Join')
  await guest.locator('.digits:visible').waitFor({timeout:35000})
  await press(host,'Cancel')
  await guest.getByRole('button',{name:'Create invitation'}).waitFor({timeout:20000})
  assert.equal(await guest.getByText('Choose files',{exact:true}).isVisible(),false)
  console.log('QR decoding, typed code, rejected confirmation and cleanup passed')
  assert.deepEqual(errors,[])
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge'})
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
