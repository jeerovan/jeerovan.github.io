import assert from 'node:assert/strict'
import {cropFor,modelInput} from '../assets/js/remover/model.mjs'

for(const [w,h,area] of [
  [2048,1200,{x:40,y:900,width:140,height:180}],
  [6000,300,{x:5000,y:6,width:900,height:240}],
  [100,100,{x:0,y:0,width:18,height:9}],
  [200,700,{x:155,y:670,width:45,height:30}]
]) {
  const {x,y,size}=cropFor(w,h,area)
  assert(x<=area.x && y<=area.y)
  assert(x+size>=area.x+area.width && y+size>=area.y+area.height)
  assert(size>=area.width && size>=area.height)
}
const n=512*512,rgb=new Uint8ClampedArray(n*4).fill(255),mask=new Uint8ClampedArray(n*4)
const i=201*512+300
mask[i*4+3]=255
const data=modelInput(rgb,mask)
assert.equal(data.length,n*4)
assert.equal(data[i],0)
assert.equal(data[i+n*3],1)
assert.equal(data[i-1+n*3],1)
assert.equal(data[40],1)
assert.equal(data[40+3*n],0)
assert.throws(()=>modelInput(rgb,new Uint8ClampedArray(mask.length)),/selection|paint/i)
console.log('Edge crops, mask dilation and masked model inputs passed')
