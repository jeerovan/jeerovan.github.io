import {pages} from '../shared/pages.mjs'

const button=(key,title,cls='')=>`<button id="au-${key}" type="button" class="${cls}">${title}</button>`
const input=(id,label,attrs)=>`<label>${label}<input id="au-${id}" ${attrs}></label>`
const choice=(id,title,options)=>`<label>${title}<select id="au-${id}">${options.map(([v,k])=>`<option value="${v}">${k}</option>`).join('')}</select></label>`
const check=(id,title)=>`<label class="check"><input type="checkbox" id="au-${id}">${title}</label>`
const edge=id=>`<button id="au-handle-${id}" role="slider" data-edge="${id}" aria-label="Selection ${id==='from'?'start':'end'}" aria-valuemin="0"></button>`
const timestamp=(id,title)=>input(id,title,'spellcheck="false" autocomplete="off" inputmode="decimal" maxlength="15"')
function artwork() {
  const paths=Array.from({length:91},(_,i)=>{
    const h=3+Math.round(27*Math.abs(Math.sin(i*.68)*Math.cos(i*.225))*(.6+.4*Math.sin(i*.073)**2))
    return `<path d="M${3+4*i} ${36-h}v${h*2}" stroke="${i>=21 && i<=69?'var(--action)':'var(--line)'}"/>`
  })
  return `<svg viewBox="0 0 366 72" aria-hidden="true" fill="none" stroke-width="2.5">
    <rect x="82" width="202" height="72" fill="var(--selected)"/>${paths.join('')}
    <path d="M82 0v72m202-72v72" stroke="var(--action)"/>
    <path d="M82 0h13v12H82zM284 72h-13V60h13z" fill="var(--action)"/>
  </svg>`
}
export function view() {
  return `<h1>${pages.audio.heading}</h1>
    <p>${pages.audio.description}</p>
    <div id="au-source">
      <div id="au-welcome">
        ${artwork()}
        <h2>Drop one or more recordings here</h2>
        <p>MP3, WAV, M4A, Ogg and other audio your browser can play.</p>
      </div>
      <div id="au-file-info" hidden><strong id="au-name"></strong><p id="au-meta"></p></div>
      <div class="row">
        <input type="file" multiple hidden>
        <button class="primary" data-pick>Choose audio</button>
        ${button('add','Add tracks','primary')}
        ${button('example','Try a sample')}
        ${button('clear','Clear')}
      </div>
    </div>
    <input id="au-more-files" type="file" multiple hidden>
    <div class="row au-feedback" id="au-loading"><span role="status"></span>${button('cancel-load','Cancel')}</div>
    <div id="au-editor" hidden>
      <div id="au-tools">
        <div id="au-mixer" hidden>
          <div class="row spread">
            <h2>Tracks</h2>
            <div class="row"><output id="au-mix-time"></output>${button('mix','▶ Play mix','primary')}</div>
          </div>
          <div id="au-tracks"></div>
          <div class="au-levels">
            ${timestamp('offset','Track start')}
            <label>Volume <output id="au-volume-value"></output><input id="au-volume" type="range" min="0" max="150" step="1"></label>
          </div>
          <p id="au-mix-status" role="status"></p>
          <p>Select a track to edit it below. Track start sets its position in the mix. Times below are relative to the selected track.</p>
          <h2 id="au-editing"></h2>
        </div>
        <div class="row spread au-bar">
          <div class="row">${button('undo','Undo')}${button('redo','Redo')}${button('reset','Reset')}</div>
          <div class="row">${button('less','−')}<span id="au-zoom"></span>${button('more','+')}${button('fit','Fit')}${button('zoom-range','Zoom to cut')}</div>
        </div>
        <div id="au-wave">
          <canvas aria-label="Audio waveform with a highlighted selection"></canvas>
          <div id="au-needle" aria-hidden="true"></div>${edge('from')}${edge('to')}
        </div>
        <label id="au-pan-row" hidden>Scroll waveform<input id="au-pan" type="range" min="0" step="1"></label>
        <p class="au-help">Drag to select or adjust the handles. Tap to move the playhead. Arrow keys move a handle by 10 ms, or 100 ms with Shift.</p>
        <div class="row spread au-transport">
          <div class="row">${button('play','▶ Selection','primary')}${button('listen','▶ Full edit')}${check('loop','Loop')}</div>
          <div class="row">${timestamp('cursor','Playhead')}${button('here','▶ From here')}</div>
        </div>
        <div class="au-time">
          ${timestamp('from','Start')}${timestamp('to','End')}
          <div>Selected<strong id="au-duration"></strong></div>
          <div>Total<strong id="au-total"></strong></div>
        </div>
        <div class="row au-presets">
          ${button('all','Select all')}${button('ring','30 s ringtone')}${check('snap','Snap to zero crossings')}
        </div>
        <div class="row au-edits">
          ${button('keep','Keep selection')}${button('remove','Remove selection')}${button('split','Split at playhead')}
        </div>
        <p id="au-error" role="alert"></p>
        <div class="au-columns">
          <div>
            <div class="row spread"><h2 id="au-count">Clips</h2>${button('joins','▶ Hear joins')}</div>
            <p>Clips play in order. Choose a time range to select a clip.</p>
            <ol id="au-clips"></ol>
            <details>
              <summary>Split into equal clips</summary>
              <div class="row">
                ${input('interval','Seconds per clip','type="number" value="30" min="0.01" step="any"')}
                ${button('divide','Split')}
              </div>
              <p>Existing cuts stay in place. The final clip can be shorter. Up to 100 clips.</p>
            </details>
          </div>
          <div class="au-export">
            <h2>Download audio</h2>
            <div class="au-fields">
              ${input('fade-in','Fade in (ms)','type="number" value="5" min="0" max="5000"')}
              ${input('fade-out','Fade out (ms)','type="number" value="5" min="0" max="5000"')}
            </div>
            <p>Fades apply at both ends of each clip. Set both to zero to keep the original levels.</p>
            <div class="au-fields">
              ${choice('format','Format',[['wav','WAV · 16-bit'],['mp3','MP3']])}
              ${choice('bitrate','MP3 quality',[[192,'192 kbps'],[128,'128 kbps'],[256,'256 kbps'],[320,'320 kbps']])}
            </div>
            <p id="au-quality"></p>
            <div id="au-mix-export" hidden>
              ${button('combined','Download mix','primary')}
              <p>Combines all unmuted tracks. If peaks would clip, the mix volume is reduced evenly.</p>
              <strong>Selected track only</strong>
              <p>These files use the track’s own timing and original volume.</p>
            </div>
            <div class="row">
              ${button('save','Download selection','primary')}
              ${button('joined','Full edit')}
              ${button('zip','Clips ZIP')}
            </div>
            <details>
              <summary>Ringtones & MP3 encoding</summary>
              <p>For an iPhone ringtone, select up to 30 seconds, save a WAV and follow <a href="https://support.apple.com/en-sg/120692" target="_blank" rel="noopener">Apple’s GarageBand instructions ↗</a>.</p>
              <p>MP3 uses <a href="https://lame.sourceforge.io/" target="_blank" rel="noopener">LAME ↗</a> via <a href="https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c" target="_blank" rel="noopener">lamejs 1.2.7 ↗</a> under the <a href="/assets/vendor/lamejs-1.2.7/lgpl-3.0.txt" target="_blank">LGPL</a>.</p>
            </details>
          </div>
        </div>
      </div>
      <div class="row au-feedback" id="au-saving"><span role="status"></span>${button('cancel-save','Cancel')}</div>
    </div>`
}
