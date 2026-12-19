// Spleeter's four-network input is a stereo magnitude spectrogram at 44.1 kHz.
// Give adjacent predictions context on both sides and keep their centres.
const size=4096,half=size/2,hop=1024,frames=512,bins=1024
export const block=(frames-32)*hop
export const pad=16*hop+half
export const span=(frames-1)*hop+size
export const shape=[2,1,frames,bins]
const cos=Float64Array.from({length:size},(_,i)=>Math.cos(i*2*Math.PI/size))
const sin=Float64Array.from(cos,(_,i)=>Math.sin(i*2*Math.PI/size))
const window=cos.map(x=>(1-x)/2)
const reverse=Uint16Array.from(cos,(_,i)=>{
  let j=0
  for(let n=size;n>1;n>>=1) {j=(j<<1)|(i&1);i>>=1}
  return j
})

// In-place radix-2 FFT. The inverse normalization is folded into synthesis.
function transform(re,im,sign) {
  for(let i=0;i<size;i++) {
    const j=reverse[i]
    if(j<=i) continue
    const a=re[i],b=im[i]
    re[i]=re[j];im[i]=im[j];re[j]=a;im[j]=b
  }
  for(let width=2;width<=size;width*=2) {
    const step=size/width
    for(let at=0;at<size;at+=width) {
      for(let i=at,k=0;i<at+width/2;i++,k+=step) {
        const j=i+width/2
        const x=cos[k]*re[j]-sign*sin[k]*im[j]
        const y=cos[k]*im[j]+sign*sin[k]*re[j]
        re[j]=re[i]-x;im[j]=im[i]-y
        re[i]+=x;im[i]+=y
      }
    }
  }
}

export function analyse(channels) {
  const magnitude=new Float32Array(2*frames*bins)
  const spectra=[]
  for(const [c,channel] of channels.entries()) {
    const re=new Float64Array(size),im=new Float64Array(size)
    const real=new Float32Array(frames*(half+1)),imag=new Float32Array(real.length)
    for(let t=0;t<frames;t++) {
      const start=t*hop,index=(c*frames+t)*bins
      for(let j=0;j<size;j++) re[j]=window[j]*channel[start+j]
      im.fill(0)
      transform(re,im,-1)
      real.set(re.subarray(0,half+1),t*(half+1))
      imag.set(im.subarray(0,half+1),t*(half+1))
      for(let j=0;j<bins;j++) magnitude[index+j]=Math.sqrt(re[j]*re[j]+im[j]*im[j])
    }
    spectra.push({real,imag})
  }
  return {magnitude,spectra}
}

export function masks(estimates) {
  // Normalize across stems so their waveforms add back to the input.
  for(let j=0;j<estimates[0].length;j++) {
    let sum=1e-10
    for(const e of estimates) sum+=e[j]*e[j]
    if(!Number.isFinite(sum)) throw Error('The model returned invalid audio.')
    for(const e of estimates) e[j]=(e[j]*e[j]+1e-10/estimates.length)/sum
  }
}

// A high, narrow melody with little low-frequency support can be a flute
// misclassified as singing. High voices can look similar, so only suggest edits.
export function fluteEvidence(magnitude,mask,length) {
  const scores=new Uint8Array(Math.ceil(length/hop))
  for(let t=0;t<scores.length;t++) {
    const at=(t+(pad-half)/hop)*bins
    let total=0,low=0,high=0,peak=0,prev=0,before=0
    for(let k=5;k<512;k++) {
      const i=at+k,j=i+frames*bins
      const power=(magnitude[i]*mask[i])**2+(magnitude[j]*mask[j])**2
      total+=power
      if(k<40) low+=power
      else if(k<=150) {
        high+=power
        peak=Math.max(peak,power+prev+before)
      }
      before=prev
      prev=power
    }
    // Each bin spans ~10.8 Hz. Ignore silence, wide noise and lower harmonics.
    if(total>4 && low<total*.05 && high>total*.32 && peak>total*.18) scores[t]=1
  }
  return scores
}

// Look across window boundaries. Require a sustained phrase, allowing for
// short breaths and ornaments. There are about 43 analysis frames per second.
export function findPassages(scores,length) {
  const spans=[]
  let start=-1,last=-1,count=0
  for(let i=0;i<=scores.length;i++) {
    if(scores[i]) {
      if(start<0) start=i
      last=i
      count++
    } else if(start>=0 && (i-last>24 || i===scores.length)) {
      if(count>=40 && count>=(last-start+1)*.55)
        spans.push({start:Math.max(0,(start-2)*hop),end:Math.min(length,(last+3)*hop)})
      start=-1
      count=0
    }
  }
  return spans
}

function synthesize({real,imag},channel,mask,length) {
  const output=new Float32Array(length)
  const re=new Float64Array(size),im=new Float64Array(size)
  for(let t=0;t<frames;t++) {
    const start=t*hop-pad
    if(start>=length) break
    if(start+size<=0) continue
    const at=t*(half+1),index=(channel*frames+t)*bins
    // Above the trained band, use the mean mask in this frame.
    let mean=0
    for(let j=0;j<bins;j++) mean+=mask[index+j]/bins
    for(let j=0;j<=half;j++) {
      const gain=j<bins?mask[index+j]:mean
      re[j]=gain*real[at+j]
      im[j]=gain*imag[at+j]
      if(j>0 && j<half) {re[size-j]=re[j];im[size-j]=-im[j]}
    }
    transform(re,im,1)
    // Four overlapping periodic Hann windows have a squared sum of 1.5.
    for(let j=Math.max(0,-start);j<Math.min(size,length-start);j++)
      output[start+j]+=re[j]*window[j]/(size*1.5)
  }
  return output
}

export function reconstruct(input,spectra,estimates,length,four) {
  masks(estimates)
  const outputs=estimates.slice(0,four?3:1).map(mask=>spectra.map((s,i)=>synthesize(s,i,mask,length)))
  const residual=input.map((channel,c)=>{
    const samples=channel.slice(pad,pad+length)
    for(const channels of outputs) for(let i=0;i<length;i++) samples[i]-=channels[c][i]
    return samples
  })
  return [...outputs,residual]
}
