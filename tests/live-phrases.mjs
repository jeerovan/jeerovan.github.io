import assert from 'node:assert/strict'
import {phrases} from '../assets/js/live/phrases.mjs'

const received=[]
const gate=phrases(1000,(blocks,rate)=>{
  assert.equal(rate,1000)
  received.push(blocks.reduce((n,block)=>n+block.length,0))
})
function blocks(count,level=0){
  const block=new Float32Array(20).fill(level)
  for(let i=0;i<count;i++) gate.push(block)
}

blocks(1000)
blocks(3,.08)
blocks(60)
gate.flush()
assert.deepEqual(received,[], 'Ignore silence and brief clicks')
blocks(500)
blocks(20,.04)
blocks(42)
assert.deepEqual(received,[], 'Do not split mid-phrase')
blocks(1)
assert.deepEqual(received,[240+400+860], 'Preserve a short lead-in and split after a pause')
blocks(12,.1)
blocks(15)
blocks(20,.1)
gate.flush()
gate.flush()
assert.equal(received[1],940,'Flush a last phrase on stop without duplicating it')
blocks(600,.035)
assert.equal(received[2],12000,'Bound continuous speech')
blocks(50)
gate.flush()
assert.equal(received.length,3,'Do not emit empty phrases')
console.log('Live speech boundaries, silence, clicks, manual stop and duration cap passed')
