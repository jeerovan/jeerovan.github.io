import {pages} from '../shared/pages.mjs'
import {names,native} from '../translator/languages.mjs'
import {downloadDialog} from '../translator/library.js'
import {icon} from '../translator/view.js'
import {supported,pauses,speeds} from './model.mjs'

const tool=(id,title,glyph)=>`<button data-tts="${id}" title="${title}" aria-label="${title}">${icon(glyph)}</button>`

export function view(root) {
  root.className='tts-studio'
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/tts.css">
    <p>${pages.tts.description}</p>
    <div data-tts="controls">
      <div class="row spread tts-files">
        <h2>Script</h2>
        <div class="row">
          <input data-tts="file" type="file" accept=".txt,.srt,.vtt,.json" hidden>
          <button data-tts="open">Open script</button>
          <button data-tts="save">Save script</button>
        </div>
      </div>
      <div class="tts-sheet">
        <div class="row spread">
          <div class="tts-tabs" data-tts="tabs" role="group" aria-label="Script parts"></div>
          <button data-tts="add">+ Add part</button>
        </div>
        <div class="row spread tts-tools">
          <label for="tts-text" data-tts="label"></label>
          <div class="row">
            ${tool('earlier','Move part earlier','go')}
            ${tool('later','Move part later','go')}
            ${tool('remove','Delete part','clear')}
          </div>
        </div>
        <textarea id="tts-text" data-tts="text" rows="6" dir="auto" placeholder="Type or paste your script here…"></textarea>
        <div class="row spread tts-meta">
          <span data-tts="count"></span>
          <span data-tts="total"></span>
        </div>
        <div class="tts-options">
          <label>Language<select data-tts="lang"></select></label>
          <label>Voice<select data-tts="voice"></select></label>
          <label>Speed<select data-tts="speed"></select></label>
          <label>Pause after<select data-tts="pause"></select></label>
        </div>
        <p data-tts="size"></p>
        <div class="row spread tts-actions">
          <button data-tts="preview" title="Hear the first phrase or a sample greeting">${icon('play')} Preview voice</button>
          <button data-tts="generate" class="primary">Generate speech</button>
        </div>
      </div>
    </div>
    <div class="row spread tts-progress">
      <p role="status"></p><button data-tts="stop" hidden>Stop</button>
    </div>
    <div class="tts-sheet" data-tts="output" hidden>
      <div class="row spread"><h2>Narration</h2><span data-tts="duration"></span></div>
      <audio controls aria-label="Generated narration" preload="metadata"></audio>
      <div class="row">
        <button data-tts="mp3" class="primary">Download MP3</button>
        <button data-tts="wav">Download WAV</button>
        <button data-tts="zip">MP3 parts (ZIP)</button>
        <button data-tts="srt">Save SRT</button>
        <button data-tts="edit">Edit in Audio Cutter</button>
      </div>
    </div>
    <p class="tts-note">Open TXT, SRT, VTT or a saved script (JSON). For images and PDFs, use <a href="${pages.words.path}">Word Counter</a>.
      Manage voice downloads in <a href="${pages.translator.path}">Translator</a> settings.</p>
    ${downloadDialog('tts-question')}`
  const get=id=>root.querySelector('[data-tts="'+id+'"]')
  for(const lang of supported) get('lang').add(new Option(names[lang]+(names[lang]===native[lang]?'':' · '+native[lang]),lang))
  for(const speed of speeds) get('speed').add(new Option(speed+'×',speed))
  for(const pause of pauses) get('pause').add(new Option(pause+' s',pause))
  return get
}
