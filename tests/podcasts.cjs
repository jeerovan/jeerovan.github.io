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
  await page.locator('.choice[href="/world-podcasts/"]').click()
  const shows=page.locator('.pod-shows button')
  await shows.first().waitFor()
  assert(await shows.count()>=8)
  const q=page.locator('.pod-query')
  await q.fill('https://feeds.example/test.xml')
  await button('Search').click()
  await page.getByText(/Cannot reach/).waitFor()
  await page.route('https://feeds.example/test.xml',r=>r.fulfill({contentType:'application/rss+xml',body:`<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Sample show</title>
    <language>en-US</language><itunes:author>Sample author</itunes:author>
    <item><title>First</title><description><![CDATA[<em>Real words</em><img src=x>]]></description>
      <itunes:duration>01:18</itunes:duration><enclosure url="https://audio.example/sample.wav" type="audio/wav"/></item>
    <item><title>Long episode</title><itunes:duration>01:11:10</itunes:duration><enclosure url="https://audio.example/long.wav" type="audio/wav"/></item>
    <item><title>Bad link</title><enclosure url="javascript:void(0)" type="audio/mpeg"/></item>
    </channel></rss>`}))
  // A seekable 78-second recording avoids a network request or a bundled media dependency.
  const {waveHeader}=await import('../assets/js/audio/wave.mjs')
  const samples=78*8000
  const bytes=Buffer.concat([Buffer.from(waveHeader(samples,1,8000)),Buffer.alloc(samples*2)])
  await page.route('https://audio.example/**',r=>{
    const range=r.request().headers().range
    const start=parseInt(range?.split('=')[1])||0
    const headers={'Accept-Ranges':'bytes'}
    if(range) headers['Content-Range']='bytes '+start+'-'+(bytes.length-1)+'/'+bytes.length
    return r.fulfill({body:bytes.subarray(start),contentType:'audio/wav',status:range?206:200,headers})
  })
  await button('Search').click()
  await page.locator('.pod-detail h2').filter({hasText:'Sample show'}).waitFor()
  assert.equal(await page.locator('.pod-episode').count(),2)
  assert.equal(await page.locator('.pod-episode img').count(),0)
  await button('Follow').click()
  await page.selectOption('.pod-duration','short')
  assert.equal(await page.locator('.pod-episode').count(),1)
  await page.locator('.pod-episode button').first().click()
  const playing=()=>page.waitForFunction(()=>document.querySelector('.podcasts audio')?.currentTime>0)
  await playing()
  await page.selectOption('.pod-speed','1.5')
  await page.locator('.podcasts audio').evaluate(a=>{a.currentTime=21;a.pause()})
  await page.locator('.pod-episode button').filter({hasText:'Resume'}).waitFor()
  await page.unroute('https://feeds.example/test.xml')
  await page.reload()
  await button('Following').click()
  await shows.filter({hasText:'Sample show'}).first().click()
  await page.getByText(/Saved episodes/).waitFor()
  await button('Resume').click()
  await playing()
  await page.waitForFunction(()=>document.querySelector('.podcasts audio').currentTime>=20)
  await layout()
  await page.locator('.back').click()
  assert(await page.locator('.podcasts audio').evaluate(a=>a.paused))
  console.log('RSS import, enclosures, episode duration, playback, follows, cached episodes, resume and navigation passed')
  await page.goBack()
  await page.locator('.pod-tools summary').click()
  const [download]=await Promise.all([page.waitForEvent('download'),button('Export OPML').click()])
  const xml=require('node:fs').readFileSync(await download.path(),'utf8')
  assert.match(xml,/xmlUrl="https:\/\/feeds.example\/test.xml"/)
  await page.setInputFiles('.pod-tools input',{name:'list.opml',mimeType:'application/xml',
    buffer:Buffer.from(xml.replace('</body>','<outline xmlUrl="https://other.example/rss" text="Second"/><outline xmlUrl="file:///missing"/></body>'))})
  await page.getByText(/Added 1 subscriptions/).waitFor()
  assert.equal(await shows.count(),2)
  await shows.filter({hasText:'Second'}).click()
  await page.getByText(/Cannot reach/).waitFor()
  await button('Unfollow').click()
  await button('Following').click()
  assert.equal(await shows.count(),1)
  await page.route('https://itunes.apple.com/**',route=>{
    const url=new URL(route.request().url())
    assert.equal(url.searchParams.get('country'),'gb')
    return route.fulfill({json:{results:url.pathname==='/search'?
      [{collectionId:123,collectionName:'From catalog',feedUrl:'https://publisher.example/show'}]:
      [{trackName:'From lookup',episodeUrl:'https://audio.example/sample.wav',trackTimeMillis:25000}]}})
  })
  await page.selectOption('.pod-country','gb')
  await q.fill('Science')
  await button('Search').click()
  await shows.filter({hasText:'From catalog'}).click()
  await page.getByText(/Apple Podcasts episode list/).waitFor()
  await page.getByText('From lookup').waitFor()
  await button('Back to results').click()
  await shows.filter({hasText:'From catalog'}).waitFor()
  await layout()
  console.log('Portable OPML, duplicate filtering, unavailable feed removal and country-specific episode fallback passed')
  assert.deepEqual(errors,[])
}
;(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch({channel:'msedge'})
  try {await run(browser,'http://127.0.0.1:'+server.address().port)}
  finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
