// Run in Edge with the Playwright setup from tests/README.md.
const {chromium} = require('playwright-core')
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
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message)})
  page.on('request',r=>{
    if (new URL(r.url()).origin!==base || r.method()!=='GET') errors.push(r.url().slice(0,90))
  })
  const click = s=>page.click(s)
  const photo = page.locator('.sample-image')
  const code = ()=>page.inputValue('#color-hex')
  const colors = ()=>page.locator('.palette-strip button').allTextContents()
  const set = async hex=>{
    await page.fill('#color-hex',hex)
    await page.press('#color-hex','Enter')
  }
  const mode = value=>page.selectOption('#palette-mode',value)
  const shot = name=>page.screenshot({path:path.join(dir,name+'.png'),fullPage:true})
  await page.goto(base+'/')
  await click('.choice[href="/color-picker/"]')
  await photo.waitFor()
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:844})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
    if ([320,390,1440].includes(width)) await shot('picker-'+width)
  }
  await page.setViewportSize({width:390,height:844})
  await set('f00')
  assert.equal(await code(),'#FF0000')
  assert.equal(await page.textContent('[data-copy=RGB] strong'),'rgb(255, 0, 0)')
  assert.equal(await page.textContent('[data-copy=HSL] strong'),'hsl(0, 100%, 50%)')
  assert.equal(await page.textContent('[data-copy=CMYK] strong'),'0% 100% 100% 0%')
  assert((await colors()).includes('#00FFFF'))
  await mode('triadic')
  assert.deepEqual(await colors(),['#FF0000','#00FF00','#0000FF'])
  await click('.palette-strip button:nth-child(2)')
  assert.equal(await code(),'#00FF00')
  assert.deepEqual(await colors(),['#FF0000','#00FF00','#0000FF'])
  await click('.palette-strip button:first-child')
  await mode('analogous')
  assert.equal((await colors()).length,5)
  await click('[data-save]')
  await set('#000000')
  assert.equal(await page.textContent('[data-copy=CMYK] strong'),'0% 0% 0% 100%')
  assert.equal(await page.textContent('.contrast-report strong'),'21.00:1')
  await click('[data-swap]')
  assert.equal(await code(),'#FFFFFF')
  await click('[data-swap]')
  await set('not-hex')
  assert.equal(await page.getAttribute('#color-hex','aria-invalid'),'true')
  await set('#777777')
  assert.match(await page.textContent('.contrast-report'),/Fails AA.*Large text · AA/s)
  await click('[data-save]')
  assert.deepEqual(await colors(),['#FF0000','#777777'])
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:base})
  await click('[data-copy=RGB]')
  await page.waitForSelector('.color-status[data-kind=success]')
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'rgb(119, 119, 119)')
  console.log('Responsive layout, harmonies, value conversion, clipboard and contrast passed.')

  const png = await page.evaluate(()=>{
    const c = document.createElement('canvas')
    c.width=3000
    c.height=1200
    const ctx=c.getContext('2d')
    for (const [i,color] of ['#124031','#ffd670','#c72145'].entries()) {
      ctx.fillStyle=color
      ctx.fillRect(i*1000,0,1000,1200)
    }
    ctx.fillStyle='#123456'
    ctx.fillRect(1501,0,1,1200)
    return c.toDataURL().split(',')[1]
  })
  const file = {name:'sample.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')}
  const upload = f=>page.setInputFiles('.color-picker input[type=file]',f)
  await upload(file)
  await page.waitForSelector('[data-spectrum]:visible')
  assert.deepEqual((await colors()).sort(),['#124031','#C72145','#FFD670'])
  await photo.press('ArrowRight')
  assert.equal(await code(),'#123456','Original one-pixel stripe in downscaled preview')
  await photo.press('ArrowLeft')
  assert.equal(await code(),'#FFD670')
  await photo.scrollIntoViewIfNeeded()
  const box = await photo.boundingBox()
  await page.mouse.move(box.x+20,box.y+20)
  await page.mouse.down()
  assert.equal(await code(),'#124031')
  await page.mouse.move(box.x+box.width-22,box.y+20)
  assert.equal(await code(),'#C72145')
  assert(await page.isVisible('.pixel-lens'))
  await shot('magnifier')
  await page.mouse.up()
  await page.waitForSelector('.pixel-lens',{state:'hidden'})
  await click('[data-save]')
  assert.deepEqual(await colors(),['#FF0000','#777777','#C72145'])
  await click('[data-save]')
  await mode('image')
  for (const type of ['PNG','SVG','CSS','JSON']) {
    await page.selectOption('#palette-format',type)
    const [d] = await Promise.all([page.waitForEvent('download'),click('[data-export]')])
    assert.equal(d.suggestedFilename(),'palette.'+type.toLowerCase())
    const data = fs.readFileSync(await d.path())
    if (type==='PNG') {
      assert.equal(data.readUInt32BE(16),600)
      assert.equal(data.readUInt32BE(20),310)
    } else {
      for (const hex of await colors()) assert(data.toString().includes(hex))
      if (type==='JSON') assert.deepEqual(JSON.parse(data).map(c=>c.hex),await colors())
    }
  }
  await upload({...file,buffer:Buffer.from('broken')})
  await page.waitForSelector('.sample-status[data-kind=error]')
  await click('[data-spectrum]')
  await upload({name:'tiny.svg',mimeType:'image/svg+xml',buffer:Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="1" height="1" fill="black"/></svg>')})
  await page.waitForSelector('[data-spectrum]:visible')
  assert.deepEqual(await colors(),['#000000','#FFFFFF'])
  assert((await photo.boundingBox()).width>200)
  await click('[data-spectrum]')
  await page.evaluate(async b64=>{
    const transfer = new DataTransfer()
    const data = Uint8Array.from(atob(b64),c=>c.charCodeAt(0))
    transfer.items.add(new File([data],'paste.png',{type:'image/png'}))
    document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer}))
  },png)
  await page.waitForSelector('[data-spectrum]:visible')
  assert.equal(await page.inputValue('#palette-mode'),'image')
  console.log('Original pixel sampling, magnifier, saved colors, exports, errors and paste passed.')

  // Fake a camera stream entirely on the test page, without hardware access.
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia = async ()=>{
      const c=document.createElement('canvas')
      const ctx=c.getContext('2d')
      ctx.fillStyle='#314965'
      ctx.fillRect(0,0,c.width,c.height)
      const stream=c.captureStream(5)
      window.track=stream.getVideoTracks()[0]
      return stream
    }
  })
  await click('[data-camera]')
  await click('[data-capture]')
  // Video conversion through YUV rounds the camera channels.
  const captured = await code()
  const channels = captured.slice(1).match(/../g).map(pair=>parseInt(pair,16))
  assert(channels.every((v,i)=>Math.abs(v-[49,73,101][i])<=2),captured)
  assert.equal(await page.evaluate(()=>window.track.readyState),'ended')
  await click('[data-camera]')
  await page.waitForSelector('[data-capture]:enabled')
  await click('.back')
  await click('.choice[href="/image-editor/"]')
  assert.equal(await page.evaluate(()=>window.track.readyState),'ended')
  const apply = async selector=>{
    await page.locator(selector).locator('xpath=ancestor::div[@class="palette-field"]').locator('button').first().click()
    assert.equal(await page.inputValue(selector),captured.toLowerCase())
  }
  await page.setInputFiles('.editor input[type=file]',file)
  await click('#image-add-text')
  await click('#image-text [data-panel=Colors]')
  await apply('#image-text [data-text=color]')
  await click('.back')
  await click('.choice[href="/collage-maker/"]')
  await click('#add-text-btn')
  await click('#text-tools [data-panel=Colors]')
  await apply('#text-tools [data-text=color]')
  await click('#undo-btn')
  assert.notEqual(await page.inputValue('#text-tools [data-text=color]'),captured.toLowerCase())
  await click('.back')
  await click('.choice[href="/qr-code-generator/"]')
  await click('summary:has-text("Colors & corners")')
  await apply('#qr-ink')
  await click('.back')
  await click('.choice[href="/color-picker/"]')
  assert.equal(await code(),captured)
  assert.deepEqual(errors,[])
  console.log('Camera capture and shutdown, shared colors in three tools, undo and local-only requests passed.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
