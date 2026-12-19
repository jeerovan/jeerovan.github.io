import assert from 'node:assert/strict'
import {phrases,newPart,save,read,supported,maxParts} from '../assets/js/tts/model.mjs'
import {voiceOptions,downloadable} from '../assets/js/translator/languages.mjs'
import {greeting} from '../assets/js/translator/previews.mjs'

assert.equal(supported.length,59)
let neural=0
for(const lang of supported) {
  const voices=voiceOptions(lang,false)
  assert(voices.length>0 && voices.every(([id])=>id!=='device'))
  assert(!phrases({lang,text:greeting[lang]}).next().done,lang)
  if(voices.some(([id])=>!['world','voice'].includes(id))) neural++
}
assert.equal(neural,36)
assert.deepEqual(downloadable('hi','charvi'),{pack:'neural',id:'charvi'})
assert.deepEqual(downloadable('en','voice'),{pack:'voice'})
assert.deepEqual(downloadable('es','piper-es-davefx'),{pack:'piper-es-davefx'})

const part={...newPart(),text:'Hello. How are you?\r\n🙏\nGoodbye!'}
assert.deepEqual([...phrases(part)],['Hello.','How are you?','Goodbye!'])
const unicode='文'.repeat(139)+'𠮷'+'字'.repeat(160)
const pieces=[...phrases({text:unicode,lang:'zh-Hans'})]
assert.equal(pieces.join(''),unicode)
assert(pieces.every(s=>Array.from(s).length<=140 && s.isWellFormed()))
const devanagari='क'.repeat(139)+'का'
assert.deepEqual([...phrases({text:devanagari,lang:'hi'})],['क'.repeat(139),'का'])
assert.deepEqual([...phrases({...part,text:'? … 🎧'})],[])

const parts=[part,{...part,lang:'es',voice:'piper-es-davefx',speed:1.25,pause:2}]
assert.deepEqual(read('speech.json',save(parts)),parts)
for(const bad of [{voice:'device'},{lang:'xx'},{lang:'es'},{speed:-1},{pause:50},{text:5}])
  assert.throws(()=>read('bad.json',save([{...part,...bad}])),/valid script/)
for(const bad of ['null','{',save([]),save(Array(maxParts+1).fill(part))])
  assert.throws(()=>read('bad.json',bad),/valid script/)
assert.equal(read('speech.VTT','WEBVTT\n\n00:02.000 --> 00:04.000\n<i>Hello!</i>')[0].text,'Hello!')
assert.equal(read('a.txt','  こんにちは  ')[0].text,'こんにちは')
assert.throws(()=>read('bad.txt','\0'),/UTF-8/)
console.log('Speech studio voice catalog, sentence boundaries, script round trips and validation passed')
