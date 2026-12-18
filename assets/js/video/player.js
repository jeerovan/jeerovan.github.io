import {length,dimensions} from './model.mjs'
import {renderer} from './render.js'
import {mix} from './sound.mjs'
import {canvas} from './media.js'

// Work on a private surface so a slow seek or canceled preview cannot replace
// the current preview. Coalesce rapid scrubs into the latest requested time.
export function player(get,assets,update,report) {
  const screen=get('canvas')
  let audio,source,run,pending,drawing=false,generation=0
  function stop() {
    generation++
    pending=null
    run?.abort()
    run=null
    source?.stop()
    source=null
    get('play').textContent='Play'
  }
  function show(surface) {
    if(screen.width!==surface.width || screen.height!==surface.height) {
      screen.width=surface.width
      screen.height=surface.height
    }
    screen.getContext('2d').drawImage(surface,0,0)
  }
  function surfaceFor(state) {
    const {width,height}=dimensions(state.style,assets.get(state.clips[0].id))
    const k=Math.min(1,640/Math.max(width,height))
    return canvas(Math.max(1,Math.round(width*k)),Math.max(1,Math.round(height*k)))
  }
  async function seek(state,time) {
    stop()
    pending={state,time,token:generation}
    if(drawing) return
    drawing=true
    try {
      while(pending) {
        const job=pending
        pending=null
        const surface=surfaceFor(job.state)
        const reader=renderer(job.state,assets,640)
        try {
          await reader.draw(surface.getContext('2d'),job.time)
          if(generation===job.token) show(surface)
        } catch(e) {if(generation===job.token) report(e.message)}
        finally {await reader.finish()}
      }
    } finally {drawing=false}
  }

  async function play(state,time) {
    if(run) {stop();return}
    stop()
    const controller=run=new AbortController()
    const {signal}=controller
    const total=length(state.clips)
    const start=time>=total-.025?0:Math.floor(time*30)
    const surface=surfaceFor(state),ctx=surface.getContext('2d')
    const reader=renderer(state,assets,640)
    get('play').textContent='Pause'
    try {
      audio??=new AudioContext()
      await audio.resume()
      const buffer=await mix(state,assets,signal)
      signal.throwIfAborted()
      let begun
      for(let frame=start;frame<Math.round(total*30);frame++) {
        signal.throwIfAborted()
        // A slow decoder or background tab should not leave playback behind the audio.
        if(begun!==undefined) {
          const due=start+Math.floor((audio.currentTime-begun)*30)
          if(due-frame>10) {
            await reader.finish()
            signal.throwIfAborted()
            frame=Math.min(due,Math.round(total*30)-1)
          }
        }
        const t=frame/30
        const index=await reader.draw(ctx,t,frame)
        signal.throwIfAborted()
        if(begun===undefined) {
          begun=audio.currentTime
          if(buffer) {
            source=audio.createBufferSource()
            source.buffer=buffer
            source.connect(audio.destination)
            source.start(0,start/30)
          }
        }
        const wait=1000*(begun+(frame-start)/30-audio.currentTime)
        if(wait>0) await new Promise(resolve=>setTimeout(resolve,Math.min(wait,100)))
        signal.throwIfAborted()
        show(surface)
        update(t,index)
      }
      if(!signal.aborted) {
        await new Promise(resolve=>setTimeout(resolve,33))
        if(!signal.aborted) update(total,state.clips.length-1)
      }
    } catch(e) {if(!signal.aborted) report(e.message)}
    finally {
      if(controller===run) stop()
      await reader.finish()
    }
  }
  return {play,stop,seek,close(){stop();audio?.close();audio=null}}
}
