import {resources} from '../shared/model-runtime.js'
import {stems} from './files.mjs'
import {analyse,reconstruct,shape,fluteEvidence} from './spectrum.mjs'

let ort
const models=[]
async function open(assets) {
  const files=resources(assets)
  try {
    ort=await files.runtime()
    for(const key of stems) {
      const model=await ort.InferenceSession.create(new Uint8Array(assets[key]),{
        executionProviders:['wasm'],enableCpuMemArena:false,enableMemPattern:false
      })
      models.push(model)
      delete assets[key]
    }
  } finally {files.release()}
}

self.onmessage=async({data})=>{
  try {
    if(data.assets) {
      await open(data.assets)
      postMessage({ready:true})
      return
    }
    const {input,length,four}=data
    const {magnitude,spectra}=analyse(input)
    const tensor=new ort.Tensor('float32',magnitude,shape)
    const estimates=[]
    for(const model of models) {
      const result=await model.run({[model.inputNames[0]]:tensor})
      estimates.push(result[model.outputNames[0]].data)
      postMessage({progress:estimates.length/5})
    }
    const channels=reconstruct(input,spectra,estimates,length,four)
    // reconstruct normalizes estimates in place. Ignore the tail held for overlap.
    const scores=data.scan?fluteEvidence(magnitude,estimates[0],data.scan):null
    postMessage({output:{channels,scores}},channels.flat().map(x=>x.buffer))
  } catch(error) {postMessage({error:error.message || 'Could not separate this recording.'})}
}
