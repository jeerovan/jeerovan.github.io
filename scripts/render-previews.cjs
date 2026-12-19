// Optional build step for the public link cards. Uses the Edge test environment.
const {chromium} = require('playwright-core')
const {mkdir,readFile} = require('node:fs/promises')
const {join} = require('node:path')

async function render() {
  const {pages,icons} = await import('../assets/js/shared/pages.mjs')
  const dir = join(__dirname,'../assets/previews')
  const tokens = await readFile(join(__dirname,'../assets/css/tokens.css'),'utf8')
  await mkdir(dir,{recursive:true})
  const browser = await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  try {
    const page = await browser.newPage({viewport:{width:1200,height:630}})
    for (const [key,item] of Object.entries(pages)) {
      if (process.argv.length>2 && !process.argv.slice(2).includes(key)) continue
      const title = key==='home' ? 'Free browser utilities' : item.heading || item.label
      const copy = item.summary || 'Image, PDF, collage, favicon, QR and text tools.'
      const artwork = icons[key] || ['image','pdf','generator','words'].map(id=>icons[id]).join('')
      await page.setContent(`<!doctype html><style>
        ${tokens}
        body { margin: 0; padding: 54px 70px }
        header,main,aside { display:flex; align-items:center }
        header { justify-content:space-between; border-bottom:2px solid var(--line); padding-bottom:24px;
          font:44px var(--title); letter-spacing:-1px }
        header span { color:var(--action); font:26px system-ui; letter-spacing:0 }
        main { height:438px; gap:28px }
        article { width:660px }
        h1 { margin:0; font:92px/1.04 var(--title); letter-spacing:-3.5px; text-wrap:balance }
        p { font:35px/1.32 system-ui; margin:26px 0 0; color:var(--secondary); text-wrap:balance }
        aside { flex:1; flex-wrap:wrap; justify-content:center }
        svg { width:100%; stroke:var(--action); stroke-width:1.8; fill:var(--selected); stroke-linejoin:round }
        svg:not(:only-child) { width:50% }
      </style>
      <header>✳ Jeerovan <span>jeerovan.github.io</span></header>
      <main><article><h1>${title}</h1><p>${copy}</p></article><aside>${artwork}</aside></main>`)
      if (await page.evaluate(()=>document.body.scrollHeight>630)) throw new Error('Overflow on '+key)
      await page.screenshot({path:join(dir,key+'.png')})
    }
  } finally { await browser.close() }
}
render()
