// Check the HTML GitHub Pages serves and the same pages after in-tab navigation.
const assert = require('node:assert/strict')
const {chromium} = require('playwright-core')
const server = require('./server.cjs')
const origin = 'https://jeerovan.github.io'
const paths = ['/','/image/','/pdf/','/collage-maker/']

async function inspect(page,path) {
  const title = await page.title()
  const description = await page.locator('meta[name=description]').getAttribute('content')
  const canonical = await page.locator('link[rel=canonical]').getAttribute('href')
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
  assert.equal(canonical,origin+path)
  assert.equal(data.url,canonical)
  assert.equal(data.description,description)
  assert.equal(data['@type'],path==='/' ? 'WebSite' : 'WebApplication')
  assert(title.includes('Jeerovan') && description.length>60)
  assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(),0)
  assert.equal(await page.locator('h1:visible').count(),1)
  if (path==='/') {
    for (const target of paths.slice(1)) assert(await page.isVisible('.choice[href="'+target+'"]'))
  } else {
    assert(await page.getByText(description,{exact:true}).isVisible())
    assert(await page.isVisible('nav .back[href="/"]'))
  }
  return {title,description,canonical,data}
}

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port
  const plain = await browser.newPage({javaScriptEnabled:false})
  const robots = await (await plain.request.get(base+'/robots.txt')).text()
  assert.match(robots,/User-agent: \*\s+Allow: \/\s/)
  assert(robots.includes('Sitemap: '+origin+'/sitemap.xml'))
  await plain.goto(base+'/sitemap.xml')
  assert.deepEqual(await plain.locator('loc').allTextContents(),paths.map(path=>origin+path))
  const pages = new Map()
  for (const path of paths) {
    const response = await plain.goto(base+path)
    assert.equal(response.status(),200)
    pages.set(path,await inspect(plain,path))
  }
  for (const field of ['title','description']) {
    assert.equal(new Set([...pages.values()].map(info=>info[field])).size,paths.length)
  }
  console.log('Crawler rules, sitemap and static pages passed with JavaScript disabled.')
  const page = await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(5000)
  const verify = async path => {
    await page.waitForURL(base+path)
    await page.waitForSelector('#workspace section:visible')
    assert.deepEqual(await inspect(page,path),pages.get(path))
  }
  await page.goto(base+'/')
  await verify('/')
  await page.click('.choice[href="/image/"]')
  await verify('/image/')
  await page.click('nav a[href="/pdf/"]')
  await verify('/pdf/')
  await page.click('nav a[href="/collage-maker/"]')
  await verify('/collage-maker/')
  await page.goBack()
  await verify('/pdf/')
  await page.goForward()
  await verify('/collage-maker/')
  await page.click('.back')
  await verify('/')
  console.log('Page titles, descriptions, canonical links and JSON-LD matched through navigation and history.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
