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
const paths = [
  '/','/private-video-call/','/remote-camera/','/screen-sharing/','/shared-whiteboard/','/shared-clipboard/','/file-transfer/','/world-podcasts/','/sound-library/','/wildlife-explorer/','/free-audiobooks/','/food-scanner/','/online-radio/','/gold-silver-prices/','/currency-converter/','/weather-forecast/',
  '/image-editor/','/pdf-editor/','/collage-maker/','/favicon-generator/',
  '/qr-code-scanner/','/qr-code-generator/','/word-counter/','/color-picker/',
  '/gif-maker/','/signature-maker/','/invoice-generator/','/meme-generator/',
  '/barcode-generator/','/audio-cutter/','/voice-recorder/','/resume-builder/','/video-maker/',
  '/text-compare/','/ocr-text-extractor/','/voice-and-text-translator/','/live-speech-translator/','/audio-video-transcription/','/subtitle-editor/','/text-to-speech/',
  '/video-translator-and-dubbing/','/vocal-remover-and-audio-splitter/',
  '/audio-noise-remover/',
  '/ai-image-upscaler/',
  '/ai-object-remover/',
  '/fill-and-sign-pdf/',
  '/document-scanner/',
  '/pdf-to-word/',
  '/csv-editor/',
  '/markdown-editor/','/mermaid-diagram-editor/','/chart-maker/',
  '/pdf-compressor/',
  '/word-to-pdf/'
]

async function checkHeading(page,path) {
  const back=page.locator('.back[href="/"][aria-label="Back to home"]')
  assert.equal(await page.locator('header a, nav a, .back').count(),1,path)
  const arrow=await back.boundingBox()
  const title=await page.locator('h1').boundingBox()
  assert(arrow && arrow.width>=44 && arrow.height>=44,path)
  assert(arrow.x+arrow.width<title.x && title.x+title.width<=page.viewportSize().width,path)
  assert(Math.abs((arrow.y+arrow.height/2)-(title.y+title.height/2))<1,path)
}

async function inspect(page,path,interactive=false) {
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
  const links = await page.locator('a[href^="/"]:not([href^="/assets/"])').evaluateAll(anchors=>anchors.map(a=>a.pathname))
  for (const target of links) {
    assert(paths.includes(target),`Unexpected internal link on ${path} to ${target}`)
  }
  if(path==='/ocr-text-extractor/') assert.equal(title,'OCR')
  else assert(title.includes('Jeerovan'))
  assert(description.length>60)
  assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(),0)
  assert.equal(await page.locator('h1:visible').count(),1)
  if (path==='/') {
    assert.equal(await page.locator('.back').count(),0)
    assert(await page.isVisible('header .brand'))
    assert(await page.isVisible('header a[href="https://jeero.one"][target="_blank"][rel~="noopener"]'))
    assert(await page.isVisible('header a[href="https://github.com/jeerovan"]'))
    for (const target of paths.slice(1)) assert(await page.isVisible('.choice[href="'+target+'"]'))
  } else {
    assert.equal(data.offers.price,0)
    assert(await page.isVisible('#guide summary'))
    assert(await page.locator('#guide p').count()>=2,path)
    await checkHeading(page,path)
    if (interactive && path==='/voice-and-text-translator/') {
      await page.waitForSelector('.tr-pair')
    } else {
      assert(await page.getByText(description,{exact:true}).isVisible(),path)
    }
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
  assert.deepEqual(await plain.locator('loc').allTextContents(),paths.map(path=>origin+path))
  const verification = 'google5137161877a4dc1d.html'
  assert.equal((await (await plain.request.get(base+'/'+verification)).text()).trim(),'google-site-verification: '+verification)
  const pages = new Map()
  for (const path of paths) {
    const response = await plain.goto(base+path)
    assert.equal(response.status(),200)
    pages.set(path,await inspect(plain,path))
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
    if(['/private-video-call/','/remote-camera/','/screen-sharing/','/shared-whiteboard/','/shared-clipboard/','/file-transfer/','/world-podcasts/','/sound-library/','/wildlife-explorer/','/free-audiobooks/','/food-scanner/','/online-radio/','/gold-silver-prices/','/currency-converter/','/weather-forecast/'].includes(path)) await page.waitForSelector('.dashboard:visible')
    if(path==='/live-speech-translator/') await page.waitForSelector('.live-speech [data-listen]')
    if(path==='/audio-video-transcription/') await page.waitForSelector('.transcription [data-pick]')
    if(path==='/subtitle-editor/') await page.waitForSelector('.subtitles [data-s="open"]')
    if(path==='/text-to-speech/') await page.waitForSelector('.tts-studio textarea')
    if(path==='/video-translator-and-dubbing/') await page.waitForSelector('.dubbing [data-pick]')
    if(path==='/vocal-remover-and-audio-splitter/') await page.waitForSelector('.separator [data-pick]')
    if(path==='/audio-noise-remover/') await page.waitForSelector('.noise [data-pick]')
    if(path==='/voice-recorder/') await page.waitForSelector('.recorder [data-local=start]')
    if(path==='/ai-image-upscaler/') await page.waitForSelector('.upscale [data-pick]')
    if(path==='/ai-object-remover/') await page.waitForSelector('.remover [data-pick]')
    if(path==='/word-to-pdf/') await page.waitForSelector('.wordpdf [data-pick]')
    if(path==='/pdf-compressor/') await page.waitForSelector('.compress [data-pick]')
    if(path==='/csv-editor/') await page.waitForSelector('.csv [data-pick]')
    if(['/markdown-editor/','/mermaid-diagram-editor/','/chart-maker/'].includes(path)) await page.waitForSelector('.studio:visible textarea')
    if(path==='/pdf-to-word/') await page.waitForSelector('.pdfword [data-pick]')
    if(path==='/document-scanner/') await page.waitForSelector('.scanner [data-pick]')
    if(path==='/fill-and-sign-pdf/') await page.waitForSelector('.fill [data-pick]')
    assert.deepEqual(await inspect(page,path,true),pages.get(path))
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
  for (const path of paths.slice(1)) {
    await page.click('.choice[href="'+path+'"]')
    await verify(path)
    await page.click('.back')
    await verify('/')
  }
  await page.goBack()
  await verify(paths.at(-1))
  await page.goForward()
  await verify('/')
  await page.goto(base+'/image-editor/index.html?source=test#photo')
  await page.waitForURL(base+'/image-editor/?source=test#photo')
  assert.deepEqual(await inspect(page,'/image-editor/',true),pages.get('/image-editor/'))
  assert.deepEqual(errors,[])
  console.log('Page titles, descriptions, canonical links and JSON-LD matched through navigation and history.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
