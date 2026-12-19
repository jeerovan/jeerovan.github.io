import assert from 'node:assert/strict'
import {analyse,block,masks,pad,reconstruct,span,fluteEvidence,findPassages} from '../assets/js/separation/spectrum.mjs'
import {files} from '../assets/js/separation/files.mjs'

assert.equal(new Set(files.map(row=>row[3])).size,7)
for(const [,size,hash,url] of files) {
  assert(size>0)
  assert.match(hash,/^[a-f0-9]{64}$/)
  assert(url.startsWith('https://'))
}
const silent=Array.from({length:4},()=>new Float32Array(1))
masks(silent)
assert.deepEqual(silent.map(e=>e[0]),[.25,.25,.25,.25])
assert.throws(()=>masks([[NaN],[1]]),/invalid audio/)
const input=[.2,.4].map((a,c)=>Float32Array.from({length:span},(_,i)=>a*Math.sin(i*(.05+c*2.2))))
const {magnitude,spectra}=analyse(input)
assert.equal(magnitude.length,2*512*1024)
for(const four of [true,false]) {
  // Uniform predictions exercise inverse FFT and overlap-add, including the high band.
  const estimates=[1,2,3,4].map(n=>new Float32Array(magnitude.length).fill(n))
  const length=four?block:12345
  const out=reconstruct(input,spectra,estimates,length,four)
  assert.equal(out.length,four?4:2)
  const weights=four?[1,4,9,16]:[1,29]
  let error=0
  for(const [i,stem] of out.entries()) for(const [c,pcm] of stem.entries()) {
    assert.equal(pcm.length,length)
    for(let j=0;j<length;j++) error=Math.max(error,Math.abs(pcm[j]-input[c][pad+j]*weights[i]/30))
  }
  assert(error<1e-6,String(error))
}
console.log('Model manifest, silent and invalid predictions, stereo separation, overlap-add and partial blocks passed')

// A high melody, then the same melody with a lower voice. The solo crosses
// the model window boundary. A brief high note should not trigger a suggestion.
const rate=44100,evidence=[]
for(const offset of [0,block]) {
  const input=Float32Array.from({length:span},(_,i)=>{
    const t=(i+offset-pad)/rate
    const lead=.3*Math.sin(2*Math.PI*660*t+2*Math.sin(36*t))
    const voice=.15*Math.sin(2*Math.PI*220*t)+.3*Math.sin(2*Math.PI*440*t)
    return t<0 || t>17?0:t<3?voice:t<3.25?lead:t<9?0:t<13?lead:lead+voice
  })
  const {magnitude}=analyse([input,input])
  evidence.push(...fluteEvidence(magnitude,new Float32Array(magnitude.length).fill(1),block))
}
const guesses=findPassages(evidence,2*block)
assert.equal(guesses.length,1)
assert(Math.abs(guesses[0].start/rate-9)<.15)
assert(Math.abs(guesses[0].end/rate-13)<.15)
