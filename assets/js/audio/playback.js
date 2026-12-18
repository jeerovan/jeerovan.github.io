import {rate,length,fades} from './timeline.mjs'

// The same sample boundaries and linear fades are used by preview and export.
export function schedule(ctx,buffer,parts,settings,when,level=1) {
  const sources=[]
  for(const part of parts) {
    const source=ctx.createBufferSource(),volume=ctx.createGain()
    const n=part.end-part.start
    const [up,down]=fades(n,settings)
    source.buffer=buffer
    source.connect(volume).connect(ctx.destination)
    const gain=volume.gain
    gain.value=level
    if(up) {
      gain.setValueAtTime(0,when)
      gain.linearRampToValueAtTime(level,when+up/rate)
    }
    if(down) {
      gain.setValueAtTime(level,when+(n-1-down)/rate)
      gain.linearRampToValueAtTime(0,when+(n-1)/rate)
    }
    source.start(when,part.start/rate,n/rate)
    sources.push(source)
    when+=n/rate
  }
  return sources
}
export function scheduleMix(ctx,plan,when) {
  return plan.included.flatMap(track=>schedule(ctx,track.buffer,track.state.clips,track,
    when+track.start/rate,track.volume*plan.scale))
}

export function player(update,ended) {
  let context,animation,version=0
  const playing=new Set()
  function stop() {
    version++
    for(const node of playing) {node.onended=null;node.stop();node.disconnect()}
    playing.clear()
    cancelAnimationFrame(animation)
  }
  function resume() {
    context ||= new AudioContext()
    return context.resume()
  }
  async function play(size,loop,build) {
    stop()
    const id=version
    await resume()
    if(version!==id) return
    const begin=context.currentTime+.025
    let next=begin
    function queue() {
      const sources=build(context,next)
      next+=size/rate
      for(const node of sources) {
        playing.add(node)
        node.onended=()=>{
          playing.delete(node)
          node.disconnect()
          if(!loop && !playing.size && id===version) {stop();ended()}
        }
      }
    }
    function tick() {
      if(version!==id) return
      const progress=Math.max(0,Math.floor((context.currentTime-begin)*rate))
      update(loop?progress%size:Math.min(progress,size))
      if(loop) {
        if(next<context.currentTime) next=context.currentTime
        while(next<context.currentTime+.12) queue()
      }
      animation=requestAnimationFrame(tick)
    }
    queue()
    tick()
  }
  function close() {
    stop()
    context?.close().catch(()=>{})
    context=null
  }
  return {stop,close,resume,
    start:(buffer,parts,settings,loop)=>play(length(parts),loop,(ctx,when)=>schedule(ctx,buffer,parts,settings,when)),
    mix:(plan,loop)=>play(plan.total,loop,(ctx,when)=>scheduleMix(ctx,plan,when))
  }
}
