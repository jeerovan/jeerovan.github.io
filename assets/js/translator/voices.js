import {frontend} from './hindi-text.mjs'
import {resources} from '../shared/model-runtime.js'

function send(audio,rate) {
  if(!audio.length || !audio.every(Number.isFinite)) throw Error('Empty speech')
  postMessage({audio,rate},[audio.buffer])
}

async function mithi(assets,files,module) {
  const [ort,{MithiEngine},{EspeakG2P}]=await Promise.all([
    files.runtime(),files.module('engine.mjs'),files.module('espeak_g2p.mjs')
  ])
  const prepare=frontend(files.json('hindi-words'),new EspeakG2P(module))
  const weights={}
  for(const name of ['mithi.json','depth.json','voices.json']) weights[name]=files.json(name)
  for(const name of ['bert.onnx','reader.onnx','decoder.onnx','writer_mem.onnx','writer_kv.onnx','depth.bin'])
    weights[name]=new Uint8Array(assets[name+'.gz'])
  const engine=new MithiEngine(ort,weights)
  await engine.init()
  for(const name of Object.keys(weights)) delete weights[name]
  return async({text,voice,speed,lang})=>{
    const pieces=prepare(text,lang)
    if(!pieces.length) throw Error('No pronounceable text')
    for(const piece of pieces) {
      const {audio}=await engine.synthPiece(piece,lang,voice,{speed})
      send(audio,24000)
    }
  }
}

function basic(module) {
  const speaker=new module.eSpeakNGWorker()
  return ({code,text,speed})=>{
    speaker.set_voice(code)
    speaker.set_rate(Math.round(155*speed))
    const chunks=[]
    speaker.synthesize(text,pcm=>{if(pcm.length) chunks.push(pcm);return false})
    const audio=new Float32Array(chunks.reduce((n,c)=>n+c.length,0))
    let offset=0
    for(const chunk of chunks) for(const value of chunk) audio[offset++]=value/32768
    send(audio,speaker.get_samplerate())
  }
}

// eSpeak supplies IPA for Piper. Preserve punctuation and inter-word spaces,
// but drop phoneme boundaries and annotations about temporary language switches.
function phonemes(module,voice) {
  const speaker=new module.eSpeakNGWorker()
  speaker.set_voice(voice)
  function read(s) {
    if(typeof s==='string') return s
    const bytes=module.HEAPU8
    let end=s.ptr
    while(bytes[end]) end++
    return new TextDecoder().decode(bytes.subarray(s.ptr,end))
  }
  return text=>text.replace(/[^,.!?;:…]+/gu,part=>{
    if(!part.trim()) return ''
    return read(speaker.text_to_phonemes(part.trim(),1)).replace(/\([^)]*\)/g,'')
      .replaceAll('_','').replace(/\s*\|\s*/g,' ').replace(/\s+/g,' ').trim().normalize('NFD')
  })
}

async function piper(assets,files,module,pack) {
  const ort=await files.runtime()
  const model=await ort.InferenceSession.create(new Uint8Array(assets[pack]))
  const config=files.json(pack+'-config')
  const map=config.phoneme_id_map,settings=config.inference
  const ipa=phonemes(module,config.espeak.voice)
  const longs=(ids,...dims)=>new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),dims)
  return async({text,speed})=>{
    const scales=new ort.Tensor('float32',Float32Array.of(settings.noise_scale,settings.length_scale/speed,settings.noise_w),[3])
    for(const sentence of text.match(/.{1,140}(?:\s+|$)|.{1,140}/gu) || []) {
      const ids=[...map['^'],...map['_']]
      for(const symbol of ipa(sentence)) {
        if(map[symbol]) ids.push(...map[symbol],...map['_'])
      }
      if(ids.length<=2) throw Error('No pronounceable text')
      ids.push(...map['$'])
      const output=await model.run({input:longs(ids,1,ids.length),input_lengths:longs([ids.length],1),scales})
      const audio=output[model.outputNames[0]].data
      const peak=audio.reduce((n,x)=>Math.max(n,Math.abs(x)),.01)
      send(audio.map(x=>.95*x/peak),config.audio.sample_rate)
    }
  }
}

let synthesize
self.onmessage=async({data})=>{
  try {
    if(data.assets) {
      const {assets,pack}=data
      const files=resources(assets)
      try {
        const module=await files.phonemizer()
        synthesize=pack==='neural'?await mithi(assets,files,module):
          pack==='voice'||pack==='world'?basic(module):await piper(assets,files,module,pack)
      } finally {files.release()}
      postMessage({ready:true})
    } else {
      await synthesize(data)
      postMessage({done:true})
    }
  } catch(error) {postMessage({error:error.message || 'Speech synthesis failed'})}
}
