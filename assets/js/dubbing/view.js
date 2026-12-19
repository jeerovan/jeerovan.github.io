import {icons,pages} from '../shared/pages.mjs'
import {languages,names} from '../translator/languages.mjs'
import {supported} from '../tts/model.mjs'
import {downloadDialog} from '../translator/library.js'
import {consentDialog} from '../separation/engine.js'
import {icon} from '../translator/view.js'

const button=(key,title,primary=false)=>`<button data-d="${key}" ${primary?'class="primary"':''}>${title}</button>`
const select=(key,title)=>`<label>${title}<select data-d="${key}"></select></label>`

export function view(root) {
  root.className='dubbing'
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/dubbing.css">
    <p>${pages.dubbing.description}</p>
    <input type="file" hidden data-d="file" accept="video/*,.m4v,.mov,.mkv,.webm">
    <input type="file" hidden data-d="script" accept=".srt,.vtt,.json">
    <div data-d="empty" class="empty">
      ${icons.dubbing}
      <h2>Start with a video</h2>
      <p>Drop a video here or choose a file. H.264 MP4 works best.</p>
      <button data-pick class="primary">Choose video</button>
      <p>Already have subtitles? Open your video first, then import SRT or WebVTT.</p>
    </div>
    <div class="db-notice" data-d="notice">
      <div class="row spread"><p role="status"></p>${button('pause','Pause')}</div>
      <progress max="1" hidden aria-label="Processing progress"></progress>
    </div>
    <div data-d="session" hidden>
      <div class="row spread db-file">
        <div><strong data-d="name"></strong><small data-d="meta"></small></div>
        <div class="row">${button('replace','Change video')}${button('clear','Clear')}</div>
      </div>
      <div class="db-grid">
        <div>
          <div class="db-screen">
            <video controls playsinline preload="metadata" aria-label="Video preview"></video>
            <div data-d="caption" dir="auto" hidden></div>
          </div>
          <div class="row db-switch" data-d="switch" hidden>
            ${button('original','Original')}${button('dubbed','Dubbed')}
          </div>
          <p data-d="warning"></p>
          <div data-d="downloads" hidden>
            <h2>Downloads</h2>
            <div class="row">${button('video','Save video',true)}${button('audio','Save audio')}</div>
            <p data-d="sizes"></p>
            <audio controls hidden aria-label="Dubbed audio"></audio>
          </div>
        </div>
        <div class="db-box db-settings">
          <div class="db-fields">
            ${select('from','Spoken language')}
            ${select('to','Dub into')}
          </div>
          ${select('voice','Default voice')}
          <label class="check"><input type="checkbox" data-d="reduce"> Reduce original speech (experimental)</label>
          <label class="db-slider"><span data-d="level-label">Original volume</span> <output data-d="level-value">0%</output>
            <input type="range" min="0" max="100" step="5" value="0" data-d="level">
          </label>
          <p data-d="mix-note"></p>
          ${button('create','Create dub',true)}
          <p data-d="route"></p>
        </div>
      </div>
      <div class="row spread db-head">
        <h2>Dialogue</h2>
        <div class="row">${button('import','Open subtitles or script')}${button('save','Save script')}</div>
      </div>
      <div class="db-box">
        <div class="row spread">
          <div class="row">${button('transcribe','Transcribe')}${button('translate','Translate missing')}</div>
          ${button('add','+ Add line')}
        </div>
        <p data-d="stats"></p>
        <div data-d="editor" hidden>
          <div class="db-nav">
            <button data-d="prev" aria-label="Previous line">←</button>
            <select data-d="lines" aria-label="Dialogue line"></select>
            <button data-d="next" aria-label="Next line">→</button>
            <button data-d="remove" aria-label="Delete line" title="Delete line">${icon('clear')}</button>
          </div>
          <div class="db-fields db-times">
            <label>Start<input data-d="start" type="text" spellcheck="false"></label>
            <label>End<input data-d="end" type="text" spellcheck="false"></label>
            <label>Speaker<input data-d="speaker" type="text" placeholder="Optional" maxlength="80"></label>
            ${select('override','Speaker voice')}
          </div>
          <p>Lines with the same speaker name share a voice. Leave the name blank to set a voice just for this line.</p>
          <div class="db-fields db-copy">
            <label>Original<textarea data-d="text" dir="auto" rows="3"></textarea></label>
            <label>Translation<textarea data-d="target" dir="auto" rows="3"></textarea></label>
          </div>
          <div class="row">
            ${button('jump','Play original')}${button('one','Translate line')}${button('preview','Preview voice')}${button('again','Regenerate line')}
          </div>
          <p data-d="fit"></p>
        </div>
      </div>
      <div class="row db-captions" data-d="captions" hidden>
        <label>Subtitles<select data-d="mode">
          <option value="source">Original</option><option value="target">Translation</option><option value="both">Bilingual</option>
        </select></label>
        <label class="check"><input type="checkbox" data-d="show" checked> Preview</label>
        ${button('srt','Save SRT')}${button('vtt','Save VTT')}
      </div>
      <p>Save the script before leaving. It contains dialogue, timing and voice settings. Reopen it with the same video to continue. Generated audio is kept only in this tab.</p>
    </div>
    ${downloadDialog('db-question')}
    ${consentDialog()}`
  const get=key=>root.querySelector('[data-d="'+key+'"]')
  for(const lang of languages) get('from').add(new Option(names[lang],lang))
  for(const lang of supported) get('to').add(new Option(names[lang],lang))
  return get
}
