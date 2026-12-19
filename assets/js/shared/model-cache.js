import {verify,fetchFile} from './model-files.js'
import {bytes} from './controls.js'

// Each tool owns its downloads. Identify missing files before asking for consent.
export function modelCache(cacheName) {
  const memory=new Map()

  async function storage() {
    try {return await caches.open(cacheName)} catch {return null}
  }

  async function plan(entries) {
    if(!globalThis.crypto?.subtle || !globalThis.Worker || !globalThis.WebAssembly)
      throw Error('Use a current browser over HTTPS or localhost to run this model.')
    const cache=await storage()
    const missing=new Set()
    for(const [,,,url] of entries) {
      if(!memory.has(url) && !await cache?.match(url).catch(()=>null)) missing.add(url)
    }
    const total=entries.reduce((n,[,size,,url])=>n+(missing.has(url)?size:0),0)
    return {entries,missing,total,cache}
  }

  async function clearModels() {
    memory.clear()
    if(globalThis.caches) await caches.delete(cacheName)
  }

  async function load({entries,missing,total,cache},signal,report) {
    const assets={}
    let received=0
    for(const row of entries) {
      signal.throwIfAborted()
      const [key,length,,url]=row
      const stored=memory.get(url) || await (await cache?.match(url))?.arrayBuffer()
      if(stored && await verify(stored,row)) {
        assets[key]=memory.has(url)?stored.slice(0):stored
        continue
      }
      if(!missing.has(url)) {
        memory.delete(url)
        await cache?.delete(url)
        throw Error('A saved model file is missing or damaged. Retry to download it again.')
      }
      const data=await fetchFile(url,length,signal,n=>{
        received+=n
        report('Downloading '+bytes(received)+' of '+bytes(total)+'…')
      })
      if(!await verify(data.buffer,row)) throw Error('Could not verify the model file. Retry the download.')
      signal.throwIfAborted()
      try {await cache.put(url,new Response(data))}
      catch {memory.set(url,data.buffer.slice(0))}
      assets[key]=data.buffer
    }
    signal.throwIfAborted()
    return assets
  }

  return {plan,load,clear:clearModels}
}
