import {imageEditor} from '../image/editor.js'
import {pdfEditor} from '../pdf/editor.js'
import {collageEditor} from '../image/collage.js'
import {batchEditor} from '../image/batch.js'
import {wordCounter} from '../text/counter.js'
import {qrGenerator} from '../qr/generator.js'
import {qrReader} from '../qr/reader.js'
import {faviconEditor} from '../favicon/editor.js'
import {colorPicker,showPalette} from '../colors/picker.js'
import {gifMaker} from '../gif/editor.js'
import {signatureMaker} from '../signature/editor.js'
import {invoiceMaker} from '../invoice/editor.js'
import {memeMaker} from '../meme/editor.js'
import {barcodeMaker} from '../barcode/editor.js'
import {audioCutter} from '../audio/editor.js'
import {resumeBuilder} from '../resume/editor.js'
import {videoMaker} from '../video/editor.js'
import {textCompare} from '../compare/editor.js'
import {ocrEditor} from '../ocr/editor.js'
import {signatureFile} from '../invoice/files.js'
import {pages,icons,metadata,homeContent,homeLinks,pageHeading,guideContent} from './pages.mjs'

const workspace = document.querySelector('#workspace')
const header = document.querySelector('body > header')
const heading = document.querySelector('#page-heading')
const sections = {}
for (const key of Object.keys(pages)) {
  const section = document.createElement('section')
  section.hidden = true
  sections[key] = section
}
sections.home.innerHTML = homeContent()
sections.image.innerHTML = '<div class="editor"></div><details id="batch"></details>'
sections.collage.innerHTML = '<div class="editor"></div>'

function sendPhotos(files,turns) {
  if (pdf.load(files,true,turns)) navigate(pages.pdf.path)
}
const image = imageEditor(sections.image.querySelector('.editor'),icons.image,sendPhotos)
const batch = batchEditor(sections.image.querySelector('#batch'),sendPhotos)
let collage, favicon, qr, words, generator, colors, gif, signature, billing, meme, barcode, audio, resume, video, comparison, ocr, conversation
async function editImage(file,signal) {
  signal.addEventListener('abort', image.cancel, {once:true})
  try {
    if (await image.load(file)) {
      signal.throwIfAborted()
      navigate(pages.image.path)
    }
  } finally {
    signal.removeEventListener('abort',image.cancel)
  }
}
const pdf = pdfEditor(sections.pdf,icons.pdf,editImage)

workspace.replaceChildren(...Object.values(sections))

let current,connectionHub
let transcription,subtitles,studio,dubbing,separator
const localEditors={}
const handoffs={sounds:sendMix,noise:sendRecording,recorder:sendRecording,fill:()=>signature?.currentImage(),upscale:editImage,remover:editImage}
const openLocal={
  podcasts:async()=> (await import('../podcasts/editor.js')).podcasts,
  sounds:async()=> (await import('../sounds/editor.js')).sounds,
  wildlife:async()=> (await import('../wildlife/editor.js')).wildlife,
  books:async()=> (await import('../books/editor.js')).audiobooks,
  food:async()=> (await import('../food/editor.js')).foodScanner,
  radio:async()=> (await import('../radio/editor.js')).worldRadio,
  metals:async()=> (await import('../data/metals.js')).metals,
  currency:async()=> (await import('../data/currency.js')).currency,
  weather:async()=> (await import('../data/weather.js')).weather,
  recorder:async()=> (await import('../recorder/editor.js')).voiceRecorder,
  wordpdf:async()=> (await import('../wordpdf/editor.js')).wordPDF,
  compress:async()=> (await import('../compress/editor.js')).compressor,
  csv:async()=> (await import('../csv/editor.js')).csvEditor,
  pdfword:async()=> (await import('../pdfword/editor.js')).wordConverter,
  scanner:async()=> (await import('../scanner/editor.js')).documentScanner,
  fill:async()=> (await import('../fill/editor.js')).fillEditor,
  remover:async()=> (await import('../remover/editor.js')).objectRemover,
  upscale:async()=> (await import('../upscale/editor.js')).upscaler,
  noise:async()=> (await import('../noise/editor.js')).noiseEditor
}
const positions = {}
function display() {
  if (location.pathname.endsWith('/index.html')) {
    history.replaceState(null,'',location.pathname.slice(0,-10) + location.search + location.hash)
  }
  const next = routes.get(location.pathname) || 'home'
  if (current === next) return
  if(openLocal[next]) {
    if(localEditors[next]) localEditors[next].refresh()
    else openLocal[next]().then(create=>{
      if(current===next) localEditors[next]??=create(sections[next],handoffs[next])
    }).catch(()=>{
      sections[next].textContent='Could not open the editor. Check your connection and reload.'
    })
  }
  if (next === 'separator') {
    if(separator) separator.refresh()
    else import('../separation/editor.js').then(({audioSeparator})=>{
      if(current==='separator') separator??=audioSeparator(sections.separator,sendAudio)
    }).catch(()=>{sections.separator.textContent='Could not open Vocal Remover. Check your connection and reload.'})
  }
  if (next === 'dubbing' && !dubbing) {
    import('../dubbing/editor.js').then(({dubbingStudio})=>{
      if (current==='dubbing') dubbing??=dubbingStudio(sections.dubbing)
    }).catch(()=>{sections.dubbing.textContent='Could not open Dubbing Studio. Check your connection and reload.'})
  }
  if (next === 'tts') {
    speechTool().then(tool=>tool.refresh()).catch(()=>{
      if(!studio) sections.tts.textContent='Could not open Text-to-Speech Studio. Check your connection and reload.'
    })
  }
  if (next === 'subtitles' && !subtitles) {
    subtitleTool().catch(()=>{sections.subtitles.textContent='Could not open Subtitle Editor. Check your connection and reload.'})
  }
  if (next === 'transcription') {
    if (transcription) transcription.refresh()
    else import('../transcription/editor.js').then(({transcriptionEditor})=>{
      if (current !== 'transcription' || transcription) return
      transcription=transcriptionEditor(sections.transcription,sendText,sendSubtitles)
    }).catch(()=>{
      if (!transcription) sections.transcription.textContent='Could not open Transcription. Check your connection and reload.'
    })
  }
  if (next === 'translator') {
    if (conversation) conversation.resume()
    else import('../translator/editor.js').then(({translator})=>{
      if (current !== 'translator' || conversation) return
      conversation=translator(sections.translator)
      conversation.resume()
    }).catch(()=>{
      if (!conversation) sections.translator.textContent='Could not load Translator. Check your connection and reload.'
    })
  }
  if (next === 'colors' && !colors) colors = colorPicker(sections.colors)
  if (next === 'gif' && !gif) gif = gifMaker(sections.gif,icons.gif)
  if (next === 'meme' && !meme) meme=memeMaker(sections.meme,sendPhotos)
  if (next === 'barcode' && !barcode) barcode=barcodeMaker(sections.barcode)
  if (next === 'audio' && !audio) audio=audioCutter(sections.audio)
  if (next === 'resume' && !resume) resume=resumeBuilder(sections.resume)
  if (next === 'video' && !video) video=videoMaker(sections.video)
  if (next === 'compare' && !comparison) comparison=textCompare(sections.compare)
  if (next === 'ocr' && !ocr) ocr=ocrEditor(sections.ocr,sendText)
  if (next === 'signature' && !signature) signature = signatureMaker(sections.signature,editImage)
  if (next === 'invoice' && !billing) billing=invoiceMaker(sections.invoice,{
    getSignature() {
      const canvas=signature?.currentImage()
      return canvas && signatureFile(canvas)
    },
    openPDF(file) { if (pdf.load([file])) navigate(pages.pdf.path) }
  })
  if (next === 'words' && !words) words = wordCounter(sections.words,sendSpeech)
  if (next === 'generator') {
    if (!generator) generator = qrGenerator(sections.generator)
    else generator.resume()
  }
  if (next === 'qr' && !qr) qr = qrReader(sections.qr,icons.qr,text=>{
    navigate(pages.generator.path)
    generator.restyle(text)
  })
  if (next === 'favicon' && !favicon) favicon = faviconEditor(sections.favicon,icons.favicon)
  if (next === 'collage' && !collage) collage = collageEditor(sections.collage.querySelector('.editor'),sendPhotos)
  if (current) {
    positions[current] = {y:scrollY,focus:document.activeElement}
    if (current === 'image') {
      image.cancel()
      batch.cancel()
    }
    if (current === 'pdf') pdf.cancel()
    if (current === 'collage') collage.cancel()
    if (current === 'favicon') favicon.cancel()
    if (current === 'qr') qr.cancel()
    if (current === 'generator') generator.cancel()
    if (current === 'words') words.cancel()
    if (current === 'colors') colors.cancel()
    if (current === 'gif') gif.cancel()
    if (current === 'meme') meme.cancel()
    if (current === 'barcode') barcode.cancel()
    if (current === 'audio') audio.cancel()
    if (current === 'resume') resume.cancel()
    if (current === 'video') video.cancel()
    if (current === 'compare') comparison.cancel()
    if (current === 'ocr') ocr.cancel()
    if (current === 'translator') conversation?.cancel()
    if (current === 'transcription') transcription?.cancel()
    if (current === 'subtitles') subtitles?.cancel()
    if (current === 'tts') studio?.cancel()
    if (current === 'dubbing') dubbing?.cancel()
    if (current === 'separator') separator?.cancel()
    localEditors[current]?.cancel()
    if (current === 'signature') signature.cancel()
    if (current === 'invoice') billing.cancel()
  }
  if (colors && ['image','collage','generator','gif'].includes(next)) showPalette(sections[next],colors.palette())
  header.hidden = next !== 'home'
  header.innerHTML = header.hidden ? '' : homeLinks
  heading.innerHTML = pageHeading(next)
  for (const [key,section] of Object.entries(sections)) section.hidden = next !== key
  if(connectionHub) connectionHub.show(next)
  else if(next==='clipboard'||next==='transfer'){
    import('../connect/hub.js').then(({connectedTools})=>{
      if(current!==next||connectionHub) return
      connectionHub=connectedTools(sections)
      connectionHub.show(next)
    }).catch(()=>{
      sections[next].textContent='Could not open Jeerovan Connect. Check your connection and reload.'
    })
  }
  const title = heading.querySelector('h1')
  const meta = metadata(next)
  document.title = meta.title
  const canonical = document.querySelector('link[rel=canonical]')
  if (canonical) {
    canonical.href = meta.url
    document.querySelector('meta[name=description]').content = meta.description
    for (const [property,value] of Object.entries(meta.social)) {
      document.querySelector(`meta[property="${property}"]`)?.setAttribute('content',value)
    }
    const guide = document.querySelector('#guide')
    if (guide) guide.innerHTML = guideContent(next)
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

function sendMix(target,mix) {
  if(target==='audio') return sendAudio(mix)
  navigate(pages.video.path)
  video.receiveMix(mix)
}
function sendAudio(files) {
  navigate(pages.audio.path)
  audio.receive(files)
}
async function sendRecording(target,file) {
  const source=current
  if(target==='audio') return sendAudio(file)
  if(target==='transcription' && !transcription) {
    const {transcriptionEditor}=await import('../transcription/editor.js')
    transcription??=transcriptionEditor(sections.transcription,sendText,sendSubtitles)
  }
  if(target==='dubbing' && !dubbing) {
    const {dubbingStudio}=await import('../dubbing/editor.js')
    dubbing??=dubbingStudio(sections.dubbing)
  }
  if(current!==source) return
  navigate(pages[target].path)
  return (target==='dubbing'?dubbing:transcription).receive(file)
}
async function speechTool() {
  const {speechStudio}=await import('../tts/editor.js')
  return studio??=speechStudio(sections.tts,sendAudio)
}
async function sendSpeech(text) {
  const tool=await speechTool()
  if(current==='words' && tool.receive(text)) navigate(pages.tts.path)
}
async function subtitleTool() {
  const {subtitleEditor}=await import('../subtitles/editor.js')
  return subtitles??=subtitleEditor(sections.subtitles)
}
async function sendSubtitles(rows,file,code) {
  const tool=await subtitleTool()
  if(current==='transcription' && tool.receive(rows,file,code)) navigate(pages.subtitles.path)
}
function sendText(target,text) {
  if(target==='words') words ??= wordCounter(sections.words,sendSpeech)
  else comparison ??= textCompare(sections.compare)
  if((target==='words'?words:comparison).receive(text)) navigate(pages[target].path)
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
