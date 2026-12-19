import {pages,icons} from '../shared/pages.mjs'
import {consentDialog} from './engine.js'

const button=(id,label,primary=false)=>`<button data-sp="${id}" ${primary?'class="primary"':''}>${label}</button>`
function bound(key,label) {
  return `<label>${label}<span class="sp-bound"><input data-sp="${key}" spellcheck="false">
    <button data-sp="mark-${key}" aria-label="Set ${key} from player" title="Use current playback time">Set</button></span></label>`
}

export function view(root) {
  root.className='separator'
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/separation.css">
    <p>${pages.separator.description}</p>
    <input type="file" hidden>
    <div data-sp="empty" class="empty">
      ${icons.separator}
      <h2>Start with a recording</h2>
      <p>Drop a song, voice recording or video here.</p>
      <button class="primary" data-pick>Choose audio or video</button>
      <p>MP3, WAV, M4A, FLAC, MP4 and WebM</p>
    </div>
    <div data-sp="body" hidden>
      <div class="row spread sp-head">
        <div><strong data-sp="name"></strong><small data-sp="meta"></small></div>
        <div class="row">${button('change','Change file')}${button('clear','Clear')}</div>
      </div>
      <div class="sp-card">
        <audio controls aria-label="Original recording" preload="metadata"></audio>
        <div class="sp-pair">
          ${bound('start','Start')}${bound('end','End')}
        </div>
        <div class="row spread"><span data-sp="range"></span>${button('reset','Full recording')}</div>
        <div role="group" aria-label="Track layout" class="sp-pair sp-modes">
          <button data-sp="two" aria-pressed="true">2 tracks<small>Vocals and instrumental</small></button>
          <button data-sp="four" aria-pressed="false">4 tracks<small>Vocals, drums, bass and other</small></button>
        </div>
        <p>Preview starts at the playhead if it’s inside the selection. Both modes use the same models.</p>
        <div class="row spread sp-go">${button('preview','Preview 10 seconds')}
          ${button('split','Separate tracks',true)}</div>
      </div>
    </div>
    <div class="sp-job">
      <div class="row spread"><p role="status"></p><button data-sp="cancel" hidden>Cancel</button></div>
      <progress max="1" aria-label="Separation progress" hidden></progress>
    </div>
    <div data-sp="results" hidden class="sp-card">
      <div class="row spread"><h2 data-sp="title"></h2><span data-sp="interval"></span></div>
      <div class="row sp-play">
        ${button('play','Play',true)}
        <input type="range" min="0" value="0" step="1" data-sp="seek" aria-label="Mix playhead">
        <output data-sp="clock"></output>
      </div>
      <div class="row sp-monitor" role="group" aria-label="Listen to">
        ${button('original','Original')}${button('mix','Mix')}${button('karaoke','Karaoke')}${button('reset-mix','Reset levels')}
      </div>
      <div data-sp="tracks"></div>
      <p data-sp="note"></p>
      <details data-sp="cleanup" class="sp-clean">
        <summary>Clean up vocals <span data-sp="found"></span></summary>
        <p data-sp="advice"></p>
        <div data-sp="passages"></div>
        <div class="row">
          ${button('move-all','Move all suggestions')}${button('restore','Undo all')}
        </div>
        <p>For any instrument-only part, set the start and end using the mix playhead or enter times from the start of this clip.</p>
        <div class="sp-pair">${bound('from','From')}${bound('to','To')}</div>
        <div class="row">${button('listen','Listen')}${button('move','Move to backing')}</div>
        <p data-sp="edit-note" aria-live="polite"></p>
      </details>
      <div class="row sp-exports">
        <label>Format<select data-sp="format"><option value="wav">WAV</option><option value="mp3">MP3</option></select></label>
        ${button('download','Save mix',true)}${button('zip','All tracks (ZIP)')}
        ${button('edit','Edit in Audio Cutter')}
      </div>
      <p>Vocal cleanup applies to all exports and Audio Cutter. Save mix also uses the track levels and mutes.</p>
    </div>
    <div class="row spread sp-files">
      <span data-sp="models"></span><button data-sp="remove" hidden>Remove models</button>
    </div>
    <p class="sp-credit">Separation runs locally with <a href="https://github.com/deezer/spleeter" target="_blank" rel="noopener noreferrer">Deezer Spleeter</a>.
    <a href="/assets/vendor/spleeter/NOTICE.txt" target="_blank" rel="noopener">Model credits</a>. Some vocals and reverb may remain.</p>
    ${consentDialog()}`
  return id=>root.querySelector('[data-sp="'+id+'"]')
}

export function trackView(track) {
  const row=document.createElement('div')
  row.className='sp-track'
  row.innerHTML=`<div class="row spread"><strong>${track.name}</strong>
    <div class="row">
      <button data-solo aria-label="Solo ${track.name}">Solo</button>
      <button data-mute aria-label="Mute ${track.name}">Mute</button>
      <button data-save aria-label="Save ${track.name}">Save</button>
    </div></div>
    <div class="sp-level">
      <canvas aria-hidden="true" width="540" height="60"></canvas>
      <input type="range" min="0" max="150" value="100" aria-label="${track.name} volume">
      <output>100%</output>
    </div>`
  return row
}

export function drawWave(row,track,length) {
  const canvas=row.querySelector('canvas'),ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--action')
  for(const [i,value] of track.wave.entries()) {
    const at=(i+.5)*length/track.wave.length
    const moved=track.moves?.some(range=>range.start<=at && at<range.end)
    const level=moved?(track.combined?.[i]??0):value
    const h=Math.max(1,Math.min(30,Math.sqrt(level)*30))
    ctx.fillRect(i*3,30-h,2,h*2)
  }
}
