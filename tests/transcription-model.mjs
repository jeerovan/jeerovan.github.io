import assert from 'node:assert/strict'
import {clock,segments,transcript,languages,cutPoint,spokenRegions} from '../assets/js/transcription/model.mjs'
import {parseCaptions} from '../assets/js/video/model.mjs'

assert.equal(new Set(languages).size,99)
assert.equal(clock(3661.9),'01:01:01')
const rows=segments([
  {text:' A   & B ',timestamp:[0,1.25]},
  {text:' नमस्ते ',timestamp:[1.18,null]},
  {text:'   ',timestamp:[2,null]},
  {text:'<b>Hi</b>',timestamp:[2.4,14]}
],26,4.5)
assert.deepEqual(rows.map(r=>[r.start,r.end]),[[26,27.25],[27.25,28],[28.4,30.5]])
rows[1].speaker='Anya'
assert.equal(transcript(rows,'txt'),'A & B\nAnya: नमस्ते\n<b>Hi</b>')
assert.match(transcript(rows,'timed'),/\[00:00:27\] Anya: नमस्ते/)
const srt=transcript(rows,'srt')
assert.match(srt,/00:00:26,000 --> 00:00:27,250/)
assert.equal(parseCaptions(srt).length,3)
const vtt=transcript(rows,'vtt')
assert.match(vtt,/^WEBVTT\n\n1\n00:00:26\.000 --> 00:00:27\.250/)
assert(vtt.includes('&lt;b&gt;Hi&lt;/b&gt;') && vtt.includes('A &amp; B'))
assert.equal(transcript([{...rows[0],text:' '}],'srt'),'')
assert.match(transcript([{...rows[0],start:90000,end:90001}],'srt'),/25:00:00,000/)
const signal=new Float32Array(2800).fill(.4)
signal.fill(0,2210,2220)
assert.equal(cutPoint(signal,100),2215)
const quiet=new Float32Array(2800)
assert.deepEqual(spokenRegions(quiet,100),[])
quiet.fill(.3,100,200)
quiet.fill(.3,2400,2600)
assert.deepEqual(spokenRegions(quiet,100),[[80,220],[2380,2620]])
console.log('Language list, segment timing, exports, silent split points and subtitle round trips passed.')
