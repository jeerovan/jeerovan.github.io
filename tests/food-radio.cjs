const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const server=require('./server.cjs')

function fixture() {
  // A local tone lets Edge exercise the real media element and analyser offline.
  const rate=16000,length=rate*16,buffer=Buffer.alloc(44+length*2)
  buffer.write('RIFF')
  buffer.writeUInt32LE(buffer.length-8,4)
  buffer.write('WAVEfmt ',8)
  buffer.writeUInt32LE(16,16)
  buffer.writeUInt16LE(1,20)
  buffer.writeUInt16LE(1,22)
  buffer.writeUInt32LE(rate,24)
  buffer.writeUInt32LE(rate*2,28)
  buffer.writeUInt16LE(2,32)
  buffer.writeUInt16LE(16,34)
  buffer.write('data',36)
  buffer.writeUInt32LE(length*2,40)
  for(let i=0;i<length;i++) buffer.writeInt16LE(Math.round(Math.sin(i*.12)*1600),44+i*2)
  return buffer
}

const radioRows=['Music','Offline','Direct','Unsecured'].map((name,i)=>({
  name,stationuuid:'12345678-1234-1234-1234-123456789ab'+i,language:'hindi',countrycode:'IN',state:'Delhi',
  geo_lat:28.61,geo_long:77.2,codec:'WAV',lastcheckok:1,
  url_resolved:(i===3?'http':'https')+'://radio.example/'+name
}))

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  page.setDefaultTimeout(8500)
  const errors=[],products=[],filters=[],media=[]
  const wave=fixture()
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname
    if(url.origin===base) return route.continue()
    if(req.method()!=='GET'||req.postData()) errors.push('Unexpected upload')
    const headers={'Access-Control-Allow-Origin':'*'}
    const reply=(json,status=200)=>route.fulfill({json,status,headers})
    if(url.host==='search.openfoodfacts.org') {
      if(url.searchParams.get('q')==='Unavailable') return reply({},503)
      return reply({hits:[{product_name:'Second food',code:'96385074'}]})
    }
    if(url.host==='world.openfoodfacts.org') {
      const code=path.split('/').at(-1)
      products.push(code)
      if(code==='4006381333931') return reply({},404)
      return reply({status:1,product:{code,product_name:code==='96385074'?'Second food':'First food',
        brands:'Test brand',allergens_tags:['en:milk'],additives_tags:['en:e300'],ingredients_text:'<img src=x>',
        serving_size:'50 g',nutriments:{'energy-kcal_100g':300,sugars_100g:16,fat_100g:0,sodium_100g:.2}}})
    }
    if(url.host.endsWith('.api.radio-browser.info')) {
      if(path.endsWith('/countries')) return reply([{iso_3166_1:'IN',stationcount:4}])
      filters.push(Object.fromEntries(url.searchParams))
      return reply(url.searchParams.get('name')==='Missing'?[]:radioRows)
    }
    if(url.host==='radio.example') {
      media.push(path)
      if(path==='/Offline') return reply({},503)
      return route.fulfill({status:200,headers:path==='/Direct'?{'Access-Control-Allow-Origin':'https://radio.example'}:headers,contentType:'audio/wav',body:wave})
    }
    errors.push(req.url())
    return route.abort()
  })
  const click=s=>page.locator(s).click()
  const text=s=>page.locator(s).innerText()
  const wait=s=>page.waitForSelector(s)
  const checkText=(selector,pattern)=>page.waitForFunction(([s,re])=>new RegExp(re).test(document.querySelector(s)?.textContent),[selector,pattern])
  const layout=async where=>{
    for(const width of [320,390,1100]) {
      await page.setViewportSize({width,height:844})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflow '+width)
    }
    await page.setViewportSize({width:390,height:844})
  }
  await page.goto(base+'/food-scanner/')
  await wait('.food-search')
  assert.equal(products.length,0)
  const find=async query=>{
    await page.fill('.food-search input',query)
    await click('.food-search button')
    await page.waitForSelector('.food .stop',{state:'hidden'})
  }
  await find('8901262010018')
  assert.match(await text('.food-status'),/check digit/i)
  assert.equal(products.length,0)
  await find('4006381333931')
  assert.match(await text('.food-status'),/not found/i)
  await find('Unavailable')
  assert.match(await text('.food-status'),/unavailable/i)

  const image=async (kind,code,rotate=false)=>{
    const data=await page.evaluate(async({kind,code,rotate})=>{
      const c=document.createElement('canvas')
      c.width=1000
      c.height=640
      const ctx=c.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,c.width,c.height)
      ctx.fillStyle='black'
      if(kind==='label') {
        ctx.font='44px Arial'
        const lines=['Nutrition per 100 g','Energy 300 kcal','Protein 12 g','Total Sugars 16 g','Fat 10 g','Salt 2 g']
        lines.forEach((t,i)=>ctx.fillText(t,60,80+i*85))
      } else {
        const codec=await import('/assets/vendor/barcode/codec.mjs')
        const bits=new codec[kind](code,{flat:true}).encode().data
        ctx.translate(500,320)
        if(rotate) ctx.rotate(Math.PI/2)
        for(let i=0;i<bits.length;i++) if(bits[i]==='1') ctx.fillRect((i-bits.length/2)*4,-108,4,216)
        window.sample=c
      }
      return c.toDataURL().split(',')[1]
    },{kind,code,rotate})
    return {name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')}
  }
  await page.setInputFiles('.food .photo',await image('EAN13','8901262010016',true))
  await wait('.food-product')
  assert.equal(await text('.food-product h2'),'First food')
  assert.match(await text('.food-chart'),/150 kcal/)
  assert.match(await text('.food-chart'),/2 tsp/)
  assert.match(await text('.food-chart'),/0 g/)
  assert.match(await text('.label-info'),/milk/)
  assert.equal(await page.locator('.ingredients img').count(),0)
  await page.fill('.portion','25')
  assert.match(await text('.food-chart'),/75 kcal/)
  assert.match(await text('.food-chart'),/1 tsp/)
  await click('.save-food')
  await click('.compare-add')
  await find('second')
  await click('.food-matches button')
  await checkText('.food-product h2','Second')
  await click('.compare-add')
  assert.equal(await page.locator('.food-compare th').count(),3)
  await layout('food')
  await page.setInputFiles('.food .photo',await image('EAN8','96385074'))
  await page.waitForSelector('.food .stop',{state:'hidden'})
  await wait('.food-product')
  assert.equal(products.filter(c=>c==='96385074').length,1,'Reused barcode result')
  await image('UPC','036000291452')
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      window.fake=window.sample.captureStream(10)
      window.sample.getContext('2d').fillRect(0,0,1,1)
      return window.fake
    }
  })
  await click('.food .scan')
  await page.waitForFunction(()=>document.querySelector('.food-search input').value==='036000291452')
  assert.equal(await page.evaluate(()=>window.fake.getTracks()[0].readyState),'ended')
  console.log('Food search, camera stream, rotated photo, EAN/UPC, servings, missing products and comparisons passed')

  await click('.manual > summary')
  await page.setInputFiles('.ocr-file',await image('label'))
  await page.waitForSelector('.food .recognized',{timeout:40000})
  const sugar=await page.inputValue('[data-nutrient=sugars]')
  assert.equal(sugar,'16',await page.locator('.food pre').textContent())
  await page.fill('.manual-form input[placeholder]','Reviewed label')
  await page.fill('[data-nutrient=sugars]','20')
  await click('.manual-form button')
  assert.match(await text('.food-chart'),/5 tsp/)
  await click('.compare-add')
  await layout('label and comparison')
  await page.reload()
  await click('.food-saved summary')
  await click('.food-saved button')
  assert.equal(await text('.food-product h2'),'First food')
  await click('.food-recent summary')
  await click('.clear-food')
  assert.match(await text('.food-recent div'),/No recent/)
  console.log('Local OCR, reviewed edits, favourites, recent history and mobile layout passed')
  await click('.back')
  await click('.choice[href="/online-radio/"]')
  await wait('.radio-world path[data-code=IN]')
  await wait('.station-play')
  assert.equal(await page.locator('.station').count(),3)
  await click('.zoom-in')
  assert.equal(await page.getAttribute('.radio-world','viewBox'),'900 375 1800 750')
  await click('.zoom-home')
  const box=await page.locator('.radio-world').boundingBox()
  await page.touchscreen.tap(box.x+box.width*258/360,box.y+box.height*68/150)
  await checkText('.list-title h2','India')
  await page.fill('.radio [name=state]','Delhi')
  await page.fill('.radio [name=language]','hindi')
  await page.fill('.radio [name=tag]','bollywood')
  await click('.station-search .primary')
  await wait('.station-play')
  assert.equal(filters.at(-1).countrycode,'IN')
  assert.equal(filters.at(-1).state,'Delhi')
  assert.equal(filters.at(-1).language,'hindi')
  assert.equal(filters.at(-1).tag,'bollywood')
  assert.equal(media.length,0)
  await click('.station:first-child .station-save')
  await click('.station:first-child .station-play')
  await checkText('.play-status','Live')
  await wait('.spectrum')
  await page.waitForFunction(()=>document.querySelector('.spectrum').getContext('2d').getImageData(0,0,560,64).data.some(v=>v))
  await layout('radio')
  await click('.next')
  await checkText('.now-name','Direct')
  await checkText('.play-status','audio only')
  assert(await page.isHidden('.spectrum'))
  assert(media.includes('/Offline'))
  assert(media.includes('/Direct'))
  await page.selectOption('.sleep','5')
  await page.evaluate(()=>{const now=Date.now();Date.now=()=>now+301000})
  await checkText('.play-status','Sleep timer finished')
  await click('[data-list=recent]')
  assert.equal(await page.locator('.station').count(),2)
  await click('.clear-recent')
  assert.equal(await page.locator('.station').count(),0)
  await click('[data-list=saved]')
  await click('.random')
  await checkText('.play-status','Live')
  await click('.back')
  assert.equal(await page.locator('.radio .play-status').textContent(),'Stopped')
  await page.goto(base+'/online-radio/')
  await click('[data-list=saved]')
  await wait('.station')
  assert.match(await text('.station'),/Music/)
  await click('.station-save')
  assert.equal(await page.locator('.station').count(),0)
  await click('[data-list=explore]')
  await page.fill('.station-search input','Missing')
  await click('.station-search .primary')
  await checkText('.radio-state','No compatible')
  assert.deepEqual(errors,[])
  console.log('World map, filters, live audio, visualizer, auto-skip, direct playback, timer, saved stations and navigation passed')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try {await run(browser)} finally {await browser.close();server.close()}
}).catch(error=>{console.error(error);process.exitCode=1})
