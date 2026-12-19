import {downloadable,names} from '../translator/languages.mjs'
import {budget} from '../audio/recording.js'
import {rate,frames} from '../audio/timeline.mjs'
import {exportAudio} from '../audio/export.js'
import {phrases} from './model.mjs'

// Schedule native-rate samples on one timeline. Web Audio resamples each
// source, so changing engines between parts doesn't alter pitch or timing.
export async function render(parts,voice,signal,report) {
  const chunks=[],clips=[],captions=[]
  const limit=budget()/12
  let end=0
  for(const [index,part] of parts.entries()) {
    const choice=downloadable(part.lang,part.voice)
    if(index) end+=frames(parts[index-1].pause)
    const start=end
    let line=0
    for(const text of phrases(part)) {
      report('Speaking part '+(index+1)+' of '+parts.length+' · phrase '+(++line)+'…')
      let first
      await voice.synthesize(text,part.lang,choice,part.speed,signal,(audio,hz)=>{
        if(end>start) end+=frames(.14)
        first??=end
        chunks.push({audio,hz,at:end})
        end+=frames(audio.length/hz)
        if(end>limit) throw Error('This narration is too long for this device. Generate fewer parts at a time.')
      })
      if(first===undefined) throw Error('No audio for part '+(index+1)+'. Check its text and language.')
      captions.push({start:first/rate,end:end/rate,text})
    }
    clips.push({start,end,name:names[part.lang]+'-'+part.voice})
  }

  signal.throwIfAborted()
  report('Combining speech…')
  const context=new OfflineAudioContext(1,end,rate)
  for(const {audio,hz,at} of chunks) {
    const source=context.createBufferSource()
    source.buffer=context.createBuffer(1,audio.length,hz)
    source.buffer.copyToChannel(audio,0)
    source.connect(context.destination)
    source.start(at/rate)
  }
  chunks.length=0
  const buffer=await context.startRendering()
  signal.throwIfAborted()
  return {buffer,captions,clips}
}

export function encode({buffer,clips},format,separate,signal,report) {
  return exportAudio({
    buffer,name:'Narration',separate,
    clips:separate?clips:[{start:0,end:buffer.length}],
    settings:{format,kbps:128,fadeIn:0,fadeOut:0}
  },signal,percent=>report('Encoding '+format.toUpperCase()+' · '+percent+'%'))
}
