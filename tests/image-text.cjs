// Run with the Edge test dependencies from tests/README.md.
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
  const errors = []
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('request',r=>{
    if (new URL(r.url()).origin!==base || r.method()!=='GET') errors.push(r.url().slice(0,80))
  })
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(9000)
  const click = s=>page.click(s)
  const image = page.locator('#image-view canvas')
  let panel = '#image-text'
  const field = name=>page.locator(panel+' [data-text="'+name+'"]')
  const tab = name=>click(panel+' [data-panel="'+name+'"]')
  const color = (name,value)=>field(name).evaluate((el,value)=>{
    el.value = value
    el.dispatchEvent(new Event('input',{bubbles:true}))
    el.dispatchEvent(new Event('change',{bubbles:true}))
  },value)
  async function screenshot(label) {
    for (const width of [320,390,1200]) {
      await page.setViewportSize({width,height:844})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' '+width)
      await page.screenshot({path:path.join(dir,label+width+'.png')})
    }
    await page.setViewportSize({width:390,height:844})
  }
  async function save(selector,name) {
    const [file]=await Promise.all([page.waitForEvent('download'),click(selector)])
    await file.saveAs(path.join(dir,name))
    return fs.readFileSync(path.join(dir,name))
  }
  async function stats(data) {
    return page.evaluate(async data=>{
      const img = new Image()
      img.src = data
      await img.decode()
      const c = document.createElement('canvas')
      c.width=img.width
      c.height=img.height
      const ctx=c.getContext('2d')
      ctx.drawImage(img,0,0)
      const p=ctx.getImageData(0,0,c.width,c.height).data
      let red=0, green=0, blue=0, yellow=0
      for(let i=0;i<p.length;i+=4) {
        const [r,g,b]=[p[i],p[i+1],p[i+2]]
        if (r>170 && g<90 && b<100) red++
        if (g>130 && r<110 && b<110) green++
        if (b>130 && g<110 && r<100) blue++
        if (r>165 && g>165 && b<80) yellow++
      }
      return {red,green,blue,yellow,width:c.width,height:c.height}
    },data)
  }
  async function style() {
    await field('text').fill('Summer\nDays')
    await field('size').fill('84')
    await field('font').selectOption({label:'Georgia'})
    await field('weight').selectOption('700')
    await field('italic').check()
    await tab('Colors')
    await color('color','#ff0000')
    await field('colorGradient').check()
    await color('colorEnd','#ffff00')
    await field('background').check()
    await color('bg','#0000ff')
    await field('bgGradient').check()
    await color('bgEnd','#00ff00')
    await field('bgOpacity').fill('100')
    await field('padding').fill('32')
    await screenshot(panel.slice(1))
    await tab('Effects')
    await field('shadow').check()
    await field('shadowX').fill('14')
    await field('outline').check()
    await field('outlineWidth').fill('2')
  }
  await page.goto(base+'/image-editor/')
  const original=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=900
    c.height=600
    const ctx=c.getContext('2d')
    ctx.fillStyle='#d8d4cc'
    ctx.fillRect(0,0,c.width,c.height)
    return c.toDataURL()
  })
  await page.setInputFiles('.editor input[type=file]',{name:'blank.png',mimeType:'image/png',buffer:Buffer.from(original.split(',')[1],'base64')})
  await click('#image-add-text')
  await field('text').fill('MMMMMMMM')
  await tab('Shape')
  const bend = ()=>image.evaluate(canvas=>{
    const {width,height} = canvas
    // Read a copy so repeated pixel probes cannot change the preview's
    // canvas acceleration mode during the export consistency check.
    const copy = document.createElement('canvas')
    copy.width = width
    copy.height = height
    const ctx = copy.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(canvas,0,0)
    const data = ctx.getImageData(0,0,width,height).data
    const sums = [0,0], totals = [0,0]
    for (let i=0;i<data.length;i+=4) {
      if (data[i+2]<245) continue
      const dx = Math.abs(i/4%width-width/2)
      if (dx>35 && dx<110) continue
      const side = Number(dx>=110)
      sums[side]+=Math.floor(i/4/width)
      totals[side]++
    }
    return sums[1]/totals[1]-sums[0]/totals[0]
  })
  assert(Math.abs(await bend())<3)
  await field('curve').selectOption('up')
  const up = await bend()
  assert(up>20)
  await field('arcRadius').fill('700')
  assert(await bend()<up)
  await field('arcRadius').fill('1')
  assert.match(await page.textContent('#image-text [data-arc-hint]'),/minimum radius/)
  await field('arcRadius').fill('')
  await field('curve').selectOption('down')
  assert(await bend()<-20)
  await field('curve').selectOption('straight')
  assert(await field('arcRadius').isDisabled())
  await tab('Font')
  console.log('Measured straight, upward, downward and adjustable arcs from rendered pixels.')
  await style()
  await tab('Shape')
  const common = await page.locator(panel+' [data-text]').evaluateAll(inputs=>inputs.map(el=>el.dataset.text))
  assert(!common.includes('x') && !common.includes('y'))
  await field('curve').selectOption('up')
  await field('arcRadius').fill('340')
  await field('angle').fill('-12')
  const rendered = ()=>image.evaluate(c=>c.toDataURL())
  const expected = await rendered()
  async function checkRender(label) {
    assert(await rendered()===expected,label+' should match the original styled preview exactly')
  }
  await click('#original')
  assert(await rendered()===original,'Original image preview')
  await click('#result')
  await checkRender('Result preview')
  await click('#fit')
  await page.waitForSelector('#download:visible')
  await checkRender('Verified preview')
  const first = await save('#download','overlay.png')
  const counts = await stats('data:image/png;base64,'+first.toString('base64'))
  console.log('Overlay pixel counts',counts)
  for (const key of ['red','green','blue','yellow']) assert(counts[key]>100,key)
  const center = ()=>page.evaluate(()=>{
    const canvas = document.querySelector('#image-view canvas').getBoundingClientRect()
    const box = document.querySelector('.text-bounds').getBoundingClientRect()
    return [100*(box.x+box.width/2-canvas.x)/canvas.width,100*(box.y+box.height/2-canvas.y)/canvas.height]
  })
  await image.press('ArrowLeft')
  assert(Math.abs((await center())[0]-49)<1)
  assert(await page.isHidden('#download'))
  await click('#image-text [data-center]')
  const box = await image.boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width*.65,box.y+box.height*.6,{steps:4})
  await page.mouse.up()
  const [x,y] = await center()
  assert(Math.abs(x-65)<=1 && Math.abs(y-60)<=1)
  await click('#image-text [data-copy]')
  await field('text').fill('Second')
  assert.equal(await page.locator('#image-text .text-list option').count(),2)
  await click('#image-text [data-delete]')
  assert.equal(await field('text').inputValue(),'Summer\nDays')
  await click('summary:text-is("File size limit")')
  await page.selectOption('[name=unit]','B')
  await page.fill('[name=limit]',String(Math.floor(first.length*.83)))
  await page.check('[name=smaller]')
  await click('#fit')
  await page.waitForSelector('#download:visible')
  const smaller=await save('#download','smaller.png')
  const reduced=await stats('data:image/png;base64,'+smaller.toString('base64'))
  assert(smaller.length<first.length*.83 && reduced.width<900 && reduced.blue>100 && reduced.green>100)
  await click('#image-text summary')
  await page.waitForSelector('.text-bounds:visible')
  const [reducedX,reducedY] = await center()
  assert(Math.abs(reducedX-x)<=1 && Math.abs(reducedY-y)<=1, 'Text selection moved after fitting the file size')
  await click('summary:text-is("File size limit")')
  await click('#image-pdf')
  const pdf = page.locator('#page-view canvas')
  await pdf.waitFor({state:'visible'})
  const handedOff=await stats(await pdf.evaluate(c=>c.toDataURL()))
  assert(handedOff.blue>100 && handedOff.green>100)
  await click('.back')
  await click('.choice[href="/image-editor/"]')
  await page.fill('[name=limit]','')
  await click('#image-text summary')
  console.log('Reduced-size PNG and PDF handoff preserved styled text.')
  const custom = path.join(process.env.WINDIR||'', 'Fonts','bahnschrift.ttf')
  if (fs.existsSync(custom)) {
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),click(panel+' [data-font]')])
    await picker.setFiles(custom)
    await page.waitForFunction(()=>document.querySelector('#image-text [data-text=font]').value.startsWith('Local'))
    console.log('Local font loaded')
  }
  await click('summary:text-is("Dimensions")')
  await page.fill('[name=width]','450')
  await click('#image-text summary')
  assert.equal(await field('size').inputValue(),'42')
  await click('#rotate')
  await click('summary:text-is("Format and quality")')
  await page.selectOption('[name=format]','image/jpeg')
  await click('#fit')
  await page.waitForSelector('#download:visible')
  const jpeg=await save('#download','overlay.jpg')
  const rotated=await stats('data:image/jpeg;base64,'+jpeg.toString('base64'))
  assert.equal(rotated.width,300)
  assert.equal(rotated.height,450)
  assert(rotated.blue>100 && rotated.green>100)
  await page.selectOption('[name=format]','image/webp')
  await click('#fit')
  await page.waitForSelector('#download:visible')
  const webp=await save('#download','overlay.webp')
  const converted=await stats('data:image/webp;base64,'+webp.toString('base64'))
  assert(converted.red>100 && converted.yellow>100)
  await click('#reset')
  assert(await page.isHidden('#image-text'))
  assert(await rendered()===original,'Reset preview')
  console.log('Image layers, gradient fills, effects, drag, rotation, resizing, original, verified PNG/JPEG/WebP and reset passed.')
  await click('.back')
  await click('.choice[href="/collage-maker/"]')
  panel = '#text-tools'
  await click('#add-text-btn')
  await style()
  await click('#undo-btn')
  assert.equal(await field('outlineWidth').inputValue(),'4')
  await click('#redo-btn')
  assert.equal(await field('outlineWidth').inputValue(),'2')
  assert.deepEqual(await page.locator(panel+' [data-text]').evaluateAll(inputs=>inputs.map(el=>el.dataset.text)),common)
  assert(await page.isHidden('#photo-geometry'))
  await tab('Shape')
  await field('curve').selectOption('down')
  await field('arcRadius').fill('340')
  await click('#undo-btn')
  assert.equal(await field('arcRadius').inputValue(),'')
  await click('#redo-btn')
  assert.equal(await field('arcRadius').inputValue(),'340')
  const board = page.locator('#collage-canvas')
  await board.scrollIntoViewIfNeeded()
  const rect = await board.boundingBox()
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2)
  assert.equal(await board.evaluate(c=>getComputedStyle(c).cursor),'move')
  await page.mouse.down()
  await page.mouse.move(rect.x+rect.width*.65,rect.y+rect.height*.6,{steps:4})
  await page.mouse.up()
  assert(Math.abs(Number(await page.inputValue('[data-layer=x]'))-780)<8)
  await click('#text-tools [data-center]')
  assert.equal(await page.inputValue('[data-layer=x]'),'600')
  await click('#copy-text-layer')
  assert.equal(await field('curve').inputValue(),'down')
  await click('#remove-layer')
  const collage=await save('#save-collage','overlay-collage.png')
  const result=await stats('data:image/png;base64,'+collage.toString('base64'))
  for (const key of ['red','green','blue','yellow']) assert(result[key]>100,key)
  await click('#add-text-btn')
  await field('text').fill('Second layer')
  await click('#remove-layer')
  assert.equal(await field('text').inputValue(),'Summer\nDays')
  assert(await field('bgGradient').isChecked())
  await click('#clear-collage')
  assert(await page.isHidden('#selection'))
  assert.deepEqual(errors,[])
  console.log('Collage layers, style preservation, undo/redo, multiline, export and local-only requests passed.')
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
