import assert from 'node:assert/strict'
import {pauseCuts,compact,processor} from '../assets/js/noise/model.mjs'

const gap=[{start:48000,end:192000}]
assert.deepEqual(pauseCuts(gap),[{start:57600,end:182400}])
assert.deepEqual(pauseCuts([{start:0,end:24000}]),[])
const speech=new Int16Array(240000).fill(1234)
speech.fill(0,48000,192000)
const cut=await compact(new Blob([speech]),gap)
assert.equal(cut.size,115200*2)
assert.equal(new Int16Array(await cut.arrayBuffer())[115199],1234)

// A two-frame processor delay must be removed across blocks and at the tail.
const delay=[new Float32Array(480),new Float32Array(480)]
const run=processor({processFrame(a){delay.push(a.slice());a.set(delay.shift());return 1}},{strength:1})
const input=Float32Array.from({length:5003},(_,i)=>Math.sin(i*.02)*.4)
const a=run(input.slice(0,4800),false),b=run(input.slice(4800),true)
const samples=Int16Array.from([...a.pcm,...b.pcm])
assert.equal(samples.length,input.length)
for(let i=0;i<input.length;i++) assert(Math.abs(samples[i]/32768-input[i])<.00005)
console.log('Delay compensation, partial last frame and silence shortening passed')
