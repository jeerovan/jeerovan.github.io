// Synthetic browser inputs only. Pass a scratch folder outside the site.
const {chromium} = require('playwright-core')
const {crc32} = require('node:zlib')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})

// Read the central directory independently and validate every stored entry.
function unpack(zip) {
  const files = new Map()
  const end = zip.length-22
  assert.equal(zip.readUInt32LE(end),0x06054b50)
  let pos = zip.readUInt32LE(end+16)
  const count = zip.readUInt16LE(end+10)
  for (let i=0;i<count;i++) {
    assert.equal(zip.readUInt32LE(pos),0x02014b50)
    assert.equal(zip.readUInt16LE(pos+10),0)
    const local = zip.readUInt32LE(pos+42)
    assert.equal(zip.readUInt32LE(local),0x04034b50)
    const nameSize = zip.readUInt16LE(pos+28)
    const name = zip.toString('utf8',pos+46,pos+46+nameSize)
    assert.match(name,/^[\w-]+\.[a-z]+$/)
    assert.equal(name,zip.toString('utf8',local+30,local+30+nameSize))
    const start = local+30+nameSize
    const data = zip.subarray(start,start+zip.readUInt32LE(pos+24))
    assert.equal(crc32(data),zip.readUInt32LE(pos+16))
    files.set(name,data)
    pos += 46+nameSize
  }
  assert.equal(files.size,count)
  assert.equal(pos,end)
  return files
}

async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port
  const page = await browser.newPage({viewport:{width:360,height:800},hasTouch:true})
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  // Blob URLs for local decoding and downloads inherit this same origin.
  page.on('request',r=>{
    if (new URL(r.url()).origin!==base || r.method()!=='GET') errors.push(r.method()+' '+r.url().slice(0,22))
  })
  const pick = file => page.setInputFiles('.favicon input[type=file]',file)
  const ready = () => page.waitForSelector('#icon-download:enabled')
  const capture = async name => {
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:path.join(dir,name+'.png'),fullPage:true})
  }
  const download = async name => {
    const [result] = await Promise.all([page.waitForEvent('download'),page.click('#icon-download')])
    assert.equal(result.suggestedFilename(),'favicons.zip')
    const file = path.join(dir,name+'.zip')
    await result.saveAs(file)
    return unpack(fs.readFileSync(file))
  }
  await page.goto(base+'/')
  await capture('home')
  await page.click('.choice[href="/favicon-generator/"]')
  await capture('picker')
  await pick('favicon.svg')
  await ready()
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:850})
    await capture('ready-'+width)
  }
  await page.fill('.favicon [name=site]','My Café')
  assert(await page.isDisabled('#icon-download'))
  const files = await download('favicon')
  assert.equal(files.size,15)
  const manifest = JSON.parse(files.get('site.webmanifest'))
  assert.equal(manifest.name,'My Café')
  assert.deepEqual(manifest.icons.map(icon=>icon.purpose),['any','any','maskable'])
  for (const icon of manifest.icons) assert(files.has(icon.src))
  const readme = files.get('README.txt').toString()
  const links = [...readme.matchAll(/^<(?:link|meta) .*?(?:href|content)="\/([^"]+)"/gm)]
  assert.equal(links.length,10)
  for (const [,name] of links) assert(files.has(name),name)
  assert(readme.includes('<link rel="apple-touch-icon"') && readme.includes('/project/'))
  const ico = files.get('favicon.ico')
  assert.equal(ico.readUInt16LE(4),3)
  assert.deepEqual([6,22,38].map(i=>ico[i]),[16,32,48])
  const mask = files.get('safari-pinned-tab.svg').toString()
  assert(mask.includes('viewBox="0 0 16 16"') && mask.includes('d="M'))
  // The source has a star inside a rounded tile. The mask should retain the star.
  const pin = await page.locator('.icon-previews img').evaluate(async img=>{
    await img.decode()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img,0,0,32,32)
    return [ctx.getImageData(16,16,1,1).data[3],ctx.getImageData(5,11,1,1).data[3]]
  })
  assert.deepEqual(pin,[255,0])
  const images = [...files].filter(([name])=>/\.(png|ico|svg)$/.test(name))
  const decoded = await page.evaluate(async inputs=>{
    const sizes = {}
    for (const [name,uri] of inputs) {
      const image = new Image()
      image.src = uri
      await image.decode()
      sizes[name] = [image.naturalWidth,image.naturalHeight]
    }
    return sizes
  },images.map(([name,data])=>[name,'data:image/'+({ico:'x-icon',png:'png',svg:'svg+xml'})[name.split('.')[1]]+';base64,'+data.toString('base64')]))
  for (const [name] of images) if (name.endsWith('.png')) {
    const size = name==='apple-touch-icon.png' ? 180 : Number(name.match(/-(\d+)x/)[1])
    assert.deepEqual(decoded[name],[size,size])
  }
  console.log('ZIP directory, checksums, installation paths, embedded images and manifest passed.')
  await pick('tests/baseline/converted.jpg')
  await ready()
  const corner = () => page.locator('.favicon .tabs canvas').first().evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3])
  assert.equal(await corner(),0)
  await page.selectOption('.favicon [name=framing]','crop')
  await ready()
  assert.equal(await corner(),255)
  await pick({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('broken')})
  await page.waitForSelector('.favicon [data-kind=error]')
  assert(await page.isEnabled('#icon-download'))
  await page.click('.back')
  await page.click('.choice[href="/favicon-generator/"]')
  assert.equal(await page.innerText('#icon-name'),'converted.jpg')
  await page.click('#icon-clear')
  assert(await page.isHidden('#icon-download'))
  await page.goto(base+'/favicon-generator/')
  await pick('favicon-96x96.png')
  await ready()
  await page.check('.favicon [name=fill]')
  await ready()
  assert.equal(await corner(),255)
  assert.deepEqual(errors,[])
  console.log('Fitting, cropping, transparency, error recovery, navigation and local requests passed.')
}

chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
