// Edge integration tests with deterministic API responses. No external network needed.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const server=require('./server.cjs')

const day=86400000,epoch=Date.parse('2026-12-22T02:45:00Z')
const iso=time=>new Date(time).toISOString()
const date=iso(epoch).slice(0,10)
const rates={USD:1,EUR:.8,INR:80,XAU:.0005,XAG:.04}
const hours=Array.from({length:216},(_,i)=>i)
const forecast={timezone:'Asia/Kolkata',hourly:{
  time:hours.map(i=>iso(Date.parse(date)+(i-24)*3600000).slice(0,16)),
  temperature_2m:hours.map(()=>20),precipitation_probability:hours.map(()=>10),
  precipitation:hours.map(()=>0),wind_speed_10m:hours.map(()=>12)
}}

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const errors=[]
  let ratesDown=false,fxCalls=0,forecasts=0,searches=0,offline=false
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(at=>{window.now=at;Date.now=()=>window.now},epoch)
  await page.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url())
    if(url.origin===base) return route.continue()
    const reply=(json,status=200)=>route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':'*'}})
    if(request.method()!=='GET'||request.postData()) errors.push('Unexpected upload')
    if(url.hostname==='api.frankfurter.dev') {
      fxCalls++
      if(ratesDown) return reply({},503)
      const quotes=url.searchParams.get('quotes')?.split(',')||Object.keys(rates)
      const history=url.searchParams.has('from')
      const entries=[]
      for(let i=history?370:0;i>=0;i--) {
        if(i===180) continue
        for(const quote of quotes) entries.push({date:iso(epoch-day*i).slice(0,10),base:'USD',quote,
          rate:rates[quote]*(quote==='USD'?1:1+i/10000)})
      }
      return reply(entries)
    }
    if(url.hostname==='geocoding-api.open-meteo.com') {
      searches++
      return reply(url.searchParams.get('name')==='Unknown'?{}:{results:[
        {name:'Bengaluru',country:'India',latitude:12.97194,longitude:77.59369},
        {name:'<img src=x>',country:'Test',latitude:10,longitude:8}
      ]})
    }
    if(url.hostname==='api.open-meteo.com') {
      forecasts++
      if(url.searchParams.get('latitude')!=='12.97') errors.push('Wrong place')
      return offline?reply({},503):reply(forecast)
    }
    errors.push(request.url())
    return route.abort()
  })
  const click=s=>page.locator(s).click()
  const text=s=>page.locator(s).innerText()
  const widths=async name=>{
    for(const width of [320,390,1024]) {
      await page.setViewportSize({width,height:820})
      await page.waitForFunction(()=>document.documentElement.clientWidth===innerWidth)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,name+' at '+width)
    }
  }
  await page.goto(base+'/gold-silver-prices/')
  const gold='.metal-tabs [value=XAU]',silver='.metal-tabs [value=XAG]'
  await page.waitForSelector(gold)
  await page.selectOption('.weight','31.1034768')
  await page.selectOption('.purity','18')
  assert.match(await text(gold),/120,000.00/)
  assert.match(await text(silver),/2,000.00/)
  await click(silver)
  for(const [d,count] of [[7,8],[30,31],[90,91],[365,365]]) {
    await click(`.periods [value="${d}"]`)
    assert.equal(await page.locator('.price-plot tbody tr').count(),count)
  }
  await page.press('.price-plot input','Home')
  assert.equal(await text('.point-date'),'22 Dec 2025')
  await page.locator('.price-plot svg').tap({position:{x:130,y:60}})
  assert.notEqual(await text('.point-date'),'22 Dec 2025')
  await click('.shop summary')
  await page.fill('.total','2500')
  await page.fill('.charges','300')
  assert.match(await text('.premium'),/\+200.00 INR/)
  await page.fill('.charges','3000')
  assert.match(await text('.premium'),/Check/)
  await page.selectOption('.weight','custom')
  await page.fill('.custom input','0')
  assert(await page.isHidden('.metal-results'))
  await page.fill('.custom input','31.1034768')
  await widths('metals')
  assert.equal(fxCalls,2,'Quote inputs and ranges are local')
  await page.selectOption('.money-code','USD')
  await page.waitForSelector('.metal-results:visible')
  assert.match(await text(silver),/25.00/)
  console.log('Metal prices, purity, chart periods, touch, keyboard and quote checks passed')

  await click('.back')
  await click('.choice[href="/currency-converter/"]')
  assert.equal(await text('.converted'),'INR 80,000.00')
  assert.equal(fxCalls,3,'Use the same cached reference rates')
  assert.match(await text('.difference'),/Offer B/)
  await page.fill('.budget','100')
  assert.match(await text('.difference'),/Offer A/)
  await page.fill('.offer:first-child .rate','75')
  await page.fill('.offer:first-child .fee','5')
  assert.equal(await text('.offer:first-child output'),'7,125.00')
  await page.fill('.offer:first-child .fee','120')
  assert.match(await text('.difference'),/positive/)
  await click('.examples')
  await click('.swap')
  assert.equal(await text('.converted'),'USD 1.25')
  await page.selectOption('.pay','EUR')
  await click('.save-pair')
  await click('.past > summary')
  await page.waitForSelector('.converter svg path',{state:'attached'})
  await widths('currency')
  await page.reload()
  await click('.pairs button')
  assert.equal(await text('.converted'),'USD 1,250.00')
  await click('.save-pair')
  assert.equal(await page.locator('.pairs button').count(),0)
  ratesDown=true
  await page.evaluate(()=>{window.now+=3600000})
  await click('.back')
  await click('.choice[href="/currency-converter/"]')
  await page.waitForSelector('.converter:visible')
  await page.waitForSelector('.market-status[data-kind=warning]:visible')
  assert.match(await text('.converter .converted'),/USD/)
  await page.evaluate(()=>{window.now+=31*86400000})
  await click('.back')
  await click('.choice[href="/currency-converter/"]')
  await page.waitForSelector('.market-status[data-kind=error]:visible')
  assert(await page.isHidden('.converter'))
  ratesDown=false
  await click('.retry:visible')
  await page.waitForSelector('.converter:visible')
  console.log('Shared rates, fee comparisons, conversion, history, favourites and recovery passed')

  await page.goto(base+'/')
  await click('.choice[href="/weather-forecast/"]')
  const search=async value=>{
    await page.fill('.city-search input',value)
    await click('.city-search button')
    await page.waitForSelector('.city-search button:enabled')
  }
  assert.equal(forecasts+searches,0)
  await search('Unknown')
  assert.match(await text('.lookup-status'),/No matches/)
  await search('Bengaluru')
  assert.equal(await page.locator('.matches img').count(),0)
  await click('.matches button:first-child')
  await page.waitForSelector('.week button')
  assert.equal(await page.locator('.week button').count(),7)
  assert.equal(await page.locator('.hourly tbody tr').count(),24)
  assert.match(await text('.suggestion'),/09:00–11:00/)
  await click('.week button:nth-child(2)')
  assert.match(await text('.suggestion'),/06:00–08:00/)
  await page.selectOption('.wind','5')
  assert.match(await text('.suggestion'),/No upcoming/)
  await page.selectOption('.units','imperial')
  assert.match(await text('.outbound'),/68 °F/)
  await page.selectOption('.departure','16')
  await page.selectOption('.return','19')
  await widths('weather')
  await page.reload()
  await page.waitForSelector('.week button')
  assert.equal(forecasts,1)
  const check=async()=>{
    await click('.forecast-place button')
    await page.waitForSelector('.forecast-place button:enabled')
  }
  const advance=h=>page.evaluate(n=>{window.now+=n*3600000},h)
  await advance(1)
  await check()
  assert.equal(forecasts,2)
  await advance(1)
  offline=true
  await check()
  assert.match(await text('.forecast-state'),/Outdated/)
  assert.equal(await page.locator('.fits').count(),0)
  assert.match(await text('.suggestion'),/Update/)
  await check()
  assert.equal(forecasts,3)
  await advance(5)
  await check()
  assert(await page.isHidden('.forecast'))
  assert.equal(forecasts,4)
  assert.deepEqual(errors,[])
  console.log('City search, units, local times, cache reuse, expiry, failures and all layouts passed')
}

chromium.launch({channel:'msedge'}).then(async browser=>{
  try {await run(browser)} finally {await browser.close();server.close()}
}).catch(error=>{console.error(error);process.exitCode=1})
