import assert from 'node:assert/strict'
import {chooseQuality} from '../assets/js/call/quality.mjs'

function report(bitrate,rtt=.08,loss=0){
  return new Map([
    ['transport',{type:'transport',selectedCandidatePairId:'direct'}],
    ['other',{type:'candidate-pair',availableOutgoingBitrate:50000}],
    ['direct',{type:'candidate-pair',availableOutgoingBitrate:bitrate,currentRoundTripTime:rtt}],
    ['feedback',{type:'remote-inbound-rtp',fractionLost:loss}]
  ])
}
const fast=report(3500000)
let state=chooseQuality({level:3,healthy:0},report(120000))
assert.equal(state.level,0)
for(const level of [0,0,1,1,1,2,2,2,3]){
  state=chooseQuality(state,fast)
  assert.equal(state.level,level)
}
assert.equal(chooseQuality(state,report(2000000,.12,.15)).level,0)
assert.equal(chooseQuality(state,report(3000000,.54)).level,1)
assert.equal(chooseQuality(state,report(600000)).level,2)
assert.equal(chooseQuality(state,report(260000)).level,1)
assert.equal(chooseQuality(state,report(undefined,.08,.01)).level,3)
assert.equal(chooseQuality(state,new Map()).level,3)
console.log('Quality policy passed for bandwidth, loss, delay, recovery and unavailable estimates.')
