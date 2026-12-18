import {decode, draw, detect, geometry, initialSize} from '../image/codec.js'
import {orient,rectify} from '../image/perspective.js'
import {openPdf,renderPage} from './reader.js'

export async function intake(files, photos, signal, progress, makeUnsigned=false) {
  const pages = []
  const sources = new Map()
  try {
    for (const [i,file] of files.entries()) {
      signal.throwIfAborted()
      progress(i)
      const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
      const source = {id,file,photos}
      sources.set(id,source)
      if (photos) {
        await detect(file)
        const image = await decode(file,signal)
        source.width = image.width
        source.height = image.height
        image.close?.()
      } else {
        try {
          source.doc=await openPdf(file,signal)
        } catch(error) {
          if(error.code!=='SIGNED_PDF' || !makeUnsigned) throw error
          signal.throwIfAborted()
          const {unsignedCopy}=await import('./writer.js')
          const copy=await unsignedCopy(file,error.pages,signal)
          signal.throwIfAborted()
          source.doc=await openPdf(copy,signal)
          if(source.doc.numPages!==error.pages) throw new Error('Page count changed while creating the unsigned copy.')
          // Even an unedited export must use the new bytes.
          source.file=copy
          source.unsigned=true
        }
      }
      const count = photos ? 1 : source.doc.numPages
      for (let n=1;n<=count;n++) {
        pages.push({id:id+'-'+n,source:id,local:n,number:pages.length+1,turns:0,excluded:false,
          split:!photos && i>0 && n===1})
      }
    }
    signal.throwIfAborted()
    return {pages,sources,photos}
  } catch (error) {
    dispose(sources)
    throw error
  }
}

export function dispose(sources) {
  for (const src of sources.values()) src.doc?.loadingTask.destroy()
}

export async function bitmap(source,item,signal,edge=1200,forEncoding=false) {
  if(item.correction) {
    // Sample the full page for export. Use smaller inputs for the review
    // strip and preview, always mapping the same normalized source corners.
    const size=source.photos?initialSize(source):null
    const limit=size?Math.max(size.width,size.height):4096
    const raw=await bitmap(source,{...item,correction:null},signal,Math.min(limit,edge*2))
    try {
      return await rectify(raw,orient(item.correction,item.turns),signal,{maxEdge:edge,releaseSource:true})
    } finally {raw.width=0}
  }
  if (!source.photos) return renderPage(source.doc,item,signal,edge,forEncoding)
  const image = await decode(source.file,signal)
  try {
    signal.throwIfAborted()
    const canvas = document.createElement('canvas')
    draw(canvas,image,geometry(image,{edge,turns:item.turns}), '#ffffff')
    return canvas
  } finally { image.close?.() }
}

export function signature(canvas) {
  // Average all source pixels. A single bilinear sample can miss thin lettering.
  const side=48
  const {width,height}=canvas
  const ctx=canvas.getContext('2d')
  const gray=new Uint8Array(side*side)
  const totals=new Float64Array(gray.length)
  const counts=new Uint32Array(gray.length)
  for (let y=0;y<height;y+=128) {
    const rows=Math.min(128,height-y)
    const pixels=ctx.getImageData(0,y,width,rows).data
    for (let r=0;r<rows;r++) {
      const base=Math.floor((y+r)*side/height)*side
      for (let x=0;x<width;x++) {
        const i=base+Math.floor(x*side/width)
        const k=4*(r*width+x)
        totals[i]+=pixels[k]+pixels[k+1]+pixels[k+2]
        counts[i]++
      }
    }
  }
  let ink = 0
  for (let i=0;i<gray.length;i++) {
    gray[i] = counts[i] ? Math.round(totals[i]/(counts[i]*3)) : 255
    ink += 255-gray[i]
  }
  return {gray,blank:ink < 250}
}

export function similar(first,second) {
  let diff=0,ink=0
  for (let i=0;i<first.length;i++) {
    diff += Math.abs(first[i]-second[i])
    ink += 255-Math.min(first[i],second[i])
  }
  return ink>250 && diff/ink<.14
}

export async function analyze(source,item,canvas,previous,signal) {
  const visual = signature(canvas)
  const result = {...visual,rotation:0,label:'Photo'}
  if (!source.photos) {
    const page = await source.doc.getPage(item.local)
    result.rotation=page.rotate
    const text = await page.getTextContent()
    signal.throwIfAborted()
    const start = text.items.slice(0,30).map(t=>t.str).join(' ').trim()
    result.label = start ? 'Embedded text' : 'No embedded text'
    result.heading = start.match(/\b(Electricity bill|Appliance invoice|Insurance renewal|School circular|Invoice|Statement|Receipt|Report|Application|Agreement)\b/i)?.[0]
    const date = start.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
    if (date && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date)) result.date=date
    result.ref = start.match(/(?:reference|invoice|ref)\s*(?:no\.?|#|:)\s*([\w-]+)/i)?.[1]
    if (item.local>1 && /\bpage\s+1\s*(?:of|\/)\s*\d+/i.test(start)) result.boundary='Page numbering restarts at 1.'
    else if (previous?.ref && result.ref && result.ref!==previous.ref) result.boundary='The document reference changed.'
    else if (previous?.heading && result.heading && previous.heading.toLowerCase()!==result.heading.toLowerCase())
      result.boundary='The heading changed to “'+result.heading+'”.'
    if (start) result.blank=false
  }
  return result
}

export function uniqueName(raw, fallback, used, extension='pdf') {
  let base = raw.replace(/\.(pdf|jpg|png|webp)$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').trim().slice(0,110).replace(/[. ]+$/,'') || fallback
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base='_'+base
  let name = base
  for (let i=2;used.has(name.toLowerCase());i++) name = base+' ('+i+')'
  used.add(name.toLowerCase())
  return name+'.'+extension
}

export function ranges(value,count) {
  let start=1
  const splits=new Set()
  for (const part of value.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    if (!match || +match[1]!==start) throw new Error('List all pages in order, with no gaps or overlaps.')
    const end=Number(match[2] || match[1])
    if (end<start || end>count) throw new Error('Check the range ending at '+end+'.')
    if (start>1) splits.add(start)
    start=end+1
  }
  if (start!==count+1) throw new Error('Include every page through '+count+', even excluded pages.')
  return splits
}
