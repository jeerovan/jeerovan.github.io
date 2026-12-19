import {modelCache} from '../shared/model-cache.js'
import {ort} from '../shared/ort-files.mjs'

const models={
  objects:['objects',4574861,'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
    'https://huggingface.co/BritishWerewolf/U-2-Netp/resolve/7112208dbac3a3642496c8d54e2f0f9bb3dc1dc8/onnx/model.onnx'],
  people:['people',12984781,'25f165da9bfd30830a575f1f0490f1acd995975cb349bc02f3d79332e1fe5cf6',
    'https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model_fp16.onnx']
}
const store=modelCache('jeerovan-background-1')
export const clearModels=store.clear
export async function plan(kind) {
  return {kind,...await store.plan([...ort,models[kind]])}
}

// One serial worker per dialog run or batch. Termination also frees the WASM heap.
export async function createModel(selection,signal,report) {
  const assets=await store.load(selection,signal,report)
  report('Starting the background model…')
  const worker=new Worker(new URL('./subject-worker.js',import.meta.url),{type:'module'})
  function request(payload,transfer) {
    signal.throwIfAborted()
    return new Promise((resolve,reject)=>{
      const abort=()=>finish(signal.reason)
      const timer=setTimeout(()=>finish(new DOMException(
        'Background removal timed out. Try again with a smaller image.','TimeoutError'
      )),120000)
      function finish(error,value) {
        clearTimeout(timer)
        signal.removeEventListener('abort',abort)
        worker.onmessage=worker.onerror=worker.onmessageerror=null
        if(error) reject(error)
        else resolve(value)
      }
      signal.addEventListener('abort',abort,{once:true})
      worker.onerror=worker.onmessageerror=()=>finish(Error('Could not start the model. Try closing other tabs.'))
      worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data.alpha)
      try {worker.postMessage(payload,transfer)} catch(error) {finish(error)}
    })
  }
  const {kind}=selection
  try {await request({kind,assets},Object.values(assets))}
  catch(error) {worker.terminate();throw error}

  async function predict(image,turns=0) {
    const longest=Math.max(image.width,image.height)
    const side=n=>kind==='objects'?320:Math.max(32,Math.round(16*n/longest)*32)
    const w=side(image.width),h=side(image.height)
    const width=turns%2?h:w,height=turns%2?w:h
    const input=Object.assign(document.createElement('canvas'),{width,height})
    const ctx=input.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,width,height)
    ctx.translate(width/2,height/2)
    ctx.rotate(turns*Math.PI/2)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,-w/2,-h/2,w,h)
    const {data}=ctx.getImageData(0,0,width,height)
    input.width=0
    const alpha=await request({data,width,height},[data.buffer])
    return {alpha,width,height}
  }
  return {predict,close:()=>worker.terminate()}
}
