import assert from 'node:assert/strict'
import {analyze,project,originalPosition} from '../assets/js/recorder/wave.mjs'
import {compact,rate,pauseCuts} from '../assets/js/noise/model.mjs'

const samples=new Int16Array(rate*14+171)
samples.fill(9000,0,rate*8)
samples.fill(6000,rate*11,rate*12)
samples.fill(-8800,rate*13)
const pcm=new Blob([samples])
const {peaks,gaps}=await analyze(pcm,new AbortController().signal)
assert.equal(peaks[0],9000)
assert.equal(peaks.at(-1),8800)
const cuts=pauseCuts(gaps)
assert.deepEqual(cuts,[{start:rate*8+9600,end:rate*11-9600}])
const shortened=await compact(pcm,gaps)
assert.equal(shortened.size,pcm.size-2*(rate*3-19200))
assert.equal(project(rate*9,cuts),rate*8+9600)
assert.equal(project(rate*11,cuts),rate*8+19200)
for(const t of [0,rate,rate*8,rate*12,rate*13]) assert.equal(originalPosition(project(t,cuts),cuts),t)
const cancel=new AbortController()
cancel.abort()
await assert.rejects(analyze(pcm,cancel.signal),{name:'AbortError'})
console.log('Waveform peaks, cross-block silence, sub-frame tail, bookmark timing and cancellation passed')

const messages=[]
let Processor
globalThis.AudioWorkletProcessor=class {port={postMessage:message=>messages.push(message)}}
globalThis.sampleRate=rate
globalThis.registerProcessor=(name,ctor)=>{assert.equal(name,'voice-input');Processor=ctor}
await import('../assets/js/recorder/capture-worklet.js')
const processor=new Processor()
const feed=n=>processor.process([[new Float32Array(n).fill(.25)]])
const send=data=>processor.port.onmessage({data})
feed(rate+128)
send('pause')
feed(rate)
send('resume')
feed(64)
send('stop')
const blocks=messages.filter(m=>m.pcm)
assert.deepEqual(blocks.map(m=>m.pcm.length),[rate,128,64])
assert.equal(blocks[2].position,rate+192)
assert(blocks.every(m=>m.pcm.every(v=>v===8192)))
assert(messages.at(-1).done)
const edge=new Processor()
let captured=0,finished=0
edge.port.postMessage=message=>{
  if(message.pcm) captured+=message.pcm.length
  if(message.done) finished++
}
const frame=[[new Float32Array(128)]]
let active=true
for(let i=0;i<5400*rate/128 && active;i++) active=edge.process(frame)
assert.equal(active,false)
assert.equal(captured,5400*rate)
assert.equal(finished,1)
console.log('Capture chunk lengths, pause exclusion, stop flush and 90-minute boundary passed')
