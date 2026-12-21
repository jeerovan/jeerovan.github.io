import {button} from '../shared/local.js'
import {trash} from '../shared/document-tool.js'
import {bytes} from '../shared/controls.js'
import {clock} from '../transcription/model.mjs'
import {rate} from '../noise/model.mjs'

const flag='<svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true"><path d="M3 18V2h12v16l-6-4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'
export const workspace=`<link rel="stylesheet" href="/assets/css/recorder.css">
  <div class="local-panel voice-console">
    <div class="row voice-device" data-local="device">
      <label>Microphone<select data-local="mic"><option value="">System default</option></select></label>
      ${button('devices','Find microphones')}
    </div>
    <div class="row voice-title" data-local="title" hidden>
      <label>Recording name<input data-local="name" maxlength="72" autocomplete="off"></label>
      ${button('new','New recording')}
    </div>
    <div class="voice-display">
      <div data-local="state" aria-live="polite">Ready to record</div>
      <div data-local="time" role="timer">00:00:00<span>.0</span></div>
      <canvas data-local="wave" width="1280" height="160" aria-hidden="true"></canvas>
      <div class="row spread"><small data-local="detail">48 kHz · Mono</small><small data-local="level">Up to 90 min</small></div>
    </div>
    <div class="row voice-controls">
      <button data-pick data-local="start" class="primary">Record</button>
      <button data-local="pause" hidden>Pause</button>
      <button data-local="stop" hidden>Stop</button>
      <button data-local="mark" hidden>${flag} Bookmark</button>
    </div>
    <small data-local="liveHint" hidden>Keep this tab open and the screen awake. Leaving the recorder stops capture.</small>
    <div data-local="play" hidden>
      <audio controls preload="metadata" aria-label="Play recording"></audio>
      <div class="row">
        <label><input type="checkbox" data-local="denoise"> Reduce background noise</label>
        <label><input type="checkbox" data-local="shorten"> Shorten long pauses</label>
      </div>
      <small data-local="effects"></small>
      <div class="row voice-save">${button('mp3','Save MP3',true)}${button('wav','Save WAV')}</div>
      <div class="row voice-save">${button('audio','Edit in Audio Cutter')}${button('transcription','Transcribe')}</div>
    </div>
    <div data-local="bookmarks" hidden><h2>Bookmarks</h2><div data-local="marks"></div></div>
  </div>
  <div class="local-panel voice-library">
    <div class="row spread"><h2>On this device</h2><small data-local="usage"></small></div>
    <small data-local="storage">Checking browser storage…</small>
    <div data-local="list"></div>
  </div>`

function removeButton(label,action) {
  const b=document.createElement('button')
  b.innerHTML=trash
  b.setAttribute('aria-label',label)
  b.onclick=action
  return b
}

export function library(list,records,current,open,remove) {
  list.replaceChildren(...records.sort((a,b)=>b.created-a.created).map(item=>{
    const row=document.createElement('div'),b=document.createElement('button'),small=document.createElement('small')
    row.className='voice-entry'
    b.textContent=item.name
    if(item.id===current) b.setAttribute('aria-current','true')
    small.textContent=[item.complete?'':'Interrupted',clock(item.samples/rate),bytes(item.samples*2+44),
      new Date(item.created).toLocaleString()].filter(Boolean).join(' · ')
    b.append(small)
    b.onclick=()=>open(item)
    row.append(b,removeButton('Delete '+item.name,()=>remove(item)))
    return row
  }))
}

export function bookmarks(get,marks,project,jump,save) {
  get('bookmarks').hidden=!marks.length
  get('marks').replaceChildren(...marks.map((mark,i)=>{
    const row=document.createElement('div'),b=document.createElement('button'),input=document.createElement('input')
    row.className='voice-entry'
    const seconds=project(mark.sample)/rate
    b.textContent=clock(seconds)
    b.disabled=!jump
    b.onclick=()=>jump(seconds)
    input.setAttribute('aria-label','Bookmark '+(i+1))
    input.value=mark.name
    input.maxLength=80
    input.onchange=()=>{mark.name=input.value;save(false)}
    row.append(b,input,removeButton('Delete bookmark '+(i+1),()=>{marks.splice(i,1);save(true)}))
    return row
  }))
}
