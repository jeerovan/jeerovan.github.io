// Use local copies of the exact legacy CDN URLs to reproduce the baseline offline.
const {chromium} = require('playwright-core')
const path = require('node:path')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
const sample = name => path.join(dir,name)

async function run(browser) {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  const page = await browser.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', e => console.error(e.message))
  page.on('dialog', async d => {console.log(d.message()); await d.dismiss()})
  await page.route(/^https:\/\//, route => {
    const url = route.request().url()
    const name = url.includes('tailwind') ? 'tailwind.js' : url.includes('fabric') ? 'fabric.js' :
      url.endsWith('.mjs') ? path.basename(url) : null
    return name ? route.fulfill({path:sample(name), contentType:'text/javascript', headers:{'Access-Control-Allow-Origin':'*'}}) : route.abort()
  })
  const photos = await require('./fixtures.cjs')(page,dir)
  async function save(selector, name) {
    const [dl] = await Promise.all([page.waitForEvent('download'),page.click(selector)])
    await dl.saveAs(sample(name))
  }
  for (const route of ['/','/collage-maker/','/pdf-and-image-converter/']) {
    for (const width of [360,1440]) {
      await page.setViewportSize({width,height:800})
      await page.goto(base+route,{waitUntil:'domcontentloaded'})
      await page.waitForTimeout(350)
      const name = (route.split('/')[1] || 'home')+'-'+width
      console.log(name,await page.evaluate(()=>document.documentElement.scrollWidth))
      await page.screenshot({path:sample(name+'.png')})
    }
    if (route.includes('collage')) {
      for (const value of ['9:16','3:4','1:1','custom']) {
        await page.selectOption('#template-select',value)
        console.log(value,await page.locator('#collage-canvas').evaluate(c=>[c.width,c.height]))
      }
      await page.setViewportSize({width:1800,height:1400})
      for (const field of ['width','height']) await page.fill('#custom-'+field,'1200')
      await page.click('#apply-custom-size')
      await page.setInputFiles('#image-upload',photos.slice(0,3))
      await page.waitForSelector('.layer-item:nth-child(3)')
      await page.click('.upper-canvas',{position:{x:100,y:100}})
      await page.check('#grayscale-filter')
      await page.click('.layer-up >> nth=0')
      await page.fill('#text-input','Three layers')
      await page.click('#add-text-btn')
      await page.click('#undo-btn')
      await page.waitForTimeout(300)
      if (await page.isEnabled('#redo-btn')) await page.click('#redo-btn')
      await page.waitForTimeout(300)
      console.log('layers',await page.locator('.layer-item').count())
      await save('#export-png-btn','collage.png')
      await page.context().grantPermissions(['clipboard-read','clipboard-write'])
      await page.click('#copy-btn')
    }
    if (route.includes('converter')) {
      await page.setInputFiles('#file-input', photos[0])
      await page.waitForFunction(()=>document.querySelector('#width-input').value==='1200')
      await page.fill('#width-input','600')
      console.log('locked height',await page.inputValue('#height-input'))
      await page.selectOption('#format-select','jpeg')
      await page.locator('#quality-slider').press('ArrowLeft')
      await save('#export-btn','converted.jpg')
      await page.setInputFiles('#file-input',sample('review.pdf'))
      await page.waitForFunction(()=>document.querySelector('#pdf-page-num').textContent==='1')
      await page.click('#pdf-next')
      await page.waitForFunction(()=>document.querySelector('#pdf-page-num').textContent==='2')
      await page.selectOption('#format-select','png')
      await save('#export-btn','page-2.png')
    }
  }
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async b=>{
  try { await run(b) } finally {await b.close();server.close()}
})
