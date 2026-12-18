// Fixed public artifacts. No user data is included in the request or cache key.
export const cacheName='jeerovan-whisper-tiny-1'
const runtime='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/'
const model='https://huggingface.co/Xenova/whisper-tiny/resolve/5332fcc35e32a33b86612b9a57a89be7906102b1/'
const files=[
  ['config.json',2248,'2b2e4e519084e0ea028b19b153f95202735a971870d6844aa26e559edd292e94'],
  ['generation_config.json',3716,'68ac791fcb4999461a313472125042934656240ba1cba7d1c2627fcbb19ac24c'],
  ['ort-wasm-simd-threaded.jsep.wasm',21596019,'c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39'],
  ['preprocessor_config.json',339,'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
  ['tokenizer.json',2480466,'27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
  ['tokenizer_config.json',282683,'2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce'],
  ['transformers.min.js',888173,'aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa'],
  ['decoder_model_merged_quantized.onnx',30727765,'6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0'],
  ['encoder_model_quantized.onnx',10124910,'fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e']
]
export const totalBytes=files.reduce((n,[,size])=>n+size,0)
export function assetURL(name) {
  if(name.endsWith('.wasm') || name.endsWith('.js')) return runtime+name
  return model+(name.endsWith('.onnx')?'onnx/':'')+name
}
export async function cacheInfo() {
  try {
    if(!await caches.has(cacheName)) return 0
    const cache=await caches.open(cacheName)
    const urls=new Set((await cache.keys()).map(r=>r.url))
    return files.reduce((n,[name,size])=>n+(urls.has(assetURL(name))?size:0),0)
  } catch {return 0}
}
async function verified(response,size,expected) {
  if(!response?.ok) return null
  const buffer=await response.arrayBuffer()
  if(buffer.byteLength!==size) return null
  const hash=await crypto.subtle.digest('SHA-256',buffer)
  const actual=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
  return actual===expected?buffer:null
}
export async function loadFiles(offline,progress) {
  let cache
  try {cache=await caches.open(cacheName)} catch {}
  let done=0
  const result=new Map()
  for(const [name,size,hash] of files) {
    const url=assetURL(name)
    let buffer
    try {buffer=await verified(await cache?.match(url),size,hash)} catch {}
    if(!buffer) {
      if(offline) throw Error('The saved caption files are incomplete. Remove the model and download it again.')
      try {
        const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(150000)})
        buffer=await verified(response,size,hash)
      } catch {}
      if(!buffer) throw Error('Could not download and verify the speech model. Check your connection and retry, or import subtitles.')
      try {await cache?.put(url,new Response(buffer))} catch {}
    }
    result.set(name,buffer)
    done+=size
    progress(done/totalBytes)
  }
  return result
}
