import {compare} from './model.mjs'

self.onmessage=({data})=>{
  const {original,revised,options}=data
  try {postMessage(compare(original,revised,options))}
  catch(error) {postMessage({error:error.message || 'Comparison failed. Try a shorter text.'})}
}
