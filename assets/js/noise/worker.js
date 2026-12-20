import {processor} from './model.mjs'

let processBlock
self.onmessage=async({data})=>{
  try {
    if(data.runtime) {
      const url=URL.createObjectURL(new Blob([data.runtime],{type:'text/javascript'}))
      try {
        const {Rnnoise}=await import(url)
        const engine=await Rnnoise.load()
        if(engine.frameSize!==480) throw Error('Unexpected RNNoise frame size.')
        processBlock=processor(engine.createDenoiseState(),data.settings)
      } finally {URL.revokeObjectURL(url)}
      postMessage({ready:true})
    } else {
      const result=processBlock(data.pcm,data.last)
      postMessage(result,[result.pcm.buffer])
    }
  } catch(error) {postMessage({error:error.message || 'Noise reduction failed.'})}
}
