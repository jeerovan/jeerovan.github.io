import {windows} from '../transcription/media.js'
import {segments,clock} from '../transcription/model.mjs'
import {openRecognizer} from '../video/recognition.js'
import {languageLoader} from '../translator/library.js'
import {engines} from '../translator/engines.js'
import {speech} from '../translator/speech.js'
import {downloadable,modelIds,whisperCode,names} from '../translator/languages.mjs'
import {phrases} from '../tts/model.mjs'
import {line,canTranscribe,clipKey,ready,speechText,voiceId,checkLine} from './model.mjs'

const packsFor=(state,rows)=>[...new Set(rows.map(row=>downloadable(state.to,voiceId(row,state)).pack))]

export async function transcribe({media,state,find,signal,report,update},auto=false) {
  if(!media.rate) throw Error('No readable audio. Import subtitles or enter dialogue manually.')
  if(!canTranscribe(state.from)) throw Error('Use subtitles or type the dialogue for this source language.')
  let session
  // Use the same download consent and cache as Translator, with timed Whisper output.
  const ensure=languageLoader(find,{
    ready:()=>false,
    async prepare(id,signal,download,progress) {
      session=await openRecognizer({offline:!download,signal,info:report,progress})
    }
  })
  const resume=state.cursor??0
  if(resume>=media.duration) {state.cursor=null;return}
  // Seek before decoding when resuming a long recording. Whisper timestamps
  // are relative to the new window, while the script stays on the video clock.
  const remaining={rate:media.rate,origin:media.origin+resume,duration:media.duration-resume,
    parts:()=>media.parts(resume)}
  let started=false
  try {
    // A one-click dub should not wait for another prompt after a long transcription.
    const extra=auto?[...modelIds(state.from,state.to),...packsFor(state,[{},...state.rows])]:[]
    await ensure(['en',...extra],signal,report)
    for await(const {audio,offset:relative,duration} of windows(remaining,signal)) {
      signal.throwIfAborted()
      const offset=relative+resume
      report('Transcribing '+clock(offset)+' of '+clock(media.duration)+'…',offset/media.duration)
      const chunks=audio?await session.transcribe(audio,whisperCode(state.from)):[]
      signal.throwIfAborted()
      const next=segments(chunks,offset,Math.min(duration,media.duration-offset)).map(line)
      if(!started && !resume && next.length) state.rows=[]
      if(next.length || resume || started) {
        started=true
        state.rows.push(...next)
        state.cursor=Math.min(offset+duration,media.duration)
        update()
      }
    }
    if(!started && !resume) throw Error('No speech recognized. Check the language, import subtitles or add dialogue.')
    state.cursor=null
  } finally {session?.close()}
}

export async function translate({state,find,signal,report,update},only,auto=false) {
  if(state.from===state.to) return
  const pending=only?[only]:state.rows.filter(r=>!r.target.trim())
  if(!pending.length) return
  const engine=engines()
  const repeated=new Map()
  try {
    const models=modelIds(state.from,state.to)
    if(auto) models.push(...packsFor(state,only?[only]:state.rows))
    await languageLoader(find,engine)(models,signal,report)
    for(const [i,row] of pending.entries()) {
      const text=row.text.trim().replace(/\s+/g,' ')
      if(!text) throw Error('Enter original text for line '+(state.rows.indexOf(row)+1)+'.')
      report('Translating '+(i+1)+' of '+pending.length+' into '+names[state.to]+'…',i/pending.length)
      if(!repeated.has(text)) repeated.set(text,await engine.translate(state.from,state.to,text,signal,false))
      signal.throwIfAborted()
      const target=repeated.get(text).trim()
      if(!target) throw Error('Translation was empty. Enter this line manually.')
      row.target=target
      update()
    }
  } finally {engine.close()}
}

const sampleRate=24000
export const readSamples=async clip=>new Int16Array(await clip.data.arrayBuffer())

async function speak(engine,lang,choice,text,speed,signal) {
  const pieces=[]
  let seconds=0
  for(const part of phrases({text,lang})) {
    await engine.synthesize(part,lang,choice,speed,signal,(samples,hz)=>{
      // Trim model padding so that it does not consume the dialogue slot.
      let a=0,b=samples.length
      while(a<b && Math.abs(samples[a])<.003) a++
      while(b>a && Math.abs(samples[b-1])<.003) b--
      if(a===b) return
      const pad=Math.round(.025*hz)
      const data=samples.subarray(Math.max(0,a-pad),b+pad)
      if(pieces.length) seconds+=.08/speed
      pieces.push({data,hz,offset:seconds})
      seconds+=data.length/hz
      if(seconds>120) throw Error('Split this dialogue into shorter lines before dubbing.')
    })
  }
  if(!pieces.length) throw Error('No speech produced. Check the line and its language.')
  return {pieces,seconds}
}

async function fit(engine,row,state,signal) {
  const text=speechText(row,state),duration=row.end-row.start
  const choice=downloadable(state.to,voiceId(row,state))
  const generate=speed=>speak(engine,state.to,choice,text,speed,signal)
  let take=await generate(1)
  const ratio=take.seconds/duration
  // Prefer the model's own speed control. Only resample the remaining overrun.
  const maxSpeed=['voice','world'].includes(choice.pack)?2:1.5
  if(ratio>1.03) take=await generate(Math.min(maxSpeed,ratio*1.02))
  const scale=Math.max(1,take.seconds/duration)
  const length=Math.max(1,Math.round(Math.min(take.seconds,duration)*sampleRate))
  const ctx=new OfflineAudioContext(1,length,sampleRate)
  for(const {data,hz,offset} of take.pieces) {
    const node=ctx.createBufferSource()
    node.buffer=ctx.createBuffer(1,data.length,hz)
    node.buffer.copyToChannel(data,0)
    node.playbackRate.value=scale
    node.connect(ctx.destination)
    node.start(offset/scale)
  }
  const buffer=await ctx.startRendering()
  signal.throwIfAborted()
  const pcm=Int16Array.from(buffer.getChannelData(0),s=>Math.round(Math.max(-1,Math.min(1,s))*32767))
  return {data:new Blob([pcm]),key:clipKey(row,state),fast:ratio>1.5 || scale>1.1,rate:sampleRate}
}

export async function generate({state,media,find,signal,report,update},only,force=false) {
  const pending=only?[only]:state.rows.filter(r=>!ready(r,state))
  if(!pending.length || only && !force && ready(only,state)) return
  const engine=speech()
  try {
    await languageLoader(find,engine)(packsFor(state,pending),signal,report)
    for(const [i,row] of pending.entries()) {
      signal.throwIfAborted()
      const index=state.rows.indexOf(row)
      checkLine(row,media.duration,index)
      report('Speaking line '+(index+1)+' · '+(i+1)+' of '+pending.length+' remaining…',i/pending.length)
      try {row.clip=await fit(engine,row,state,signal)}
      catch(error) {
        signal.throwIfAborted()
        throw Error('Line '+(index+1)+' · '+error.message)
      }
      update()
    }
  } finally {engine.close()}
}
