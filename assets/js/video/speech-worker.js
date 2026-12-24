import {loadFiles} from './speech-files.mjs'
import {detectSpeech} from './detect.js'

async function prepare(offline) {
  const files=await loadFiles(offline,progress=>postMessage({progress}))
  postMessage({stage:'Preparing speech recognition on this device…'})
  // Supply the integrity-checked runtime, weights and tokenizer directly.
  // No network fallback is allowed once the worker receives audio.
  self.fetch=async input=>{
    const path=new URL(input.url || input,self.location.href).pathname
    const data=files.get(path.split('/').pop())
    return data?new Response(data,{headers:{'Content-Length':data.byteLength}}):new Response(null,{status:404})
  }
  const url=URL.createObjectURL(new Blob([files.get('transformers.min.js')],{type:'text/javascript'}))
  try {
    const {pipeline,env}=await import(url)
    env.allowRemoteModels=false
    env.allowLocalModels=true
    env.useBrowserCache=false
    env.backends.onnx.wasm.numThreads=1
    env.backends.onnx.wasm.wasmPaths={}
    env.backends.onnx.wasm.wasmBinary=new Uint8Array(files.get('ort-wasm-simd-threaded.jsep.wasm'))
    const transcribe=await pipeline('automatic-speech-recognition','Xenova/whisper-tiny',{device:'wasm',dtype:'q8'})
    files.clear()
    return transcribe
  } finally {URL.revokeObjectURL(url)}
}

let recognize
self.onmessage=async({data})=>{
  try {
    if(!data.samples) {
      recognize=await prepare(data.offline)
      postMessage({ready:true})
      return
    }
    if(data.detect){
      postMessage({detection:await detectSpeech(recognize,data.samples,data.separate)})
      return
    }
    const result=await recognize(data.samples,{
      return_timestamps:true,task:'transcribe',language:data.language || undefined,
      chunk_length_s:28,stride_length_s:4
    })
    postMessage({chunks:result.chunks || []})
  } catch(e) {
    const message=e.message || ''
    postMessage({error:/^Could not download|^The saved caption/.test(message)?message:
      'Speech recognition failed on this device. Try a shorter recording or close other tabs.'})
  }
}
