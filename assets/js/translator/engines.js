import {readFile,loadAssets} from './packs.js'
import {languages,route,locale,micPack,whisperCode,required} from './languages.mjs'

const direction=(sourceLanguage,targetLanguage)=>({sourceLanguage,targetLanguage})
const recognition=()=>window.SpeechRecognition || window.webkitSpeechRecognition

// Only use installed local capabilities. Never let browser recognition default to a server.
export async function installed(from,kind,to) {
  try {
    if(kind==='translate') return await window.Translator?.availability(direction(from,to))==='available'
    const api=recognition()
    return api && 'processLocally' in api.prototype &&
      await api.available({langs:[locale[from]],processLocally:true})==='available'
  } catch {return false}
}

export function nativeRecognition(lang) {
  const API=recognition(),speech=new API()
  speech.lang=locale[lang]
  speech.processLocally=true
  if(speech.processLocally!==true) throw Error('Local speech recognition is unavailable.')
  return speech
}

function objectURL(data,type='text/javascript') {
  return URL.createObjectURL(new Blob([data],{type}))
}

async function packagedWorker(name,signal) {
  const data=await readFile(name)
  signal.throwIfAborted()
  const url=objectURL(data)
  try {return new Worker(url)}
  finally {URL.revokeObjectURL(url)}
}

// A turn owns one request at a time. An aborted request invalidates its worker.
export function exchange(worker,signal,send,accept,timeout=60000) {
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>fail(Error('Processing took too long. Try a shorter phrase.')),timeout)
    function cleanup() {
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
      worker.onmessage=worker.onerror=worker.onmessageerror=null
    }
    function fail(error) {cleanup();reject(error)}
    const abort=()=>fail(signal.reason)
    signal.addEventListener('abort',abort,{once:true})
    worker.onerror=worker.onmessageerror=()=>fail(Error('This device could not start the language engine. Try closing other tabs.'))
    worker.onmessage=({data})=>{
      try {
        if(typeof data?.error==='string' && data.error.startsWith('Could not download')) throw Error('Could not download multilingual speech files. Check your connection and retry.')
        if(typeof data?.error==='string' && data.error.startsWith('The saved caption')) throw Error('Remove Whisper microphone files in Settings and download them again.')
        if(data?.error || data?.event==='error') throw Error('The language engine failed. Try again or use a shorter phrase.')
        const result=accept(data)
        if(result!==undefined) {cleanup();resolve(result)}
      } catch(error) {fail(error)}
    }
    try {send()} catch(error) {fail(error)}
  })
}

export function engines() {
  let translator,hindi,english,indic,conformer,serial=0
  async function load(pack,signal) {
    const assets=await loadAssets(required(pack),signal)
    const worker=new Worker(new URL('./indic-worker.js',import.meta.url),{type:'module'})
    try {
      await exchange(worker,signal,()=>worker.postMessage({assets,pack},Object.values(assets)),data=>data.ready,120000)
      return {worker,pack}
    } catch(e) {worker.terminate();throw e}
  }
  const loaded=new Set()
  function call(name,args,signal,transfer=[]) {
    const id=++serial
    return exchange(translator,signal,()=>translator.postMessage({id,name,args},transfer),
      data=>data.id===id?data.result??true:undefined)
  }

  async function translate(from,to,text,signal,native) {
    if(native) {
      const service=await window.Translator.create({...direction(from,to),signal})
      try {return await service.translate(text,{signal})}
      finally {service.destroy()}
    }
    let result=text
    for(const leg of route(from,to)) {
      signal.throwIfAborted()
      if(['fromEnglish','toEnglish'].includes(leg.pack)) {
        if(indic?.pack!==leg.pack) {
          indic?.worker.terminate()
          indic=null
          indic=await load(leg.pack,signal)
        }
        const {worker}=indic
        result=await exchange(worker,signal,()=>worker.postMessage({text:result,to:leg.to}),data=>data.result)
      } else result=await mozilla(leg,result,signal)
      if(!result?.trim()) throw Error('No translation found. Try a shorter phrase.')
    }
    return result
  }

  async function mozilla({from,to,pack},text,signal) {
    if(!translator) {
      const worker=await packagedWorker('bergamot',signal)
      translator=worker
      const wasm=await readFile('wasm')
      const glue=objectURL(await readFile('glue'))
      try {await call('initialize',[{wasm,glue}],signal,[wasm])}
      finally {URL.revokeObjectURL(glue)}
    }
    if(!loaded.has(pack)) {
      const bundled=from==='hi'||to==='hi'
      const files=bundled?{}:await loadAssets([pack],signal)
      const read=key=>bundled?readFile(pack+'-'+key):files[pack+'-'+key]
      const model=await read('model')
      const shortlist=await read(bundled?'lexicalShortlist':'lex')
      const vocab=await read('vocab')
      const vocabs=vocab?[vocab]:[read('srcvocab'),read('trgvocab')]
      await call('loadTranslationModel',[{from,to},{model,shortlist,vocabs}],signal,[model,shortlist,...vocabs])
      loaded.add(pack)
    }
    const results=await call('translate',[{models:[{from,to}],texts:[{text,html:false,qualityScores:false}]}],signal)
    return results[0].target.text
  }

  async function prepare(lang,signal,download=false,progress=()=>{}) {
    if(conformer && conformer.pack!==lang) {conformer.worker.terminate();conformer=null}
    // Keep only one recognizer in memory on devices with limited or unreported RAM.
    if(!(navigator.deviceMemory>4)) {
      if(lang!=='hi') {hindi?.terminate();hindi=null}
      if(lang!=='en') {english?.terminate();english=null}
    }
    if(lang.startsWith('stt-') && !conformer) conformer=await load(lang,signal)
    if(lang==='en' && !english) {
      english=new Worker(new URL('../video/speech-worker.js',import.meta.url),{type:'module'})
      await exchange(english,signal,()=>english.postMessage({offline:!download}),data=>{
        if(data.progress) progress(data.progress)
        return data.ready
      },240000)
    }
    if(lang==='hi' && !hindi) {
      const worker=await packagedWorker('vosk',signal)
      hindi=worker
      const modelUrl=objectURL(await readFile('vosk-hi',false),'application/gzip')
      try {
        await exchange(worker,signal,()=>worker.postMessage({action:'load',modelUrl}),data=>data?.event==='load'?true:undefined)
      } finally {URL.revokeObjectURL(modelUrl)}
    }
  }

  function detect(samples,signal) {
    const separate=languages.filter(lang=>micPack(lang)&&micPack(lang)!=='en')
    return exchange(english,signal,()=>english.postMessage({samples,detect:true,separate},[samples.buffer]),data=>data.detection,120000)
  }
  async function recognize(lang,samples,signal) {
    if(micPack(lang)?.startsWith('stt-')) {
      const {worker}=conformer
      return exchange(worker,signal,()=>worker.postMessage({samples},[samples.buffer]),data=>data.result,120000)
    }
    if(micPack(lang)==='en') {
      const chunks=await exchange(english,signal,()=>english.postMessage({samples,language:whisperCode(lang)},[samples.buffer]),data=>data.chunks)
      return chunks.map(chunk=>chunk.text).join('').trim()
    }
    const recognizerId=String(++serial),worker=hindi
    const send=(action,extra={},transfer=[])=>worker.postMessage({action,recognizerId,...extra},transfer)
    const data=samples.map(v=>v*32768)
    const response=message=>message?.recognizerId===recognizerId?message.result:undefined
    try {
      const part=await exchange(worker,signal,()=>{
        send('create',{sampleRate:16000})
        send('audioChunk',{data,sampleRate:16000},[data.buffer])
      },response)
      const last=await exchange(worker,signal,()=>send('retrieveFinalResult'),response)
      return [part.text,last.text].filter(Boolean).join(' ').trim()
    } finally {send('remove')}
  }

  function close() {
    for(const worker of [translator,english,hindi,indic?.worker,conformer?.worker]) worker?.terminate()
    translator=english=hindi=indic=conformer=null
    loaded.clear()
  }
  return {translate,prepare,recognize,detect,close,ready:key=>!!(key==='en'?english:key==='hi'?hindi:conformer?.pack===key)}
}
