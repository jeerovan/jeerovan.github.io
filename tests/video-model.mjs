import assert from 'node:assert/strict'
import {project,clip,arrange,length,split,parseCaptions,subtitles,readStyle,styleFile,dimensions,speechCues} from '../assets/js/video/model.mjs'
import {detectTempo,trimPauses} from '../assets/js/video/sound.mjs'
import {outputPlan,retryRate} from '../assets/js/video/compression.mjs'

const assets=new Map([[1,{id:1,width:720,height:1280}],[2,{id:2,duration:1.7,moments:[.5]}],[3,{id:3,duration:20,moments:[.9]}]])
const s=project()
s.clips=Array.from(assets.values(),clip)
arrange(s,assets)
assert.equal(length(s.clips),15)
assert.equal(s.clips[1].duration,1.7)
s.clips[0].locked=true
const locked=structuredClone(s.clips[0])
s.style.look='beat'
s.style.target=12
arrange(s,assets)
assert.deepEqual(s.clips[0],locked)
assert.equal(length(s.clips),12)
const before=length(s.clips)
split(s.clips,2,.7)
assert.equal(before,length(s.clips))
assert.equal(s.clips[3].start,Number((s.clips[2].start+.7).toFixed(3)))
assert.throws(()=>split(s.clips,2,.05))
assert.deepEqual(dimensions(s.style,assets.get(1)),{width:720,height:1280})
const capped=project()
capped.clips=[{...clip(assets.get(1)),duration:12}]
Object.assign(capped.style,{compress:true,limitMB:.65})
const plan=outputPlan(capped,assets)
assert.equal(plan.limit,650000)
assert.equal(plan.width,480)
assert.equal(retryRate(plan,plan.limit,plan.rate),0)
assert(retryRate(plan,plan.limit+50000,plan.rate)<plan.rate)
capped.style.limitMB=.1
assert(outputPlan(capped,assets).error)
for(const invalid of ['',.05,.705,251,NaN]) {
  capped.style.limitMB=invalid
  assert(outputPlan(capped,assets).error)
}
capped.style.limitMB='0.70'
assert.equal(outputPlan(capped,assets).limit,700000)
capped.style.compress=false
assert.equal(outputPlan(capped,assets).limit,0)
for(const look of ['beat','calm','story']) for(const goal of [1,10,30,120]) {
  const state=project()
  state.clips=Array.from({length:39},(_,i)=>clip(assets.get(i%3+1)))
  Object.assign(state.style,{look,target:goal,bpm:97})
  arrange(state,assets)
  for(const c of state.clips) {
    assert(c.duration>=.2 && c.start>=0)
    assert(c.start+c.duration<=(assets.get(c.id).duration || 120)+.0001)
  }
  assert(length(state.clips)<=120)
}
s.style.title='Private'
assert(!styleFile(s.style).includes('Private'))
assert.equal(readStyle(styleFile(s.style)).look,'beat')
assert.throws(()=>readStyle('{"type":"unknown"}'))
const cues=parseCaptions('WEBVTT\n\n00:00.250 --> 00:02.100\nHello\nworld')
assert.deepEqual(parseCaptions(subtitles(cues)),cues)
assert.deepEqual(parseCaptions(subtitles([...cues,{start:1,end:2,text:'Later'}],.75)),[{...cues[0],end:.75}])
assert.throws(()=>subtitles(cues,.15))
assert.throws(()=>subtitles([{start:0,end:1,text:'  '}]))
assert.throws(()=>parseCaptions('Not subtitles'))
const draft=speechCues([{timestamp:[0,1],text:' Test '},{timestamp:[.8,null],text:'two words '.repeat(16)}],5)
assert.deepEqual(draft[0],{start:0,end:1,text:'Test'})
assert.equal(draft[1].start,1)
assert.equal(draft.at(-1).end,5)
assert(draft.every(c=>c.end>c.start && c.text.length<=72))
assert.throws(()=>speechCues([{timestamp:[6,null],text:'Past end'}],3))
assert.throws(()=>speechCues([],1))
const audio=new Float32Array(8000*8)
const buffer={duration:8,sampleRate:8000,length:audio.length,numberOfChannels:1,getChannelData:()=>audio}
assert.equal(detectTempo(buffer),null)
for(let i=0;i<16;i++) audio.fill(.9,i*4000,i*4000+600)
assert.equal(detectTempo(buffer).bpm,120)
audio.fill(.5)
audio.fill(0,8000*2,8000*4)
const trimmed=trimPauses({start:0,duration:8},buffer,-40,.5,.1)
assert.deepEqual(trimmed.map(c=>[c.start,c.duration]),[[0,2.1],[3.9,4.1]])
console.log('Timing limits, split points, locks, subtitles, style privacy, tempo and pauses passed')
