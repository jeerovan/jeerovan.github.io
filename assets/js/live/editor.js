import {status} from '../data/view.js'
import {engines,installed} from '../translator/engines.js'
import {languageLoader} from '../translator/library.js'
import {names,micPack,modelIds,downloadable} from '../translator/languages.mjs'
import {sound,resampleSpeech,localVoice} from '../translator/sound.js'
import {microphone} from './capture.js'
import {view,choice} from './view.js'

const detectedCode=code=>code==='zh'?'zh-Hans':code==='no'?'nb':code
const languageNames=new Intl.DisplayNames('en',{type:'language'})
const errors={
  NotAllowedError:'Allow microphone access in browser settings and try again.',
  NotFoundError:'No microphone found. Connect one and try again.',
  NotReadableError:'Microphone unavailable. Close other recording apps and try again.'
}

export function liveTranslator(root){
  const ui=view(root),engine=engines(),audio=sound()
  let job,playing,last
  const ensure=languageLoader(ui.get,engine,()=>job?.mic?.pause(true))

  function render(){
    ui.update(job,playing?.button,!!last)
  }
  function info(text,kind=''){status(ui.note,text,kind)}
  function listening(){
    info(job?.active?'Listening… Pause briefly to translate each phrase.':'Ready to listen.')
  }
  function stopPlayback(){
    if(!playing) return
    playing.controller.abort()
    playing=null
    audio.close()
    job?.mic?.pause(false)
    render()
  }
  function cancel(){
    if(job){
      job.controller.abort()
      job.mic?.close()
      job=null
    }
    stopPlayback()
    engine.close()
    render()
  }
  function failure(current,error){
    if(job!==current) return
    cancel()
    if(error.name==='AbortError') info('Cancelled. No microphone is active.')
    else info(errors[error.name]||error.message||'Could not process this phrase. Please try again.','error')
  }
  async function speak(button,lang,text){
    if(playing){
      stopPlayback()
      listening()
      if(job) pump(job)
      return
    }
    if(job?.busy) return
    const task=playing={button,controller:new AbortController()}
    const {signal}=task.controller
    job?.mic?.pause(true)
    render()
    audio.unlock()
    const report=message=>{if(playing===task) info(message)}
    try{
      const id=choice(lang)
      const voice=id==='device'?{device:localVoice(lang)}:downloadable(lang,id)
      if(!voice.pack&&!voice.device) throw Error('No local voice found. Choose another playback voice.')
      if(voice.pack) await ensure([voice.pack],signal,report)
      signal.throwIfAborted()
      report('Preparing speech…')
      await audio.play(lang,text,parseFloat(ui.speed.value),signal,voice,()=>report('Playing '+names[lang]+'…'))
      if(playing===task) listening()
    }catch(error){
      if(playing===task) info(error.name==='AbortError'?'Playback cancelled.':error.message,'error')
    }finally{
      if(playing===task){
        stopPlayback()
        if(job) pump(job)
      }
    }
  }
  async function load(current,ids){
    const {signal}=current.controller
    await ensure(ids,signal,current.report)
    signal.throwIfAborted()
    current.mic?.pause(false)
  }
  async function recognize(current,phrase){
    const {samples}=phrase
    const {signal}=current.controller
    const {source,to,report}=current
    let from=source,text,uncertain=false
    if(!from){
      report('Detecting the spoken language…')
      if(!engine.ready('en')) await load(current,['en'])
      const result=await engine.detect(samples.slice(),signal)
      signal.throwIfAborted()
      from=detectedCode(result.language)
      text=result.text
      uncertain=result.confidence<.7
    }
    // Use the language-specific recognizer for Indic languages. Whisper Tiny
    // can identify the language but still produce words in the wrong script.
    const pack=micPack(from)
    if(source||pack&&pack!=='en'){
      if(!engine.ready(pack)) await load(current,[pack])
      report('Recognizing '+names[from]+'…')
      text=await engine.recognize(from,samples.slice(),signal)
      signal.throwIfAborted()
    }
    if(!text?.trim()) return report('No clear speech detected. Try a longer phrase.')
    const name=names[from]||languageNames.of(from==='jw'?'jv':from)
    const result={name,from,to,text,automatic:!source,uncertain}
    if(from===to) result.translated=text
    else{
      const native=await installed(from,'translate',to)
      signal.throwIfAborted()
      if(native||names[from]){
        report('Translating '+name+' to '+names[to]+'…')
        if(native){
          try{result.translated=await engine.translate(from,to,text,signal,true)}
          catch(error){if(signal.aborted||!names[from]) throw error}
        }
        if(!result.translated){
          const ids=modelIds(from,to)
          if(!current.loaded.has(from)){
            await load(current,ids)
            current.loaded.add(from)
          }
          report('Translating '+name+' to '+names[to]+'…')
          result.translated=await engine.translate(from,to,text,signal,false)
        }
      }
    }
    signal.throwIfAborted()
    phrase.row=ui.add(result,speak,phrase.row)
    render()
    if(!result.translated) report('No translation model for '+name+'. You can still copy the transcript.')
    else if(uncertain) report('Language uncertain. Select a spoken language after listening and retry.')
    else listening()
  }
  async function pump(current){
    if(current.busy||playing||job!==current) return
    current.busy=true
    render()
    try{
      while(current.queue.length){
        const {blocks,rate,retry}=current.queue.shift()
        const phrase=retry||{samples:await resampleSpeech(blocks,rate)}
        current.controller.signal.throwIfAborted()
        last=phrase
        await recognize(current,phrase)
      }
      current.busy=false
      if(!current.active){
        job=null
        if(current.full) info('Listening stopped to let the device catch up. Start again when ready.')
        else if(!last) info('No speech detected. Try speaking closer to the microphone.')
      }
      render()
    }catch(error){failure(current,error)}
  }
  function finish(current){
    current.active=false
    current.mic?.close(true)
    stopPlayback()
    if(job===current){
      info(current.busy?'Finishing translation…':'Listening stopped.')
      render()
      pump(current)
    }
  }
  function submit(current,blocks,rate){
    if(job!==current) return
    current.queue.push({blocks,rate})
    if(current.queue.length>=4&&current.active){
      current.full=true
      finish(current)
    }else pump(current)
  }
  async function begin(retry=false){
    if(job){
      if(job.active) finish(job)
      else{cancel();listening()}
      return
    }
    if(playing) return
    const current=job={controller:new AbortController(),source:ui.source.value,to:ui.target.value,
      active:false,busy:false,queue:[],loaded:new Set(),report:message=>{if(job===current) info(message)}}
    render()
    try{
      if(retry){
        current.queue.push({retry:last})
        return pump(current)
      }
      current.mic=microphone({
        submit:(blocks,rate)=>submit(current,blocks,rate),
        meter:ui.meter,fail:text=>failure(current,Error(text))
      })
      info('Preparing speech recognition…')
      const pack=current.source?micPack(current.source):'en'
      if(!engine.ready(pack)) await load(current,[pack])
      current.controller.signal.throwIfAborted()
      info('Waiting for microphone access…')
      await current.mic.start(current.controller.signal)
      current.controller.signal.throwIfAborted()
      current.active=true
      render()
      listening()
    }catch(error){failure(current,error)}
  }

  ui.listen.onclick=()=>begin()
  ui.retry.onclick=()=>begin(true)
  function clear(){
    last=null
    ui.history.replaceChildren()
    cancel()
    listening()
  }
  ui.clear.onclick=clear
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&(job||playing)){
      cancel()
      info('Stopped because this tab was hidden.')
    }
  })
  window.addEventListener('pagehide',clear)
  function refresh(){render();listening()}
  refresh()
  return {refresh,cancel:clear}
}
