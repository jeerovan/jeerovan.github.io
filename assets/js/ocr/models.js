import {packs,revision} from './packs.mjs'
import {languages} from './languages.mjs'
import {bytes} from '../shared/controls.js'

// Only public model IDs enter this URL. Fetch verifies the pinned hash for
// cached responses too. Pass bytes to the worker so it needs no remote URLs.
export async function loadModels(codes,signal,notify) {
  const models=[],transfers=[]
  for(const code of codes) {
    signal.throwIfAborted()
    const language=languages.find(item=>item.code===code)
    if(!language) throw new Error('Choose a supported OCR language.')
    if(!language.remote) {
      models.push(code)
      continue
    }
    const [size,sha]=packs[code]
    notify(`Loading ${language.name} · ${bytes(size)}…`)
    const timeout=new AbortController()
    const abort=()=>timeout.abort()
    signal.addEventListener('abort',abort,{once:true})
    const timer=setTimeout(abort,120000)
    try {
      const url=`https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/${revision}/${code}.traineddata`
      const response=await fetch(url,{
        signal:timeout.signal,integrity:'sha256-'+sha,credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'
      })
      if(!response.ok) throw new Error()
      const data=new Uint8Array(await response.arrayBuffer())
      if(data.length!==size) throw new Error()
      models.push({code,data})
      transfers.push(data.buffer)
    } catch {
      signal.throwIfAborted()
      throw new Error(`Could not load the verified ${language.name} OCR model. Check your connection or choose another language.`)
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
    }
  }
  return {models,transfers}
}
