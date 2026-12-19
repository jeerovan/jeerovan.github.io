import {resources} from '../shared/model-runtime.js'

let ort,session,portrait

async function start(assets,kind) {
  const files=resources(assets)
  try {
    portrait=kind==='people'
    ort=await files.runtime()
    session=await ort.InferenceSession.create(new Uint8Array(assets[kind]))
  } finally {files.release()}
}

async function predict({data,width,height}) {
  const area=width*height
  const input=new Float32Array(area*3)
  const mean=[.485,.456,.406],std=[.229,.224,.225]
  for(let channel=0;channel<3;channel++) {
    for(let i=0;i<area;i++) {
      const v=data[i*4+channel]/255
      input[channel*area+i]=portrait?2*v-1:(v-mean[channel])/std[channel]
    }
  }
  const tensor=new ort.Tensor('float32',input,[1,3,height,width])
  const output=session.outputNames[0]
  const result=await session.run({[session.inputNames[0]]:tensor},[output])
  const weights=result[output].data
  if(weights.length!==area || !weights.every(Number.isFinite)) throw Error('Invalid output')
  const alpha=Uint8ClampedArray.from(weights,v=>v*255)
  postMessage({alpha},[alpha.buffer])
}

self.onmessage=async({data})=>{
  try {
    if(data.assets) {
      await start(data.assets,data.kind)
      postMessage({ready:true})
    } else await predict(data)
  } catch {
    postMessage({error:'Could not run the background model on this device. Close other tabs and retry.'})
  }
}
