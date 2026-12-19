import {unsignedConvolution} from './convolution.js'

// NeMo's 16 kHz input uses 25 ms Hann windows every 10 ms and 80 Slaney mel bins.
const size=512
const windowFn=Float32Array.from({length:400},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/400))
const hz=x=>x<=15?x*200/3:1000*6.4**((x-15)/27)
const limit=15+27*Math.log(8)/Math.log(6.4)
const edges=Array.from({length:82},(_,i)=>hz(i*limit/81))
const filters=Array.from({length:80},(_,m)=>{
  const [a,b,c]=edges.slice(m,m+3),bins=[]
  for(let i=0;i<=256;i++) {
    const f=16000*i/size
    if(f>a && f<c) bins.push([i,2*Math.min((f-a)/(b-a),(c-f)/(c-b))/(c-a)])
  }
  return bins
})

function power(real,imag) {
  for(let i=1,j=0;i<size;i++) {
    let bit=size>>1
    for(;j&bit;bit>>=1) j^=bit
    j^=bit
    if(i<j) [real[i],real[j]]=[real[j],real[i]]
  }
  for(let half=1;half<size;half*=2) {
    for(let k=0;k<half;k++) {
      const c=Math.cos(Math.PI*k/half),s=-Math.sin(Math.PI*k/half)
      for(let i=k;i<size;i+=half*2) {
        const j=i+half
        const x=real[j]*c-imag[j]*s,y=real[j]*s+imag[j]*c
        real[j]=real[i]-x
        imag[j]=imag[i]-y
        real[i]+=x
        imag[i]+=y
      }
    }
  }
  for(let i=0;i<=256;i++) real[i]=real[i]**2+imag[i]**2
}

function features(samples,frames) {
  const mel=new Float32Array(80*frames)
  const real=new Float64Array(size),imag=new Float64Array(size)
  for(let t=0;t<frames;t++) {
    real.fill(0)
    imag.fill(0)
    for(let i=0;i<400;i++) {
      const position=t*160+i-200
      if(position>=0 && position<samples.length)
        real[i+56]=(samples[position]-.97*(samples[position-1]||0))*windowFn[i]
    }
    power(real,imag)
    filters.forEach((bins,m)=>{
      let energy=2**-24
      for(const [index,w] of bins) energy+=w*real[index]
      mel[m*frames+t]=Math.log(energy)
    })
  }
  for(let m=0;m<80;m++) {
    const row=mel.subarray(m*frames,(m+1)*frames)
    const mean=row.reduce((a,b)=>a+b,0)/frames
    const std=Math.sqrt(row.reduce((a,b)=>a+(b-mean)**2,0)/Math.max(1,frames-1))+1e-5
    for(let t=0;t<frames;t++) row[t]=(row[t]-mean)/std
  }
  return mel
}

export async function recognizer(assets,files,pack) {
  const ort=await files.runtime()
  const model=await ort.InferenceSession.create(unsignedConvolution(new Uint8Array(assets[pack])))
  const vocab=files.text('tokens-'+pack.slice(4)).trimEnd().split('\n').map(line=>line.replace(/\s+\d+\s*$/,''))
  return async({samples})=>{
    const frames=Math.floor(samples.length/160)+1
    const input=new ort.Tensor('float32',features(samples,frames),[1,80,frames])
    const length=new ort.Tensor('int64',BigInt64Array.of(BigInt(frames)),[1])
    const output=await model.run({[model.inputNames[0]]:input,[model.inputNames[1]]:length})
    const {dims,data}=output[model.outputNames[0]]
    const width=dims.at(-1)
    if(width!==vocab.length) throw Error('Speech vocabulary mismatch')
    let last=-1,text=''
    for(let start=0;start<data.length;start+=width) {
      let best=0
      for(let i=1;i<width;i++) if(data[start+i]>data[start+best]) best=i
      if(best!==last && best!==width-1 && best!==0) text+=vocab[best]
      last=best
    }
    return text.replaceAll('▁',' ').trim()
  }
}
