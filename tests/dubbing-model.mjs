import assert from 'node:assert/strict'
import {initial,checkDuration,checkLine,ready,clipKey,assignVoice,readScript,saveScript,canTranscribe} from '../assets/js/dubbing/model.mjs'
import {maxDuration} from '../assets/js/video/model.mjs'

assert.equal(maxDuration,120)
assert.equal(checkDuration(5400),5400)
for(const n of [5400.001,NaN,-1,Infinity,0]) assert.throws(()=>checkDuration(n))
assert(canTranscribe('zh-Hans') && canTranscribe('nb') && !canTranscribe('ug'))
const media={duration:5400}
const content='1\n00:00:00,000 --> 00:00:01,250\nOne\n\n2\n01:29:57,000 --> 01:30:00,000\nTwo'
const state=readScript('original.srt',content,media,initial())
const [a,b]=state.rows
assert.throws(()=>checkLine({...b,end:5400.001},5400,1))
assert.throws(()=>readScript('a.srt',content,{duration:5399},state))
a.target='एक'
b.target='दो'
assignVoice(state.rows,a,'ahana')
assert.equal(b.voice,'')
a.speaker=b.speaker='Host'
assignVoice(state.rows,b,'charvi')
assert.equal(a.voice,b.voice)
a.clip={key:clipKey(a,state)}
assert(ready(a,state))
assert(!ready({...a,target:'तीन'},state))
assert(!ready({...a,end:1},state))
assert(!ready({...a,voice:'ahana'},state))
assert(ready({...a,start:1,end:2.25},state))
state.cursor=42
state.reduce=true
const saved=saveScript(state,media)
assert(!saved.includes('clip'))
const restored=readScript('dub.json',saved,media)
assert.equal(restored.cursor,42)
assert.equal(restored.reduce,true)
const legacy=JSON.parse(saved)
delete legacy.reduce
assert.equal(readScript('legacy.json',JSON.stringify(legacy),media).reduce,false)
assert.equal(restored.rows[1].end,5400)
assert(!ready(restored.rows[0],restored))
assert.throws(()=>readScript('wrong.json',saved,{duration:30}))
for(const change of [{level:200},{reduce:'false'},{cursor:-1},{from:'invalid'},{to:'xx'},{voice:'device'},
  {rows:[{...a,voice:'device'}]},{rows:[{...a,start:-1}]},{rows:[{...a,text:null}]}]) {
  assert.throws(()=>readScript('bad.json',JSON.stringify({...JSON.parse(saved),...change}),media))
}
console.log('Dubbing duration, timed dialogue, speaker assignment, stale voice detection and script validation passed.')
