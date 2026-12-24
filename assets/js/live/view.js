import {panel} from '../data/view.js'
import {downloadDialog} from '../translator/library.js'
import {languages,names,native,micPack,voiceOptions,mithi,international,basicPack} from '../translator/languages.mjs'
import {localVoice} from '../translator/sound.js'
import {size} from '../translator/packs.js'
import {totalBytes} from '../video/speech-files.mjs'

const svg=path=>`<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`
const start=svg('<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/>')
const stop=svg('<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>')
const play=svg('<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 5q7 7 0 14"/>')
const copy=svg('<path d="M5 16H3V3h12v2"/><rect x="8" y="8" width="13" height="13" rx="2"/>')
const options=langs=>langs.map(lang=>`<option value="${lang}">${names[lang]}${native[lang].toLowerCase()===names[lang].toLowerCase()?'':' · '+native[lang]}</option>`).join('')
function saved(key){
  try{return localStorage.getItem('jeerovan-'+key)}catch{return null}
}
function remember(key,value){
  try{localStorage.setItem('jeerovan-'+key,value)}catch{}
}
export function choice(lang){
  const id=saved('live-voice-'+lang)||saved(lang==='hi'?'hindi-voice':'voice-'+lang)
  if(voiceOptions(lang).some(([key])=>key===id)) return id
  if(mithi.includes(lang)) return 'charvi'
  return international(lang)[0]||(localVoice(lang)?'device':basicPack(lang))||'device'
}
export function view(root){
  root.classList.add('live-speech')
  const get=panel(root,'live',`
    <link rel="stylesheet" href="/assets/css/translator.css">
    <link rel="stylesheet" href="/assets/css/live.css">
    <div class="live-controls">
      <div class="live-languages">
        <label>Spoken language<select data-source><option value="">Detect automatically</option>${options(languages.filter(micPack))}</select></label>
        <label>Translate to<select data-target>${options(languages)}</select></label>
      </div>
      <div class="live-listen">
        <button class="primary" data-listen></button>
        <div class="live-level" aria-hidden="true">${'<i></i>'.repeat(18)}</div>
      </div>
      <p role="status"></p>
      <details class="live-voice"><summary>Voice and speed</summary>
        <div class="live-languages">
          <label>Playback voice<select data-voice></select></label>
          <label>Speed<select data-speed><option value=".75">0.75×</option><option selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select></label>
        </div>
      </details>
    </div>
    <div class="live-heading row">
      <h2>Translations</h2>
      <button data-retry hidden>Retry last phrase</button>
      <button data-clear hidden>Clear</button>
    </div>
    <div class="live-history" role="log" aria-label="Translations" aria-live="polite"></div>
    <p class="live-empty">Select Start listening and speak a short phrase. The original words and their translation will appear here.</p>
    <small>Audio stays on this device. Automatic detection uses Whisper Tiny (${size(totalBytes)}). You approve missing files before download.</small>
    ${downloadDialog('live-files')}`)
  const source=get('[data-source]'),target=get('[data-target]'),voice=get('[data-voice]')
  const history=get('.live-history'),listen=get('[data-listen]'),level=get('.live-level')
  const retry=get('[data-retry]'),clear=get('[data-clear]'),speed=get('[data-speed]')
  const paused=document.createElement('p')
  paused.textContent='The microphone is paused while language files download.'
  get('.tr-prompt').before(paused)
  const preferred=saved('live-target')
  target.value=languages.includes(preferred)?preferred:'en'
  function voices(){
    voice.replaceChildren(...voiceOptions(target.value).map(([id,name])=>new Option(name,id)))
    voice.value=choice(target.value)
  }
  voices()
  target.onchange=()=>{remember('live-target',target.value);voices()}
  voice.onchange=()=>remember('live-voice-'+target.value,voice.value)
  function update(job,playing,hasAudio){
    target.disabled=source.disabled=!!job||!!playing
    listen.disabled=!job&&!!playing
    listen.classList.toggle('recording',!!job?.active)
    paused.hidden=!job?.active
    listen.innerHTML=job?stop+(job.active?'Stop listening':'Cancel'):start+'Start listening'
    retry.hidden=!hasAudio||!!job
    retry.disabled=!!playing
    clear.hidden=!history.childElementCount&&!hasAudio
    for(const button of history.querySelectorAll('[data-speak]')){
      const current=playing===button
      button.disabled=!current&&(!!playing||!!job&&(!job.active||job.busy))
      if(button.dataset.active===String(current)) continue
      button.dataset.active=String(current)
      button.innerHTML=current?stop+'Stop playback':play+'Speak'
    }
  }
  function meter(value){
    const n=Math.min(18,Math.round(Math.sqrt(value)*44))
    if(Number(level.dataset.value)===n) return
    level.dataset.value=n
    Array.from(level.children).forEach((bar,i)=>bar.classList.toggle('on',i<n))
  }
  function add({name,from,to,text,translated,uncertain,automatic},speak,previous){
    const row=document.createElement('article')
    row.className='live-result'
    row.innerHTML=`<div class="live-caption"></div><p class="live-output" dir="auto"></p>
      <p class="live-original" dir="auto"></p>
      <div class="row"><button data-speak></button><button data-copy>${copy}Copy</button></div>`
    const line=row.querySelector('.live-caption'),result=row.querySelector('.live-output')
    const original=row.querySelector('.live-original'),say=row.querySelector('[data-speak]'),save=row.querySelector('[data-copy]')
    line.textContent=(automatic?'Detected ':'')+name+(from===to?' · Same language':' → '+names[to])
    if(uncertain) line.textContent+=' · Check language'
    result.textContent=translated||'Translation unavailable for this language.'
    result.lang=to
    original.textContent=text
    original.lang=from
    original.hidden=translated===text
    say.hidden=!translated
    say.onclick=()=>speak(say,to,translated)
    save.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(translated||text)
        save.textContent='Copied'
        setTimeout(()=>{save.innerHTML=copy+'Copy'},1800)
      }catch{save.textContent='Select text to copy'}
    }
    if(previous) previous.replaceWith(row)
    else history.prepend(row)
    if(history.childElementCount>30) history.lastElementChild.remove()
    return row
  }
  return {get,source,target,speed,voice,listen,retry,clear,history,meter,update,add,note:get('[role=status]')}
}
