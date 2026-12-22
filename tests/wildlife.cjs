const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const server=require('./server.cjs')
async function run(browser,base) {
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(/^https:/,route=>route.abort())
  const button=name=>page.getByRole('button',{name,exact:true})
  const layout=async()=>{
    for(const width of [320,390,1100]) {
      await page.setViewportSize({width,height:844})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
    }
  }
  await page.goto(base+'/')
  await page.locator('.choice[href="/wildlife-explorer/"]').click()
  const cards=page.locator('.wild-card')
  await cards.first().waitFor()
  assert(await cards.count()>=6)
  await page.waitForFunction(()=>document.querySelector('.wild-card img')?.naturalWidth>0)
  await cards.first().locator('.mark-seen').click()
  await button('My checklist').click()
  assert.equal(await cards.count(),1)
  await page.reload()
  await button('My checklist').click()
  assert.equal(await cards.count(),1)
  await button('Explore').click()
  await page.selectOption('.wild-country','IN')
  await page.getByText(/GBIF is unavailable/).waitFor()
  await layout()
  console.log('Local field guide, checklist, catalog outage and responsive layouts passed')
  await page.context().grantPermissions(['geolocation'],{origin:base})
  await page.context().setGeolocation({latitude:12.97162,longitude:77.59623})
  let params
  await page.route('https://api.gbif.org/**',route=>{
    params=new URL(route.request().url()).searchParams
    const row={speciesKey:123,key:444,decimalLatitude:12.9,decimalLongitude:77.6,countryCode:'IN',species:'Test bird',media:[{
      creator:'Test author',license:'http://creativecommons.org/licenses/by/4.0/',
      identifier:'https://inaturalist-open-data.s3.amazonaws.com/photos/123/original.jpg'}]}
    return route.fulfill({json:params.has('facet')?{count:21,facets:[{field:'MONTH',counts:[{name:'5',count:21}]}]}:
      {results:[row,{...row,key:445},{...row,key:446,speciesKey:124,media:[{...row.media[0],license:'Restricted'}]}],count:3}})
  })
  await page.selectOption('.wild-group','Birds')
  await page.selectOption('.wild-month','8')
  await button('Near me').click()
  await page.getByRole('heading',{name:'Test bird'}).waitFor()
  assert.equal(await cards.count(),1)
  assert.equal(params.get('taxonKey'),'212')
  assert.equal(params.get('month'),'8')
  assert.equal(params.get('decimalLatitude'),'12.8,13.2')
  assert(!params.has('country'))
  await page.locator('.wild-card summary').click()
  await page.locator('.season').waitFor()
  assert.equal(await page.locator('.season span').nth(4).getAttribute('title'),'May · 21')
  await page.locator('.wildlife .zoom-in').click()
  await page.locator('.wildlife .radio-world.zoomed').waitFor()
  await layout()
  console.log('Approximate geolocation, map zoom, filters, photo licensing, deduplication and season totals passed')
  assert.deepEqual(errors,[])
}
;(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch({channel:'msedge'})
  try {await run(browser,'http://127.0.0.1:'+server.address().port)}
  finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
