import {imageEditor} from '../image/editor.js'
import {pdfEditor} from '../pdf/editor.js'
import {collageEditor} from '../image/collage.js'
import {batchEditor} from '../image/batch.js'
import {pages,icons,metadata,homeContent} from './pages.mjs'

const workspace = document.querySelector('#workspace')
const nav = document.querySelector('nav')
const sections = {}
for (const key of Object.keys(pages)) {
  const section = document.createElement('section')
  section.hidden = true
  sections[key] = section
}
sections.home.innerHTML = homeContent()
sections.image.innerHTML = '<h1>Image</h1><div class="editor"></div><details id="batch"></details>'
sections.collage.innerHTML = '<h1>Collage Maker</h1><div class="editor"></div>'

function sendPhotos(files,turns) {
  if (pdf.load(files,true,turns)) navigate('/pdf/')
}
const image = imageEditor(sections.image.querySelector('.editor'),icons.image,sendPhotos)
const batch = batchEditor(sections.image.querySelector('#batch'),sendPhotos)
let collage
const pdf = pdfEditor(sections.pdf,icons.pdf,async (file,signal) => {
  signal.addEventListener('abort', image.cancel, {once:true})
  try {
    if (await image.load(file)) {
      signal.throwIfAborted()
      navigate('/image/')
    }
  } finally {
    signal.removeEventListener('abort',image.cancel)
  }
})

workspace.replaceChildren(...Object.values(sections))

let current
const positions = {}
function display() {
  if (location.pathname.endsWith('/index.html')) {
    history.replaceState(null,'',location.pathname.slice(0,-10) + location.hash)
  }
  if (location.pathname === '/image/' && location.hash === '#collage') {
    history.replaceState(null,'','/collage-maker/')
  }
  const next = routes.get(location.pathname) || 'home'
  if (current === next) return
  if (next === 'collage' && !collage) collage = collageEditor(sections.collage.querySelector('.editor'),sendPhotos)
  if (current) {
    positions[current] = {y:scrollY,focus:document.activeElement}
    if (current === 'image') {
      image.cancel()
      batch.cancel()
    }
    if (current === 'pdf') pdf.cancel()
    if (current === 'collage') collage.cancel()
  }
  nav.hidden = next === 'home'
  for (const link of nav.querySelectorAll('a')) {
    if (link.pathname === location.pathname) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  for (const [key,section] of Object.entries(sections)) section.hidden = next !== key
  const title = sections[next].querySelector('h1')
  const meta = metadata(next)
  document.title = meta.title
  const canonical = document.querySelector('link[rel=canonical]')
  if (canonical) {
    canonical.href = meta.url
    document.querySelector('meta[name=description]').content = meta.description
    document.querySelector('script[type="application/ld+json"]').textContent = JSON.stringify(meta.data)
  }
  title.tabIndex = -1
  if (current) {
    const last = positions[next]
    const focus = last?.focus
    const target = focus?.getClientRects().length && sections[next].contains(focus) ? focus : title
    target.focus({preventScroll:true})
    window.scrollTo(0,last?.y || 0)
  }
  current = next
}

function navigate(url) {
  if (new URL(url,location.href).href === location.href) return
  history.pushState(null,'',url)
  display()
}
const routes = new Map(Object.entries(pages).map(([key,page]) => [page.path,key]))
routes.set('/tests/home.html','home')
document.addEventListener('click',event => {
  const link = event.target.closest('a')
  if (!link || link.target || link.hasAttribute('download') || event.button || event.defaultPrevented ||
      event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || link.origin !== location.origin ||
      !routes.has(link.pathname)) return
  event.preventDefault()
  navigate(link.href)
})
history.scrollRestoration = 'manual'
window.addEventListener('popstate',display)
display()
