import {vision} from '../shared/vision.js'

let session
self.onmessage=async({data})=>{
  try {
    if(data.assets) {
      session=await vision(data.assets)
      return postMessage({ready:true})
    }
    const {width,height,rgba}=data
    const {ort,model}=session
    const n=width*height,values=new Float32Array(n*3)
    for(let i=0;i<n;i++) for(let c=0;c<3;c++) values[c*n+i]=rgba[4*i+c]/255
    const input=new ort.Tensor('float32',values,[1,3,height,width])
    const {output}=await model.run({input})
    const size=n*16
    if(output.data.length!==size*3) throw Error('Unexpected upscaler output size.')
    const pixels=new Uint8ClampedArray(size*4)
    for(let i=0;i<size;i++) {
      for(let c=0;c<3;c++) pixels[i*4+c]=output.data[c*size+i]*255
      pixels[i*4+3]=255
    }
    postMessage({pixels},[pixels.buffer])
  } catch(e) {postMessage({error:e.message || 'Could not enhance this image.'})}
}
