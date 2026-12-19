// Worker modules and runtime URLs are local blobs from verified model files.
export function resources(assets) {
  const urls=[]
  function resource(name,type='text/javascript') {
    const url=URL.createObjectURL(new Blob([assets[name]],{type}))
    urls.push(url)
    return url
  }
  const text=name=>new TextDecoder().decode(assets[name])
  const json=name=>JSON.parse(text(name))
  const module=name=>import(resource(name))
  async function runtime() {
    const ort=await module('ort.wasm.min.mjs')
    ort.env.wasm.numThreads=1
    ort.env.wasm.wasmPaths={
      mjs:resource('ort-wasm-simd-threaded.mjs'),
      wasm:resource('ort-wasm-simd-threaded.wasm','application/wasm')
    }
    return ort
  }
  async function phonemizer() {
    const prefix=assets['full-espeak-ng.js']?'full-':''
    const create=(await module(prefix+'espeak-ng.js')).default
    const data=assets[prefix+'espeak-ng.data']
    return create({getPreloadedPackage:()=>data})
  }
  return {module,runtime,phonemizer,text,json,release:()=>urls.forEach(url=>URL.revokeObjectURL(url))}
}
