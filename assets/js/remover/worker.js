import {vision} from '../shared/vision.js'
import {modelInput} from './model.mjs'

self.onmessage=async({data:{assets,rgb,mask}})=>{
  try {
    const values=modelInput(rgb,mask)
    const {ort,model}=await vision(assets)
    const input=new ort.Tensor('float32',values,[1,4,512,512])
    const {output}=await model.run({input})
    const n=512*512,pixels=new Uint8ClampedArray(n*4)
    if(output.data.length!==n*3) throw Error('Unexpected image fill size.')
    for(let i=0;i<n;i++) {
      for(let c=0;c<3;c++) {
        const value=output.data[i+n*c]
        if(!Number.isFinite(value)) throw Error('Could not fill this area. Try a smaller selection.')
        pixels[4*i+c]=value*255
      }
      pixels[4*i+3]=255
    }
    postMessage({pixels},[pixels.buffer])
  } catch(error) {postMessage({error:error.message || 'Could not remove the object.'})}
}
