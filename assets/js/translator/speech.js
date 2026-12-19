import {exchange} from './engines.js'
import {loadAssets,required} from './packs.js'
import {basicCode} from './languages.mjs'

// One active voice pack at a time. Read cached bytes on the page so
// this also works when storage is unavailable and the pack is in memory.
export function speech() {
  let worker,loaded
  async function initialize(pack,signal) {
    close()
    const assets=await loadAssets(required(pack),signal)
    signal.throwIfAborted()
    worker=new Worker(new URL('./voices.js',import.meta.url),{type:'module'})
    await exchange(worker,signal,()=>worker.postMessage({assets,pack},Object.values(assets)),msg=>msg.ready,120000)
    loaded=pack
  }

  // Translator streams each piece to the speakers. The studio collects the
  // same samples for editing and encoding without capturing system audio.
  async function synthesize(text,lang,choice,speed,signal,receive) {
    if(loaded!==choice.pack) await initialize(choice.pack,signal)
    const voice=choice.id,code=basicCode(lang)
    await exchange(worker,signal,()=>worker.postMessage({text,voice,lang,code,speed}),msg=>{
      if(msg.done) return true
      receive(msg.audio,msg.rate)
    },180000)
  }

  async function play(ctx,text,lang,choice,speed,signal,playing) {
    // Play each sentence as soon as it is ready, in order, with a brief pause.
    let next=0
    const playback=[]
    await synthesize(text,lang,choice,speed,signal,(audio,rate)=>{
      const buffer=ctx.createBuffer(1,audio.length,rate)
      buffer.copyToChannel(audio,0)
      const source=ctx.createBufferSource()
      source.buffer=buffer
      source.connect(ctx.destination)
      playback.push(new Promise(resolve=>{
        source.onended=()=>{source.disconnect();resolve()}
      }))
      const start=Math.max(next,ctx.currentTime)
      source.start(start)
      next=start+buffer.duration+.14
      playing()
    })
    signal.throwIfAborted()
    let timer
    const stopped=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Playback timed out')),Math.max(0,next-ctx.currentTime)*1000+5000)
    })
    try {
      await Promise.race([Promise.all(playback),stopped,new Promise((_,reject)=>{
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
      })])
    } finally {clearTimeout(timer)}
  }

  function close() {
    worker?.terminate()
    worker=loaded=null
  }
  return {play,synthesize,close}
}
