import {renderPage} from '../pdf/reader.js'
import {structure} from './layout.mjs'
import {encode} from '../image/codec.js'
import {recognizer,recognizePage} from '../ocr/engine.js'

export function preview(doc,number,signal,edge=1300) {
  return renderPage(doc,{number,turns:0},signal,edge,false,3)
}

async function nativeWords(page,view) {
  const {items}=await page.getTextContent()
  const matrix=new DOMMatrix(view.transform)
  return items.filter(item=>item.str?.trim()).map(item=>{
    const {x,y}=matrix.transformPoint({x:item.transform[4],y:item.transform[5]})
    const h=item.height*view.scale
    return {text:item.str,x,y:y-h,w:item.width*view.scale,h,rtl:item.dir==='rtl'}
  }).filter(item=>item.x>=-1 && item.y+item.h>=0 && item.x<view.width && item.y<view.height)
}

// Use the visible crop for pictures, respecting masks and orientation. Skip
// backgrounds that span most of the sheet and repeated tiny icon fragments.
async function pictures(page,view,canvas,signal) {
  const {OPS}=await import('../../vendor/pdfjs-6.5.438/pdf.min.mjs')
  const {fnArray,argsArray}=await page.getOperatorList()
  let matrix=new DOMMatrix(view.transform)
  const stack=[],blocks=[]
  for(let i=0;i<fnArray.length;i++) {
    const op=fnArray[i],args=argsArray[i]
    if(op===OPS.save || op===OPS.paintFormXObjectBegin) {
      stack.push(matrix)
      if(op===OPS.paintFormXObjectBegin && args?.[0]) matrix=matrix.multiply(new DOMMatrix(args[0]))
    } else if(op===OPS.restore || op===OPS.paintFormXObjectEnd) matrix=stack.pop()||matrix
    else if(op===OPS.transform) matrix=matrix.multiply(new DOMMatrix(args))
    else if(op===OPS.paintImageXObject || op===OPS.paintInlineImageXObject) {
      signal.throwIfAborted()
      const points=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>matrix.transformPoint({x,y}))
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
      const x=Math.max(0,Math.floor(Math.min(...xs))),y=Math.max(0,Math.floor(Math.min(...ys)))
      const width=Math.min(canvas.width,Math.ceil(Math.max(...xs)))-x
      const height=Math.min(canvas.height,Math.ceil(Math.max(...ys)))-y
      if(Math.min(width,height)<24 || width*height>canvas.width*canvas.height*.76) continue
      const crop=Object.assign(document.createElement('canvas'),{width,height})
      crop.getContext('2d').drawImage(canvas,-x,-y)
      const jpg=await encode(crop,'image/jpeg',.93)
      crop.width=0
      blocks.push({kind:'image',y,jpg,width,height,fraction:width/canvas.width})
      if(blocks.length===24) break
    }
  }
  return blocks
}

async function extract(doc,number,options,signal,read) {
  const page=await doc.getPage(number)
  const canvas=await preview(doc,number,signal,2000)
  try {
    const view=page.getViewport({scale:canvas.width/page.getViewport({scale:1}).width})
    let words=options.force?[]:await nativeWords(page,view)
    const ocr=!words.length
    if(ocr) {
      const {result}=await read(canvas)
      words=result.lines.flatMap(line=>line.words.map(word=>({...word,text:word.value})))
      if(!words.length && result.text.trim()) return {number,ocr,blocks:[{kind:'paragraph',text:result.text}]}
    }
    const images=options.images&&!ocr?await pictures(page,view,canvas,signal):[]
    const blocks=structure(words,images,options.tables)
    if(!blocks.length) {
      const jpg=await encode(canvas,'image/jpeg',.92)
      blocks.push({kind:'image',jpg,width:canvas.width,height:canvas.height,fraction:1})
      return {number,blocks,empty:true}
    }
    return {number,blocks,ocr}
  } finally {canvas.width=0;page.cleanup()}
}

export async function convertPages(doc,numbers,options,signal,progress) {
  const converted=[]
  let engine,label
  async function read(canvas) {
    signal.throwIfAborted()
    if(!engine) {
      engine=recognizer(options.language,signal,p=>progress(label+' · OCR '+Math.round(p*100)+'%'))
      await engine.start(progress)
    }
    return recognizePage(engine,canvas,{contrast:true,manual:false,onTurn:()=>progress(label+' · Checking orientation')})
  }
  try {
    for(const number of numbers) {
      signal.throwIfAborted()
      label='Reading page '+number+' · '+(converted.length+1)+' of '+numbers.size
      progress(label)
      converted.push(await extract(doc,number,options,signal,read))
    }
    return converted
  } finally {engine?.close()}
}
