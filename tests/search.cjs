// Check the HTML GitHub Pages serves and the same pages after in-tab navigation.
const assert = require('node:assert/strict')
const {chromium} = require('playwright-core')
const server = require('./server.cjs')
const origin = 'https://jeerovan.github.io'
const icons = {
  '/favicon.ico':'icon',
  '/favicon-96x96.png':'icon',
  '/favicon.svg':'icon',
  '/apple-touch-icon.png':'apple-touch-icon',
  '/safari-pinned-tab.svg':'mask-icon'
}
const paths = ['/','/image/','/pdf/','/collage-maker/','/favicon/','/qr-scanner/','/qr-generator/','/word-counter/','/color-picker/','/gif-maker/','/signature-maker/','/invoice-generator/','/meme-generator/','/barcode-generator/','/audio-cutter/']
const standalone = '/css-animations.html'

async function inspect(page,path) {
  for (const [href,rel] of Object.entries(icons)) {
    assert.equal(await page.locator(`head link[rel="${rel}"][href="${href}"]`).count(),1)
  }
  const title = await page.title()
  const description = await page.locator('meta[name=description]').getAttribute('content')
  const canonical = await page.locator('link[rel=canonical]').getAttribute('href')
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
  assert.equal(canonical,origin+path)
  assert.equal(data.url,canonical)
  assert.equal(data.description,description)
  assert.equal(data['@type'],path==='/' ? 'WebSite' : 'WebApplication')
  const tag = property=>page.locator('meta[property="og:'+property+'"]').getAttribute('content')
  assert.equal(await tag('title'),title)
  assert.equal(await tag('description'),description)
  assert.equal(await tag('url'),canonical)
  assert.equal(await tag('image'),data.image)
  assert.equal(new URL(data.image).origin,origin)
  assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute('content'),'summary_large_image')
  assert.equal(await page.locator('a:not([href])').count(),0)
  assert(title.includes('Jeerovan') && description.length>60)
  assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(),0)
  assert.equal(await page.locator('h1:visible').count(),1)
  if (path==='/') {
    for (const target of paths.slice(1)) assert(await page.isVisible('.choice[href="'+target+'"]'))
  } else {
    assert.equal(data.offers.price,0)
    assert(await page.isVisible('#guide summary'))
    assert.equal(await page.locator('#guide p').count(),2)
    for (const target of paths) assert(await page.isVisible('nav a[href="'+target+'"]'))
    assert(await page.getByText(description,{exact:true}).isVisible())
    assert(await page.isVisible('nav .back[href="/"]'))
  }
  return {title,description,canonical,data,heading:await page.locator('h1:visible').textContent(),guide:await page.locator('#guide').textContent()}
}

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port
  const plain = await browser.newPage({javaScriptEnabled:false})
  const robots = await (await plain.request.get(base+'/robots.txt')).text()
  assert.match(robots,/User-agent: \*\s+Allow: \/\s/)
  assert(robots.includes('Sitemap: '+origin+'/sitemap.xml'))
  await plain.goto(base+'/sitemap.xml')
  assert.deepEqual(await plain.locator('loc').allTextContents(),[...paths,standalone].map(path=>origin+path))
  const verification = 'google5137161877a4dc1d.html'
  assert.equal((await (await plain.request.get(base+'/'+verification)).text()).trim(),'google-site-verification: '+verification)
  assert.equal((await plain.goto(base+standalone)).status(),200)
  assert.equal(await plain.locator('link[rel=canonical]').getAttribute('href'),origin+standalone)
  assert(await plain.isVisible('a[href="/"]'))
  assert((await plain.locator('meta[name=description]').getAttribute('content')).length>60)
  await plain.goto(base+'/pdf-and-image-converter/')
  await plain.waitForURL(base+'/pdf/')
  const pages = new Map()
  for (const path of paths) {
    const response = await plain.goto(base+path)
    assert.equal(response.status(),200)
    pages.set(path,await inspect(plain,path))
    if (path==='/image/') assert.equal(await plain.locator('#guide a[href="'+standalone+'"]').count(),1)
    const preview = await plain.request.get(base+new URL(pages.get(path).data.image).pathname)
    assert.equal(preview.headers()['content-type'],'image/png')
    const png = await preview.body()
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630])
  }
  for (const field of ['title','description','heading']) {
    assert.equal(new Set([...pages.values()].map(info=>info[field])).size,paths.length)
  }
  console.log('Crawler rules, sitemap and static pages passed with JavaScript disabled.')
  const page = await browser.newPage({viewport:{width:390,height:844}})
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(5000)
  const verify = async path => {
    await page.waitForURL(base+path)
    await page.waitForSelector('#workspace section:visible')
    assert.deepEqual(await inspect(page,path),pages.get(path))
  }
  await page.goto(base+'/')
  await verify('/')
  const dimensions = await page.evaluate(async paths=>{
    return Promise.all(paths.map(async src=>{
      const icon = new Image()
      icon.src = src
      await icon.decode()
      return [icon.naturalWidth,icon.naturalHeight]
    }))
  },Object.keys(icons))
  const sizes = Object.fromEntries(Object.keys(icons).map((src,i)=>[src,dimensions[i]]))
  assert.deepEqual(sizes['/apple-touch-icon.png'],[180,180])
  assert.deepEqual(sizes['/favicon-96x96.png'],[96,96])
  const ico = await (await page.request.get(base+'/favicon.ico')).body()
  assert.equal(ico.readUInt16LE(2),1)
  assert.equal(ico.readUInt16LE(4),3)
  assert.deepEqual([6,22,38].map(pos=>[ico[pos],ico[pos+1]]),[[16,16],[32,32],[48,48]])
  console.log('Browser favicons, Apple touch icon and pinned-tab mask loaded.')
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
  await page.click('nav a[href="/favicon/"]')
  await verify('/favicon/')
  await page.click('nav a[href="/qr-scanner/"]')
  await verify('/qr-scanner/')
  await page.click('nav a[href="/qr-generator/"]')
  await verify('/qr-generator/')
  await page.click('nav a[href="/word-counter/"]')
  await verify('/word-counter/')
  await page.click('nav a[href="/color-picker/"]')
  await verify('/color-picker/')
  await page.click('nav a[href="/gif-maker/"]')
  await verify('/gif-maker/')
  await page.click('nav a[href="/signature-maker/"]')
  await verify('/signature-maker/')
  await page.click('nav a[href="/invoice-generator/"]')
  await verify('/invoice-generator/')
  await page.click('nav a[href="/meme-generator/"]')
  await verify('/meme-generator/')
  await page.click('nav a[href="/barcode-generator/"]')
  await verify('/barcode-generator/')
  await page.click('nav a[href="/audio-cutter/"]')
  await verify('/audio-cutter/')
  await page.click('.back')
  await verify('/')
  assert.deepEqual(errors,[])
  console.log('Page titles, descriptions, canonical links and JSON-LD matched through navigation and history.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
