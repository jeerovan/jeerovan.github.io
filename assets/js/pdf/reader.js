const base = new URL('../../vendor/pdfjs-6.5.438/',import.meta.url)
const asset = path => new URL(path,base).href

export async function openPdf(file, signal, {textOnly=false,allowForms=false}={}) {
  let pdf
  try {
    pdf = await import(asset('pdf.min.mjs'))
  } catch {
    throw new Error('PDF.js could not load. Reload and try again. Image editing is still available.')
  }
  pdf.GlobalWorkerOptions.workerSrc = asset('pdf.worker.min.mjs')
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const task = pdf.getDocument({
    data, useWasm:false, stopAtErrors:true, useSystemFonts:false,
    standardFontDataUrl:asset('standard_fonts/'), cMapUrl:asset('cmaps/'),
    iccUrl:asset('iccs/'), wasmUrl:asset('wasm/')
  })
  const stop = () => task.destroy()
  signal.addEventListener('abort',stop,{once:true})
  try {
    const doc = await task.promise
    // Text extraction reads the existing page content without rewriting the document.
    if (textOnly) return doc
    const {info} = await doc.getMetadata()
    if (info.EncryptFilterName) throw new Error('This PDF is encrypted. Choose an unprotected copy.')
    if (info.IsXFAPresent) throw new Error('This PDF contains an interactive XFA form. Choose a static PDF.')
    const fields=await doc.getFieldObjects()
    if (info.IsSignaturesPresent || Object.values(fields || {}).some(group=>group.some(field=>field.type==='signature'))) {
      const error=new Error('A digital signature field was detected. The original will stay unchanged.')
      error.code='SIGNED_PDF'
      error.pages=doc.numPages
      throw error
    }
    if (!allowForms && (info.IsAcroFormPresent || fields))
      throw new Error('This PDF contains an interactive form. Choose a copy without form fields.')
    return doc
  } catch (error) {
    if (!signal.aborted) await task.destroy()
    if (/worker/i.test(error.message)) throw new Error('The PDF worker could not load. Reload to retry.')
    if (error.name === 'PasswordException') throw new Error('Password-protected PDFs are unsupported. Choose an unprotected copy.')
    if (error.name === 'InvalidPDFException') throw new Error('Invalid PDF. Check that the file is complete or choose another PDF.')
    throw error
  } finally {
    signal.removeEventListener('abort',stop)
  }
}

export async function pdfText(file,signal,onPage,readScan) {
  const doc = await openPdf(file,signal,{textOnly:true})
  const pages = []
  let blank = 0
  try {
    for (let i=1;i<=doc.numPages;i++) {
      signal.throwIfAborted()
      const page = await doc.getPage(i)
      try {
        signal.throwIfAborted()
        const {items} = await page.getTextContent()
        signal.throwIfAborted()
        let text = items.map(item=>(item.str || '')+(item.hasEOL ? '\n' : '')).join('').trim()
        if (!text && readScan) {
          text=await readScan(doc,i)
          signal.throwIfAborted()
        }
        onPage?.(i,doc.numPages,text)
        if (text) pages.push(text)
        else blank++
      } finally { page.cleanup() }
    }
  } finally { await doc.loadingTask.destroy() }
  if (!pages.length) throw new Error(readScan
    ? 'No selectable text or readable print found. Check the OCR language or try a clearer scan.'
    : 'No selectable text found. Choose an OCR language to read scanned pages.')
  return {text:pages.join('\n\n'),blank,total:pages.length+blank}
}

export async function renderPage(doc, page, signal, maxEdge = 1200, forEncoding = false, maxScale = maxEdge>=4000 ? 4 : 2, annotationMode=1) {
  const pdfPage = await doc.getPage(page.local || page.number)
  signal.throwIfAborted()
  const rotation = (pdfPage.rotate + page.turns * 90) % 360
  const view = pdfPage.getViewport({scale:1,rotation})
  const scale = Math.min(maxScale,maxEdge / Math.max(view.width,view.height))
  const viewport = pdfPage.getViewport({scale,rotation})
  const canvas = forEncoding && globalThis.OffscreenCanvas?.prototype.convertToBlob
    ? new OffscreenCanvas(1,1) : document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const task = pdfPage.render({canvasContext:canvas.getContext('2d',{willReadFrequently:forEncoding || maxEdge<=600}),viewport,annotationMode})
  const cancel = () => task.cancel()
  signal.addEventListener('abort',cancel,{once:true})
  try {
    await task.promise
    return canvas
  } finally {
    signal.removeEventListener('abort',cancel)
    pdfPage.cleanup()
  }
}
