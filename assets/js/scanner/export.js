import {PDFDocument} from '../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'
import {scanImage,cardSheet} from './images.js'
import {decode,encode} from '../image/codec.js'
import {recognizer,layout} from '../ocr/engine.js'
import {searchLayer} from '../ocr/searchable.js'
import {bytes} from '../shared/controls.js'

async function compress(source,quality,scale,signal) {
  if(quality===.94) return source.jpeg
  const image=await decode(source.jpeg,signal)
  const canvas=document.createElement('canvas')
  try {
    canvas.width=Math.max(1,Math.round(source.width*scale))
    canvas.height=Math.max(1,Math.round(source.height*scale))
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    return await encode(canvas,'image/jpeg',quality)
  } finally {image.close?.();canvas.width=0}
}

async function candidate(sources,quality,ratio,signal) {
  const pdf=await PDFDocument.create()
  const addText=sources.some(s=>s.result?.text)?await searchLayer(pdf,sources,signal):null
  for(const source of sources) {
    signal.throwIfAborted()
    const blob=await compress(source,quality,ratio,signal)
    const image=await pdf.embedJpg(await blob.arrayBuffer())
    // Keep the OCR coordinates independent of the final JPEG resolution.
    const scale=842/Math.max(source.width,source.height)
    const width=source.width*scale,height=source.height*scale
    const page=pdf.addPage([width,height])
    page.drawImage(image,{width,height})
    addText?.(page,source.result,source,scale)
  }
  return new Blob([await pdf.save()],{type:'application/pdf'})
}

export async function scanPDF(pages,{card,language,limit},signal,progress) {
  const sources=[]
  let label=''
  const engine=language?recognizer(language,signal,p=>progress(label+Math.round(p*100)+'%')):null
  try {
    await engine?.start(progress)
    const total=card?1:pages.length
    for(let i=0;i<total;i++) {
      label='Preparing page '+(i+1)+' of '+total+' · '
      progress(label+'0%')
      const canvas=await (card?cardSheet(pages,signal):scanImage(pages[i],signal))
      try {
        const result=engine?layout(await engine.read(canvas)):null
        const jpeg=await encode(canvas,'image/jpeg',.94)
        sources.push({width:canvas.width,height:canvas.height,jpeg,result})
      } finally {canvas.width=0}
    }
  } finally {engine?.close()}
  let smallest=Infinity
  for(const [quality,scale] of [[.94,1],[.78,1],[.58,1],[.55,.8],[.52,.6],[.45,.45]]) {
    signal.throwIfAborted()
    progress('Preparing PDF · '+Math.round(100*scale)+'% resolution')
    const blob=await candidate(sources,quality,scale,signal)
    if(!limit || blob.size<=limit) return {blob,scale,blank:sources.filter(s=>s.result&&!s.result.text).length}
    smallest=Math.min(smallest,blob.size)
  }
  throw Error('Smallest result was '+bytes(smallest)+'. Try a larger limit or fewer pages.')
}
