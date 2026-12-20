import {resources} from './model-runtime.js'

export async function vision(assets) {
  const files=resources(assets)
  try {
    const ort=await files.runtime()
    const model=await ort.InferenceSession.create(new Uint8Array(assets.model),{
      executionProviders:['wasm'],enableCpuMemArena:false,enableMemPattern:false
    })
    return {ort,model}
  } finally {files.release()}
}
