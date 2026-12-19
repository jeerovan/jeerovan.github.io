import {icons,pages} from '../shared/pages.mjs'
import {languages,names} from '../translator/languages.mjs'

const button=(id,label,primary=false)=>`<button data-s="${id}" ${primary?'class="primary"':''}>${label}</button>`
const languagesFor=(key,label)=>`<label>${label}<select data-s="${key}"></select></label>`
function time(key,label) {
  return `<label>${label}<span class="se-time"><input data-s="${key}" type="text" inputmode="text" spellcheck="false">
    <button type="button" data-s="set-${key}" title="Use playback time" aria-label="Set ${key} to playback time">Set</button></span></label>`
}

export function view(root) {
  root.className='subtitles'
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/subtitles.css">
    <p>${pages.subtitles.description}</p>
    <input type="file" data-s="file" accept=".srt,.vtt,text/vtt,application/x-subrip" hidden>
    <input type="file" data-s="media" accept="video/*,audio/*,.mp4,.webm,.mov,.m4a,.wav,.mp3" hidden>
    <div class="empty" data-s="empty">
      ${icons.subtitles}
      <h2>Start with subtitles</h2>
      <p>Drop an SRT or WebVTT file here. You can also start from scratch.</p>
      <div class="row">${button('open','Choose subtitles',true)}${button('new','Start blank')}</div>
      <a href="${pages.transcription.path}">Generate from audio or video →</a>
    </div>
    <div class="se-session" data-s="session" hidden>
      <div class="row spread">
        <strong data-s="filename"></strong>
        <div class="row">${button('replace','Open file') }${button('clear','Clear')}</div>
      </div>
      <div class="se-work">
        <div class="se-preview">
          <div class="se-screen" data-s="screen">
            <div data-s="player"></div>
            <div class="se-caption" data-s="caption" dir="auto"></div>
          </div>
          <div class="row spread se-media">
            ${button('attach','Add audio or video')}
            <label class="row" data-s="rate" hidden>Speed
              <select data-s="speed"><option value=".5">0.5×</option><option value=".75">0.75×</option>
              <option selected value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select>
            </label>
            ${button('detach','Detach')}
          </div>
          <div class="row spread se-nav">
            <div class="row">${button('prev','←') }<strong data-s="number"></strong>${button('next','→')}</div>
            <div class="row">${button('undo','Undo') }${button('redo','Redo')}</div>
          </div>
          <div class="se-pair">${time('start','Start')}${time('end','End')}</div>
          <p class="se-small" data-s="measure"></p>
          <label>Original<textarea rows="2" dir="auto" data-s="text" placeholder="Enter subtitle text"></textarea></label>
          <label>Translation<textarea rows="2" dir="auto" data-s="target" placeholder="Translate below or type your own"></textarea></label>
          <div class="row se-actions">
            ${button('play','Play line') }${button('add','Add') }${button('split','Split') }${button('merge','Merge next')}
            <button data-s="delete" title="Delete subtitle" aria-label="Delete subtitle"><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button>
          </div>
        </div>
        <div class="se-tools">
          <div class="se-card">
            <h2>Translate</h2>
            <div class="se-pair">${languagesFor('from','From')}${languagesFor('to','To')}</div>
            <div class="row">
              <select aria-label="Subtitles to translate" data-s="scope">
                <option value="missing">Missing only</option>
                <option value="one">Current line</option>
                <option value="all">All subtitles</option>
              </select>
              ${button('translate','Translate',true)}
            </div>
            <p class="se-small" data-s="route"></p>
          </div>
          <div class="se-card">
            <h2>Preview &amp; download</h2>
            <label>Show and export<select data-s="mode">
              <option value="source">Original</option><option value="target">Translation</option>
              <option value="both">Both languages</option>
            </select></label>
            <div class="row se-files">
              ${button('srt','SRT',true)}${button('vtt','WebVTT')}${button('txt','TXT')}
            </div>
          </div>
          <details class="se-card"><summary>Adjust all timings</summary>
            <label>Shift in seconds<input data-s="offset" type="number" step="0.1" value="0"></label>
            <p class="se-small">Use a negative value for earlier subtitles.</p>
            ${button('shift','Apply shift')}
          </details>
          <p class="se-small" data-s="check" data-kind="warning"></p>
        </div>
      </div>
    </div>
    <div data-s="feedback">
      <div data-s="busy" class="row se-busy" hidden>
        <progress max="1" aria-label="Translation progress"></progress>${button('cancel','Cancel')}
      </div>
      <p role="status" data-s="status"></p>
    </div>
    <div data-s="browse" hidden>
      <div class="row spread"><h2>Subtitles</h2><span data-s="count"></span></div>
      <div class="row se-find">
        <input data-s="search" type="search" aria-label="Search subtitles" placeholder="Search either language">
        <input data-s="replacement" type="text" aria-label="Replacement text" placeholder="Replace with">
        ${button('replace-all','Replace all')}
      </div>
      <div class="se-list" data-s="list"></div>
      <div class="row spread se-pages">${button('earlier','Previous page') }<span data-s="page"></span>${button('later','Next page')}</div>
    </div>
    <dialog class="tr-download" aria-labelledby="se-prompt">
      <form method="dialog">
        <h2 id="se-prompt">Download language files?</h2>
        <p class="tr-prompt"></p><ul></ul><p class="tr-source"></p>
        <div class="row spread"><button value="cancel">Cancel</button><button value="ok" class="primary">Download</button></div>
      </form>
    </dialog>`
  const get=key=>root.querySelector('[data-s="'+key+'"]')
  get('prev').setAttribute('aria-label','Previous subtitle')
  get('next').setAttribute('aria-label','Next subtitle')
  for(const key of ['from','to']) {
    for(const lang of languages) get(key).add(new Option(names[lang],lang))
  }
  return get
}
