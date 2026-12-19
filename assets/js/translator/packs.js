import {cacheInfo,cacheName as englishCache,totalBytes} from '../video/speech-files.mjs'
import {packs as base} from './files.mjs'
import {neural} from './hindi-files.mjs'
import {piper,sources} from './catalog-data.mjs'
import {names,voiceName,required} from './languages.mjs'

const ort=neural.filter(([name])=>name.startsWith('ort'))
const voice=neural.filter(([name])=>name.startsWith('espeak-ng.'))
const packs={...base,...sources,ort,voice,neural:neural.filter(row=>!ort.includes(row) && !voice.includes(row))}
const index=new Map(Object.values(packs).flat().map(row=>[row[0],row]))

const cacheName='jeerovan-translator-1'
const url=([name,,,remote])=>remote || new URL('../../vendor/translator/'+name+'.bin',import.meta.url).href
const memory=new Map()
const files=ids=>[...new Set(ids)].flatMap(id=>packs[id] || [])
export const labels={
  core:'Translation engine','en-hi':'English → Hindi','hi-en':'Hindi → English',
  en:'Whisper multilingual microphone',hi:'Hindi microphone · Vosk',voice:'Basic voices',neural:'Mithi neural voices',
  world:'International voices',ort:'Shared neural engine',indic:'Indic Translate Mini',fromEnglish:'English → Indic',toEnglish:'Indic → English'
}
for(const id of Object.keys(sources)) {
  if(piper[id]) labels[id]=names[piper[id][0]]+' · Piper '+voiceName(id)
  else if(id.startsWith('stt-')) labels[id]=names[id.slice(4)]+' microphone · IndicConformer'
  else if(id.startsWith('en-')) labels[id]='English → '+names[id.slice(3)]
  else if(id.endsWith('-en')) labels[id]=names[id.slice(0,-3)]+' → English'
}
export const size=n=>(n/1e6).toFixed(1)+' MB'
export {required}

let checkedDictionary
async function storage() {
  try {
    const cache=await caches.open(cacheName)
    // An older Hindi-only pack used the same dictionary URL. Discard just
    // that obsolete file so the existing Mithi weights remain available.
    checkedDictionary??=(async()=>{
      const row=index.get('hindi-words')
      const old=await cache.match(url(row))
      if(old && !await verify(await old.arrayBuffer(),row)) await cache.delete(url(row))
    })().catch(()=>{})
    await checkedDictionary
    return cache
  } catch {return null}
}

export async function inventory() {
  const cache=await storage()
  const keys=new Set((await cache?.keys().catch(()=>[]) || []).map(r=>r.url))
  const info={}
  for(const [id,entries] of Object.entries(packs)) {
    const total=entries.reduce((n,f)=>n+f[1],0)
    const saved=entries.reduce((n,f)=>n+(keys.has(url(f))?f[1]:0),0)
    const missing=entries.reduce((n,f)=>n+(keys.has(url(f)) || memory.has(f[0])?0:f[1]),0)
    info[id]={total,saved,missing}
  }
  const saved=await cacheInfo()
  info.en={total:totalBytes,saved,missing:totalBytes-saved}
  return info
}

async function verify(data,[,length,hash]) {
  if(data?.byteLength!==length) return false
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===hash
}

// Large speech models can take several minutes over mobile data. Time out
// only when the response stops making progress, and keep Cancel immediate.
async function fetchFile(key,length,signal,progress) {
  signal.throwIfAborted()
  const transfer=new AbortController()
  const cancel=()=>transfer.abort(signal.reason)
  const stalled=()=>transfer.abort(Error('Download stalled. Check your connection and retry.'))
  signal.addEventListener('abort',cancel,{once:true})
  let timer=setTimeout(stalled,150000)
  try {
    const res=await fetch(key,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
      signal:transfer.signal})
    if(!res.ok || !res.body) throw Error('Could not download language files. Check your connection and try again.')
    const data=new Uint8Array(length)
    const reader=res.body.getReader()
    let offset=0
    while(true) {
      const {value,done}=await reader.read()
      if(done) break
      if(offset+value.length>length) {
        await reader.cancel()
        throw Error('The downloaded language file is larger than expected.')
      }
      clearTimeout(timer)
      timer=setTimeout(stalled,150000)
      data.set(value,offset)
      offset+=value.length
      progress(value.length)
    }
    if(offset!==length) throw Error('The downloaded language file could not be verified. Retry the download.')
    return data
  } catch(e) {
    transfer.signal.throwIfAborted()
    throw e
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
  }
}

export async function download(ids,signal,progress) {
  const cache=await storage()
  for(const row of files(ids)) {
    signal.throwIfAborted()
    const [name,length]=row
    if(memory.has(name)) continue
    const key=url(row)
    const saved=await cache?.match(key).catch(()=>null)
    if(saved && await verify(await saved.arrayBuffer(),row)) continue
    if(saved) await cache.delete(key)
    const data=await fetchFile(key,length,signal,progress)
    if(!await verify(data.buffer,row)) throw Error('The downloaded language file could not be verified. Retry the download.')
    signal.throwIfAborted()
    try {await cache.put(key,new Response(data))}
    catch {memory.set(name,data.buffer)}
  }
}

// No network access from readers. Always check the content before executing a worker.
export async function readFile(name,compressed=true) {
  const row=index.get(name)
  const cache=await storage()
  const bytes=memory.get(name) || await (await cache?.match(url(row)))?.arrayBuffer()
  if(!await verify(bytes,row)) {
    await cache?.delete(url(row))
    memory.delete(name)
    throw Error('A language file is missing or damaged. Try again to download it.')
  }
  if(!compressed) return memory.has(name)?bytes.slice(0):bytes
  const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

export async function loadAssets(ids,signal) {
  const assets={}
  for(const [name,,,,gzip] of files(ids)) {
    signal.throwIfAborted()
    assets[name]=await readFile(name,!!gzip || name==='hindi-words' || name.endsWith('.gz'))
  }
  signal.throwIfAborted()
  return assets
}

export async function removePacks(ids) {
  const cache=await storage()
  for(const row of files(ids)) {
    memory.delete(row[0])
    await cache?.delete(url(row))
  }
  if(ids.includes('en') && globalThis.caches) await caches.delete(englishCache)
}
