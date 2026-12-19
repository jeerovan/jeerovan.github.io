import {resources} from '../shared/model-runtime.js'
import {recognizer} from './conformer.js'
import {translator} from './indic.js'

let run
self.onmessage=async({data})=>{
  try {
    if(data.assets) {
      const {assets,pack}=data
      const files=resources(assets)
      const create=pack.startsWith('stt-')?recognizer:translator
      try {run=await create(assets,files,pack)}
      finally {files.release()}
      postMessage({ready:true})
    } else postMessage({result:await run(data)})
  } catch(e) {postMessage({error:e.message || 'Could not run this model'})}
}
