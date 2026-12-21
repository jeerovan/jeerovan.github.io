import {bytes,downloadFile} from '../shared/controls.js'
import {safeName} from '../audio/export.js'
import {enhance,audioFile,mp3} from '../noise/media.js'
import {rate,pauseCuts} from '../noise/model.mjs'
import {clock} from '../transcription/model.mjs'
import {analyze,originalPosition,project,waveform} from './wave.mjs'

export function player(tool,audio,send,redraw) {
  const {get,run,report,status}=tool
  let original,clean,output,url,meta
  const position=sample=>project(sample,output?.cuts||[])
  const sample=()=>originalPosition(Math.round(audio.currentTime*rate),output.cuts)
  const label=()=>safeName(meta.name)+(output.cleaned?'-clean':'')+(output.cuts.length?'-short':'')
  function draw() {
    if(!output) return
    waveform(get('wave'),output.peaks,audio.currentTime/output.duration,
      meta.marks.map(m=>position(m.sample)/rate/output.duration))
  }
  function clear() {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    if(url) URL.revokeObjectURL(url)
    url=output=original=clean=meta=null
    get('wave').classList.remove('can-seek')
  }
  function jump(time) {
    if(output) audio.currentTime=Math.min(output.duration,time)
  }
  audio.ontimeupdate=draw
  audio.onerror=()=>{if(audio.hasAttribute('src')) report('Preview unavailable. Save a WAV to listen instead.','error')}
  get('wave').onclick=event=>{
    if(output) jump(output.duration*event.offsetX/get('wave').getBoundingClientRect().width)
  }
  async function render(source,cleaned,shorten,signal) {
    const cuts=shorten?pauseCuts(source.gaps):[]
    const next=await audioFile({label:meta.name},source,shorten)
    const peaks=cuts.length?(await analyze(next.pcm,signal)).peaks:source.peaks
    signal?.throwIfAborted()
    const where=output?sample():0
    if(url) URL.revokeObjectURL(url)
    output={...next,peaks,cuts,cleaned}
    url=URL.createObjectURL(next.file)
    audio.src=url
    jump(position(where)/rate)
    get('wave').classList.add('can-seek')
    const {duration,file}=output
    get('detail').textContent=clock(duration)+' · '+bytes(file.size)+' WAV'
    get('level').textContent='48 kHz · Mono'
    get('state').textContent=cleaned?'Noise reduced':cuts.length?'Pauses shortened':'Original recording'
    get('effects').textContent=(cuts.length?(meta.samples/rate-duration).toFixed(1)+' s removed. ':shorten?'No pauses over 1 second. ':'')+
      'Changes apply to playback and export. The original stays unchanged.'
    redraw(duration)
  }
  function sync() {
    get('denoise').checked=!!output?.cleaned
    get('shorten').checked=!!output?.cuts.length
  }
  for(const id of ['denoise','shorten']) get(id).onchange=()=>run(async signal=>{
    audio.pause()
    const reduce=get('denoise').checked,shorten=get('shorten').checked
    try {
      if(reduce&&!clean) {
        const model=await tool.load(signal)
        const result=await enhance({pcm:original.pcm,duration:meta.samples/rate},
          {strength:.85,balance:true,room:false},model,signal,report)
        const info=await analyze(result.pcm,signal)
        signal.throwIfAborted()
        clean={...info,...result}
      }
      if(!reduce&&!original.peaks.length) Object.assign(original,await analyze(original.pcm,signal))
      await render(reduce?clean:original,reduce,shorten,signal)
      return ''
    } finally {sync()}
  })
  get('wav').onclick=()=>downloadFile({name:label()+'.wav',blob:output.file},status)
  get('mp3').onclick=()=>run(async signal=>{
    // 90 minutes of mono speech at 96 kbps fits the mobile encoder budget.
    const file=await mp3({label:label()},output.pcm,signal,report,96)
    signal.throwIfAborted()
    downloadFile(file,status)
  })
  for(const key of ['audio','transcription']) get(key).onclick=()=>run(async()=>{
    audio.pause()
    await send(key,new File([output.file],label()+'.wav',{type:'audio/wav'}))
    return ''
  })
  async function load(item,pcm,signal) {
    // Always publish the playable WAV before the cancellable waveform pass.
    // This can be the only copy if browser storage was unavailable.
    clear()
    meta=item
    original={pcm,peaks:[],gaps:[]}
    await render(original,false,false)
    sync()
    Object.assign(original,await analyze(pcm,signal))
    output.peaks=original.peaks
    draw()
  }
  return {load,clear,draw,position,sample,jump,ready:()=>!!output}
}
