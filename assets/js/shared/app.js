import {imageEditor} from '../image/editor.js'
import {pdfEditor} from '../pdf/editor.js'
import {collageEditor} from '../image/collage.js'
import {batchEditor} from '../image/batch.js'

const icons = {
  collage: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="11" y="9" width="66" height="62" rx="3" fill="var(--surface)"/>
    <path d="M16 14h29v52H16zM50 14h22v22H50zM50 41h22v25H50z"/>
    <circle cx="36" cy="24" r="4" fill="var(--surface)"/>
    <path d="M16 47 26 33 45 56V66H16ZM50 63l9-12 5 6 8-9v18H50Z" fill="var(--action)"/>
  </svg>`,
  image: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="17" y="14" width="54" height="52" rx="2"/>
    <circle cx="54" cy="30" r="6" fill="var(--surface)"/>
    <path d="M17 54 35 32 51 51 58 43 71 57V66H17Z" fill="var(--action)"/>
    <path d="M8 14H80M8 66H80M17 5V75M71 5V75" fill="none"/>
  </svg>`,
  pdf: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <g transform="rotate(-9 34 34)"><rect x="12" y="8" width="42" height="55" rx="2"/>
      <path d="M20 26H44M20 32H44M20 38H42M20 44H31M22 18l3-2v6" fill="none"/></g>
    <g transform="rotate(7 55 45)"><rect x="34" y="17" width="42" height="55" rx="2" fill="var(--surface)"/>
      <path d="M42 36H67M42 42H67M42 48H67M42 54H60M42 26c0-5 8-3 4 1l-4 4h6" fill="none"/></g>
  </svg>`
}

const workspace = document.querySelector('#workspace')
const nav = document.querySelector('nav')
const sections = {}
for (const key of ['home','image','collage','pdf']) {
  const section = document.createElement('section')
  section.hidden = true
  sections[key] = section
  workspace.append(section)
}
sections.home.innerHTML = `
  <h1>Utilities</h1>
  <div class="choices">
    <a href="/image/" class="choice">${icons.image}<span><strong>Image</strong>Crop, resize and fit a photo.</span></a>
    <a href="/pdf/" class="choice">${icons.pdf}<span><strong>PDF</strong>Split files or turn photos into PDFs.</span></a>
    <a href="/collage-maker/" class="choice">${icons.collage}<span><strong>Collage Maker</strong>Combine photos and text.</span></a>
  </div>
  <p>Your files stay on your device.</p>`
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
  document.title = title.textContent + ' · Jeerovan'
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
const routes = new Map([
  ['/','home'], ['/tests/home.html','home'], ['/image/','image'], ['/pdf/','pdf'], ['/collage-maker/','collage']
])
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
