// Run with the same Edge and Playwright setup as tests/smoke.cjs.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright-core')
const server=require('./server.cjs')
const dir=path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:1200,height:900},hasTouch:true})
  const errors=[]
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if (r.url().startsWith('http') && (!r.url().startsWith(base+'/') || r.method()!=='GET')) errors.push(r.url())
  })
  const click=s=>page.click(s)
  const choose=mode=>click('[data-mode='+mode+']')
  const layout=async width=>{
    await page.setViewportSize({width,height:820})
    assert(await page.evaluate(()=>{
      const last=document.querySelector('#sign-ink').getBoundingClientRect()
      const format=document.querySelector('#sign-format').getBoundingClientRect()
      return document.documentElement.scrollWidth<=innerWidth && (last.bottom<=format.top || last.right<=format.left)
    }),'Layout at '+width)
  }
  const draw=async (selector,points)=>{
    await page.locator(selector).scrollIntoViewIfNeeded()
    const box=await page.locator(selector).boundingBox()
    for (const [i,[x,y]] of points.entries()) {
      await page.mouse.move(box.x+x*box.width,box.y+y*box.height,{steps:i ? 6 : 1})
      if (!i) await page.mouse.down()
    }
    await page.mouse.up()
  }
  const save=async (ext,type)=>{
    const [d]=await Promise.all([page.waitForEvent('download'),click('#sign-save')])
    assert.equal(d.suggestedFilename(),'signature.'+ext)
    const file=fs.readFileSync(await d.path())
    const url='data:image/'+type+';base64,'+file.toString('base64')
    return page.evaluate(async url=>{
      const image=new Image()
      image.src=url
      await image.decode()
      const canvas=document.createElement('canvas')
      const w=canvas.width=image.naturalWidth,h=canvas.height=image.naturalHeight
      const ctx=canvas.getContext('2d')
      ctx.drawImage(image,0,0)
      const a=ctx.getImageData(0,0,w,h).data
      let blue=0,ink=0
      for(let i=0;i<a.length;i+=4) if (a[i+3]>120 && a[i]<100) {
        ink++
        if (a[i+2]>a[i]+80) blue++
      }
      return {w,h,ink,blue,corner:[...a.slice(0,4)]}
    },url)
  }
  const preview=()=>page.locator('.sign-preview canvas').evaluate(async c=>{
    const png=await new Promise(resolve=>c.toBlob(resolve))
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await png.arrayBuffer()))].join(',')
  })
  await page.goto(base+'/')
  await click('.choice[href="/signature-maker/"]')
  assert(await page.isDisabled('#sign-save'))
  for(const width of [320,360,390,640,680,700,768,1200]) await layout(width)
  await draw('#sign-pad',[[.1,.55],[.3,.2],[.2,.75],[.42,.48],[.58,.65],[.82,.36]])
  const first=await preview()
  await page.tap('#sign-pad',{position:{x:300,y:20}})
  assert.notEqual(await preview(),first)
  await click('#sign-undo')
  assert.equal(await preview(),first)
  await click('#sign-redo')
  assert.notEqual(await preview(),first)
  await click('[data-ink][aria-label=Blue]')
  await page.fill('#sign-weight','14')
  await page.selectOption('#sign-size','800')
  const png=await save('png','png')
  assert.equal(png.w,800)
  assert(png.blue>500 && png.corner[3]===0)
  // Check the PNG payload and permission failure without changing the system clipboard.
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'write',{configurable:true,value:async items=>{
    const blob=await items[0].getType('image/png')
    const bitmap=await createImageBitmap(blob)
    window.copied=[bitmap.width,bitmap.height]
    bitmap.close()
  }}))
  await click('#sign-copy')
  await page.waitForSelector('.signature-maker [data-kind=success]')
  assert.deepEqual(await page.evaluate(()=>window.copied),[png.w,png.h])
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'write',{value:async()=>{throw new Error('Denied')}}))
  await click('#sign-copy')
  await page.waitForSelector('.signature-maker [data-kind=error]')
  assert.match(await page.textContent('.signature-maker [role=status]'),/Download/)
  await page.selectOption('#sign-format','jpg')
  assert.deepEqual((await save('jpg','jpeg')).corner,[255,255,255,255])
  await page.selectOption('#sign-format','svg')
  const svg=await save('svg','svg+xml')
  assert(svg.blue>500 && svg.corner[3]===0 && svg.w===800 && svg.h===png.h)
  await page.screenshot({path:path.join(dir,'sign-drawn.png'),fullPage:true})
  console.log('Draw, touch, undo, redo, ink and PNG, JPEG and SVG exports passed.')

  await choose('type')
  assert.equal(await page.locator('#sign-format option[value=svg]').count(),0)
  assert(await page.isDisabled('#sign-save'))
  await page.fill('#sign-name','Sam Garcia')
  await page.evaluate(()=>document.fonts.ready)
  const styles=new Set()
  for(let i=0;i<4;i++) {
    await click('[data-font="'+i+'"]')
    assert((await save('png','png')).blue>500)
    styles.add(await preview())
  }
  assert.equal(styles.size,4)
  await layout(320)
  await page.screenshot({path:path.join(dir,'sign-type.png'),fullPage:true})
  await page.fill('#sign-name','  ')
  assert(await page.isDisabled('#sign-save'))
  await page.fill('#sign-name','Sample')
  await click('#sign-edit')
  await page.waitForURL(base+'/image-editor/')
  assert.equal(await page.textContent('#filename'),'signature.png')
  assert.match(await page.textContent('#metadata'),/Transparent/)
  await page.goBack()
  assert.equal(await page.inputValue('#sign-name'),'Sample')
  console.log('Local handwriting styles, mode controls, Image handoff and history passed.')

  await choose('photo')
  const image=await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=1200
    canvas.height=600
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#e9e8e6'
    ctx.fillRect(0,0,1200,600)
    ctx.fillStyle='#111'
    ctx.fillRect(380,250,500,90)
    ctx.fillRect(40,20,30,30)
    return canvas.toDataURL().split(',')[1]
  })
  const input='#sign-file'
  await page.setInputFiles(input,{name:'blank.png',mimeType:'image/png',buffer:Buffer.from(await page.evaluate(()=>
    document.createElement('canvas').toDataURL().split(',')[1]),'base64')})
  await page.waitForSelector('.signature-maker [data-kind=warning]')
  assert(await page.isDisabled('#sign-save'))
  await click('#sign-remove')
  await page.setInputFiles(input,{name:'paper.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})
  await page.waitForSelector('#sign-clean')
  await draw('#sign-paper',[[.2,.2],[.9,.9]])
  const photo=await save('png','png')
  assert(photo.blue>500 && photo.w>4*photo.h && !photo.corner[3])
  await click('#sign-rotate')
  assert.equal((await save('png','png')).h,800)
  await click('#sign-uncrop')
  await layout(390)
  await page.screenshot({path:path.join(dir,'sign-photo.png'),fullPage:true})
  await page.fill('#sign-level','210')
  const last=await preview()
  await page.setInputFiles(input,{name:'bad.png',mimeType:'image/png',buffer:Buffer.from('not an image')})
  await page.waitForSelector('.signature-maker [data-kind=error]')
  assert.equal(await preview(),last)
  await click('#sign-remove')
  assert(await page.isDisabled('#sign-save'))
  await choose('draw')
  assert(await page.isEnabled('#sign-save'))
  await click('#sign-clear')
  assert(await page.isDisabled('#sign-save'))
  assert.deepEqual(errors,[])
  console.log('Crop, cleanup, rotation, invalid photo recovery, clear and local processing passed.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
