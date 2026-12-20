import assert from 'node:assert/strict'
import {tiles,dimensions} from '../assets/js/upscale/model.mjs'

for(const [w,h] of [[11,1],[1,235],[178,213],[560,704],[361,407]]) {
  const covered=new Uint8Array(w*h)
  for(const {x,y,width,height,left,top,right,bottom} of tiles(w,h)) {
    assert(x>=left && y>=top && x+width+right<=w && y+height+bottom<=h)
    for(let j=y;j<y+height;j++) for(let i=x;i<x+width;i++) covered[j*w+i]++
  }
  assert(covered.every(n=>n===1))
}
assert.deepEqual(dimensions(161,111,4),{width:644,height:444})
for(const [w,h] of [[6000,4000],[1500,1000],[4000,800],[10000,40]]) {
  const {width,height}=dimensions(w,h,4)
  assert(width*height<=16777216 && width<=16384 && height<=16384)
  assert(Math.abs(height-width*h/w)<2)
}
console.log('Tile coverage, overlap and output limits passed')
