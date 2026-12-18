// Imported only for writing or scan inspection.
import {PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, degrees} from '../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'
import {openPdf,renderPage} from './reader.js'
import {bitmap,signature} from './media.js'
import {encode,decode} from '../image/codec.js'
import {bytes} from '../shared/controls.js'

const key = PDFName.of
const asPdf = data => new Blob([data],{type:'application/pdf'})
const reject = message => { throw new Error(message) }

// Build a fresh document from page content. Saving a modified source catalog
// could retain old signature dictionaries, widgets or incremental revisions.
export async function unsignedCopy(file,count,signal) {
  const src=await PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true})
  signal.throwIfAborted()
  if(src.isEncrypted || src.getPageCount()!==count) reject('Could not verify the pages of the signed PDF.')
  const keep=new Set(['Type','Parent','Resources','Contents','Group','UserUnit','Rotate',
    'MediaBox','CropBox','TrimBox','BleedBox','ArtBox'].map(key))
  for(const page of src.getPages()) {
    for(const k of page.node.keys()) if(!keep.has(k)) page.node.delete(k)
  }
  const dst=await PDFDocument.create()
  dst.setTitle('Unsigned copy')
  const pages=await dst.copyPages(src,src.getPageIndices())
  pages.forEach(page=>dst.addPage(page))
  for(const [,obj] of dst.context.enumerateIndirectObjects()) {
    const dict=obj instanceof PDFRawStream?obj.dict:obj
    if(!dict.lookup || !dict.has) continue
    if(dict.has(key('ByteRange')) || String(dict.lookup(key('Type')))==='/Sig' || String(dict.lookup(key('FT')))==='/Sig') {
      reject('This document still references a digital signature. No copy was created.')
    }
  }
  signal.throwIfAborted()
  return new File([await dst.save()],file.name.replace(/\.pdf$/i,'')+'-unsigned.pdf',{type:'application/pdf'})
}

async function parsed(source) {
  const doc = await PDFDocument.load(await source.file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true})
  const unsupported = ['AcroForm','Names','OpenAction','AA','Outlines','Dests','OCProperties','Perms','Collection','StructTreeRoot','AF','Threads','PageLabels','OutputIntents']
  if (doc.isEncrypted || unsupported.some(k=>doc.catalog.has(key(k)))) {
    reject('This document has features that cannot safely be split. Keep the original unchanged.')
  }
  if (doc.getPageCount()!==source.doc.numPages) reject('Readers disagree on page count.')
  return doc
}

const boxes = page => ['Media','Crop','Trim','Art','Bleed'].map(k=>page['get'+k+'Box']())
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b)
// Web Crypto digests require a secure context. On HTTP LAN previews compare
// the original byte arrays directly, without weakening the equality check.
const digest = async data => crypto.subtle
  ? new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  : data instanceof ArrayBuffer ? new Uint8Array(data) : data
const equalBytes=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i])

// Remove source page references before copying to avoid importing omitted pages.
async function copyGroup(items,sources,signal) {
  const dst = await PDFDocument.create()
  const frames = []
  const links = []
  const copied = []
  const dimensions = []
  for (const id of new Set(items.map(item=>item.source))) {
    signal.throwIfAborted()
    const src = await parsed(sources.get(id))
    const pages = src.getPages()
    const indices = []
    const slots = []
    for (const [slot,item] of items.entries()) {
      if (item.source!==id || item.correction) continue
      const page = pages[item.local-1]
      if (['AA','AF','PresSteps','B','PieceInfo'].some(k=>page.node.has(key(k)))) reject('Unsupported page actions or attachments.')
      const list = page.node.Annots()
      for (let i=0;i<(list?.size() || 0);i++) {
        const entry = list.lookup(i)
        const get = k=>entry.lookup(key(k))
        if (String(get('Subtype'))!=='/Link' || get('AA') || get('AP') || get('PA') || get('Popup')) reject('Only simple links can be preserved.')
        entry.delete(key('P'))
        const dest = get('Dest')
        const action = get('A')
        if (dest && !action && dest.size && ['/Fit','/FitH','/FitV','/XYZ','/FitR'].includes(String(dest.get(1)))) {
          const n = pages.findIndex(p=>p.ref===dest.get(0))+1
          const target = items.findIndex(p=>p.source===id && p.local===n)
          if (target<0) reject('Page '+item.number+' links outside this group. Keep its target (source page '+n+') in the same file.')
          if (items[target].correction && String(dest.get(1))!=='/Fit') reject('A link points to a position on the corrected page. Undo the correction or export the page as an image.')
          const params = dest.asArray().slice(2).map(v=>{
            if (String(v)==='null') return null
            if (!Number.isFinite(v.asNumber?.())) reject('Unsupported link coordinates.')
            return v.asNumber()
          })
          links.push({slot,i,target,kind:String(dest.get(1)).slice(1),params})
          entry.delete(key('Dest'))
        } else if (dest || !action || String(action.lookup(key('S')))!=='/URI' || action.has(key('Next')) ||
            !/^https?:\/\//i.test(action.lookup(key('URI'))?.decodeText?.() || '')) reject('This link type cannot be safely remapped.')
      }
      dimensions[slot]=boxes(page)
      indices.push(item.local-1)
      slots.push(slot)
    }
    const copies = await dst.copyPages(src,indices)
    copies.forEach((page,i)=>{copied[slots[i]]=page})
  }
  for(const [i,item] of items.entries()) {
    signal.throwIfAborted()
    if(item.correction) {
      frames[i]=await addRasterPage(dst,item,sources.get(item.source),96,1,signal)
      copied[i]=dst.getPage(i)
      dimensions[i]=boxes(copied[i])
    } else {
      const p=copied[i]
      p.setRotation(degrees((p.getRotation().angle+item.turns*90+360)%360))
      dst.addPage(p)
    }
  }
  for (const {slot,i,target,kind,params} of links) {
    copied[slot].node.Annots().lookup(i).set(key('Dest'),dst.context.obj([copied[target].ref,kind,...params]))
  }
  const data = await dst.save()
  const reopened = await PDFDocument.load(data,{updateMetadata:false})
  if (!same(dimensions,reopened.getPages().map(boxes))) reject('A page box changed. No download created.')
  return {blob:asPdf(data),frames:frames.length?frames:null}
}

async function fingerprint(doc,item,items,output,signal) {
  const page = await doc.getPage(item.local)
  const text = (await page.getTextContent()).items.map(t=>[t.str,t.transform,t.width,t.height])
  const links = []
  for (const a of await page.getAnnotations()) {
    if (a.subtype!=='Link') reject('Unsupported annotation on page '+item.number+'.')
    if (a.dest) {
      if (!Array.isArray(a.dest)) reject('Unsupported named link.')
      const index = await doc.getPageIndex(a.dest[0])
      const target = output ? index : items.findIndex(p=>p.source===item.source && p.local===index+1)
      if (target<0) reject('A link target is missing.')
      links.push([a.rect,target,a.dest.slice(1)])
    } else if (a.url) links.push([a.rect,a.url])
    else reject('Cannot verify a link destination.')
  }
  return {content:[page.view,page.userUnit,(page.rotate+item.turns*90)%360,text,links],
    hash:await pixelHash(doc,item,signal,1200)}
}

async function pixelHash(doc,item,signal,edge) {
  const view = await renderPage(doc,item,signal,edge)
  const data = view.getContext('2d').getImageData(0,0,view.width,view.height).data
  view.width=0
  return digest(data)
}

async function verify(blob,items,sources,signal,frames) {
  const out = await openPdf(blob,signal)
  try {
    if (out.numPages!==items.length) reject('Page count changed.')
    const embedded = frames && await PDFDocument.load(await blob.arrayBuffer(),{updateMetadata:false})
    for (const [i,item] of items.entries()) {
      signal.throwIfAborted()
      const target={local:i+1,number:i+1,turns:0}
      if (frames?.[i]) {
        const page=await out.getPage(i+1)
        const {width,height,gray,hash} = frames[i]
        const objects=embedded.getPage(i).node.Resources().lookup(key('XObject'))
        if (objects.keys().length!==1 || !equalBytes(hash,await digest(objects.lookup(objects.keys()[0]).contents))) {
          reject('Embedded image bytes changed on page '+(i+1)+'.')
        }
        const canvas = await renderPage(out,target,signal,600)
        const pixels = signature(canvas).gray
        canvas.width=0
        const error = gray.reduce((n,v,j)=>n+Math.abs(v-pixels[j]),0)/gray.length
        if (page.rotate!==0 || Math.abs(page.view[2]-width)>.01 || Math.abs(page.view[3]-height)>.01 ||
            error>6 || !(await page.getOperatorList()).fnArray.length) reject('Photo verification failed on page '+(i+1)+'.')
      } else {
        const original=sources.get(item.source).doc
        const before=await fingerprint(original,item,items,false,signal)
        const after=await fingerprint(out,target,items,true,signal)
        const changed='Page '+item.number+' changed during verification. Keep the original.'
        if (!same(before.content,after.content)) reject(changed)
        // Edge can rasterize the same densely typeset page differently at
        // fractional zoom. Require an exact match at higher resolution too
        // before accepting any pair that differed on the first pass.
        if (!equalBytes(before.hash,after.hash)) {
          const left=await pixelHash(original,item,signal,2400)
          const right=await pixelHash(out,target,signal,2400)
          if (!equalBytes(left,right)) reject(changed)
        }
      }
    }
  } finally { await out.loadingTask.destroy() }
}

// Require one bare image XObject and only placement operators on every page.
export async function proveScan(sources,signal) {
  for (const source of sources.values()) {
    const doc=await parsed(source)
    for (const [i,page] of doc.getPages().entries()) {
      signal.throwIfAborted()
      const fail = () => reject('Cannot prove that page '+(i+1)+' contains only a scan. Use the original PDF.')
      if (page.node.Annots()?.size() || page.node.keys().some(k=>
          !['/Type','/Parent','/Resources','/MediaBox','/CropBox','/Rotate','/Contents','/Annots'].includes(String(k)))) fail()
      const resources = page.node.Resources()
      const x = resources?.lookup(key('XObject'))
      if (!x || x.keys().length!==1 || resources.keys().some(k=>!['/XObject','/ProcSet'].includes(String(k)) && resources.lookup(k)?.keys?.().length!==0)) fail()
      const name = x.keys()[0]
      const image = x.lookup(name)
      if (!(image instanceof PDFRawStream) || String(image.dict.lookup(key('Subtype')))!=='/Image' ||
          ['SMask','Mask','OC','Alternates','ImageMask'].some(k=>image.dict.has(key(k)))) fail()
      let stream=page.node.Contents()
      if (stream?.size?.()===1) stream=stream.lookup(0)
      if (!(stream instanceof PDFRawStream) || stream.contents.length>8192) fail()
      const content = new TextDecoder().decode(decodePDFRawStream(stream).decode()).trim().split(/\s+/)
      const pattern = content.map(v=>/^[+\-]?(?:\d+\.?\d*|\.\d+)$/.test(v)?'n':v).join(' ')
      if (!/^q (?:n n n n n n cm )+\/[^ ]+ Do Q$/.test(pattern) || content.at(-3)!==String(name)) fail()
      const proxy=await source.doc.getPage(i+1)
      if ((await proxy.getTextContent()).items.length || proxy.userUnit!==1 || (await proxy.getAnnotations()).length) fail()
    }
  }
}

async function addRasterPage(doc,item,src,quality,ratio,signal) {
  let width,height,edge
  if(src.photos) {
    const [w,h]=item.turns%2 ? [src.height,src.width] : [src.width,src.height]
    const scale=Math.min(1,842/Math.max(w,h))
    width=w*scale
    height=h*scale
    edge=Math.max(1,Math.round(Math.max(w,h)*ratio))
  } else {
    const page=await src.doc.getPage(item.local)
    const frame=page.getViewport({scale:1,rotation:(page.rotate+item.turns*90)%360})
    width=frame.width
    height=frame.height
    edge=Math.round(3200*ratio)
  }
  const canvas=await bitmap(src,item,signal,edge)
  try {
    if(item.correction) {
      const factor=Math.max(width,height)/Math.max(canvas.width,canvas.height)
      width=canvas.width*factor
      height=canvas.height*factor
    }
    signal.throwIfAborted()
    const jpeg=await encode(canvas,'image/jpeg',quality/100)
    const image=await decode(jpeg)
    const ctx = canvas.getContext('2d')
    ctx.resetTransform()
    ctx.drawImage(image,0,0)
    image.close?.()
    const data=await jpeg.arrayBuffer()
    const embedded=await doc.embedJpg(data)
    doc.addPage([width,height]).drawImage(embedded,{width,height})
    return {width,height,edge:Math.max(canvas.width,canvas.height),gray:signature(canvas).gray,hash:await digest(data)}
  } finally {canvas.width=0}
}

async function photoCandidate(items,sources,quality,ratio,signal) {
  const doc = await PDFDocument.create()
  const frames = []
  for (const item of items) {
    signal.throwIfAborted()
    frames.push(await addRasterPage(doc,item,sources.get(item.source),quality,ratio,signal))
  }
  return {blob:asPdf(await doc.save()),frames}
}

export async function generate(items,sources,options,signal,progress) {
  const {limit,scan,reduce}=options
  const first=sources.get(items[0].source)
  if (!scan && !first.photos) {
    const whole = items.length===first.doc.numPages && items.every((p,i)=>p.source===first.id && p.local===i+1 && !p.turns && !p.correction)
    const {blob,frames} = whole ? {blob:first.file} : await copyGroup(items,sources,signal)
    if (blob.size>limit) reject(bytes(blob.size)+' exceeds the limit. Increase it or split only if separate uploads are allowed.')
    if (!whole) await verify(blob,items,sources,signal,frames)
    const original=first.unsigned?'Unsigned copy':'Unchanged original'
    return {blob,description:whole ? original : frames ? 'Corrected pages saved as images · remaining pages checked' : 'Text, links and appearance checked'}
  }
  if (scan) await proveScan(sources,signal)
  let smallest=Infinity
  for (const ratio of reduce ? [1,.8,.6,.5,.4,.25] : [1]) {
    if (first.photos && items.some(p=>{
      if(p.correction) return false
      const {width,height}=sources.get(p.source)
      return width*height*ratio*ratio>16777216 || Math.max(width,height)*ratio>16384
    })) continue
    for (const q of [96,90,82,74,65]) {
      progress('Testing '+Math.round(ratio*100)+'% resolution · quality '+q+'%')
      const {blob,frames}=await photoCandidate(items,sources,q,ratio,signal)
      if (blob.size<smallest) {
        await verify(blob,items,sources,signal,frames)
        smallest=blob.size
      }
      if (blob.size<=limit) return {blob,edges:frames.map(f=>f.edge),description:(scan?'Image-only copy':'Photo PDF')+' · quality '+q+'% · '+Math.round(ratio*100)+'% resolution'}
    }
  }
  if (!Number.isFinite(smallest)) reject('Allow resolution reduction or resize the photos in Image before creating this PDF.')
  reject('Smallest verified file was '+bytes(smallest)+'. Raise the limit or allow smaller images.')
}
