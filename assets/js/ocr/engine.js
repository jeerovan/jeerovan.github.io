import {encode} from '../image/codec.js'
import {improveContrast} from './prepare.js'

const base=new URL('../../vendor/tesseract-7.0.0/',import.meta.url)

// Tesseract.js 7 worker protocol. Own the worker from startup so Stop also
// interrupts a model fetch or WASM initialization. Only one job runs at once.
export function recognizer(languages,signal,progress) {
  const worker=new Worker(new URL('worker.min.js',base))
  let id=0,failed=false
  function call(action,payload,transfers=[]) {
    signal.throwIfAborted()
    if(failed) throw new Error('Recognition stopped. Please try again.')
    return new Promise((resolve,reject)=>{
      const jobId=++id
      const cleanup=()=>{
        signal.removeEventListener('abort',abort)
        clearTimeout(timer)
        worker.onmessage=worker.onerror=worker.onmessageerror=null
      }
      const abort=()=>{cleanup();worker.terminate();reject(signal.reason)}
      const fail=()=>{
        failed=true
        cleanup()
        worker.terminate()
        reject(new Error(action==='recognize'?'Could not read this page. Try cropping the text or rotating the page.':
          'Could not load text recognition. Check your connection and try again.'))
      }
      const timer=setTimeout(fail,120000)
      signal.addEventListener('abort',abort,{once:true})
      worker.onerror=worker.onmessageerror=fail
      worker.onmessage=({data:packet})=>{
        if(packet.jobId!==jobId) return
        if(packet.status==='reject') return fail()
        if(packet.status==='progress') {
          if(packet.data.status==='recognizing text') progress?.(packet.data.progress)
          return
        }
        if(packet.status==='resolve') {cleanup();resolve(packet.data)}
      }
      try {worker.postMessage({workerId:'ocr',jobId,action,payload},transfers)}
      catch {fail()}
    })
  }
  return {
    async start(notify=()=>{}) {
      const langs=languages.split('+')
      await call('load',{options:{lstmOnly:true,corePath:base.href}})
      const {loadModels}=await import('./models.js')
      const {models,transfers}=await loadModels(langs,signal,notify)
      notify('Preparing OCR…')
      await call('loadLanguage',{langs:models,options:{langPath:base.href,gzip:true,cacheMethod:'none',lstmOnly:true}},transfers)
      await call('initialize',{langs,oem:1,config:{}})
    },
    async read(canvas) {
      const image=new Uint8Array(await (await encode(canvas,'image/png')).arrayBuffer())
      return call('recognize',{image,options:{},output:{text:true,tsv:true}},[image.buffer])
    },
    close(){worker.terminate()}
  }
}

// TSV levels 4 and 5 describe line and word bounds in image pixels.
export function layout(data) {
  const lines=[]
  let words=[]
  for(const row of data.tsv.split('\n')) {
    const [level,,,,,,x,y,w,h,confidence,value]=row.split('\t')
    if(level==='4') {
      words=[]
      lines.push({words,x:+x,y:+y,w:+w,h:+h})
    }
    if(level!=='5' || !value?.trim()) continue
    words.push({x:+x,y:+y,w:+w,h:+h,confidence:+confidence,value})
  }
  // TSV boundaries include individual characters in some scripts. Keep the
  // engine's actual spacing and use the word boxes only for review and export.
  const text=data.text.trim().replace(/\n{2,}/g,'\n')
  let offset=0
  for(const line of lines) for(const word of line.words) {
    word.start=text.indexOf(word.value,offset)
    if(word.start>=0) offset=word.start+word.value.length
  }
  return {text,lines:lines.filter(line=>line.words.length)}
}

export async function recognizePage(engine,canvas,{contrast,manual,onTurn}) {
  async function attempt(turns) {
    if(!contrast && !turns) return engine.read(canvas)
    const input=document.createElement('canvas')
    input.width=turns%2?canvas.height:canvas.width
    input.height=turns%2?canvas.width:canvas.height
    try {
      const ctx=input.getContext('2d',{willReadFrequently:true})
      ctx.translate(input.width/2,input.height/2)
      ctx.rotate(turns*Math.PI/2)
      ctx.drawImage(canvas,-canvas.width/2,-canvas.height/2)
      if(contrast) improveContrast(input)
      return await engine.read(input)
    } finally {input.width=0}
  }
  const first=await attempt(0)
  // Only retry a weak read. Never override a manual rotation or trust an
  // isolated high-confidence character on a noisy or nearly blank page.
  if(!manual && first.confidence<60) {
    for(const turns of [1,3,2]) {
      onTurn()
      const data=await attempt(turns)
      if(data.confidence>=Math.max(75,first.confidence+20) && data.text.trim().split(/\s+/).length>=3) {
        return {result:layout(data),turns}
      }
    }
  }
  return {result:layout(first),turns:0}
}
