import {looks,themes,ratios} from './model.mjs'
import {imageAccept} from '../image/codec.js'
import {pages} from '../shared/pages.mjs'

const button=(id,label,cls='')=>`<button id="vm-${id}" type="button" class="${cls}">${label}</button>`
const field=(key,label,html)=>`<label>${label}<input id="vm-${key}" ${html}></label>`
const number=(key,label,min,max,step='.01')=>field(key,label,`type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}"`)
const select=(key,label,items)=>`<label>${label}<select id="vm-${key}">${Object.entries(items).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`
const check=(key,label)=>`<label class="check"><input type="checkbox" id="vm-${key}">${label}</label>`
const range=(key,label,min,max,step=1)=>`<label>${label} <output id="vm-${key}-value"></output><input type="range" id="vm-${key}" min="${min}" max="${max}" step="${step}"></label>`
const pair=(...html)=>`<div class="vm-pair">${html.join('')}</div>`
const trash=`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>`
const remove=(id,label)=>`<button type="button" id="vm-${id}" aria-label="${label}" title="${label}">${trash}</button>`

function clips() {
  return `<div class="row spread"><strong id="vm-filename"></strong><span id="vm-source"></span></div>
    <div class="row vm-actions">
      ${button('earlier','←') }${button('later','→')}${button('split','Split here')}${button('replace','Replace')}${remove('remove','Remove clip')}
    </div>
    <div id="vm-trim">
      ${range('moment','Change moment',0,120,.001)}
      ${pair(number('in','From (seconds)',0,120,.001),number('out','To (seconds)',0,120,.001))}
      <div class="row">${button('set-in','Start here') }${button('set-out','End here')}${button('full','Full clip')}</div>
    </div>
    <div id="vm-still">${number('hold','Hold for (seconds)',.2,120,.001)}</div>
    <div class="row spread">${check('locked','Keep timing') }${check('muted','Mute clip')}</div>
    ${field('label','Clip label','maxlength="60" placeholder="Optional"')}
    <details>
      <summary>Position &amp; framing</summary>
      ${range('x','Horizontal position',0,100)}
      ${range('y','Vertical position',0,100)}
      <p>Use Fit or Fill in Style. Drag on the preview to adjust the current clip.</p>
    </details>
    <details id="vm-pauses">
      <summary>Shorten quiet pauses</summary>
      <p>For speech with a quiet background. Listen after applying and undo if a word is clipped.</p>
      ${range('threshold','Quiet below (dB)',-60,-16)}
      ${pair(number('gap','Minimum pause (s)',.3,5,.05),number('pad','Keep per side (s)',0,.5,.01))}
      ${button('silence','Shorten pauses')}
    </details>`
}

function design() {
  return `${pair(select('theme','Template',themes),select('ratio','Frame shape',ratios))}
    ${pair(select('fit','Framing',{blur:'Soft background',contain:'Fit with bars',fill:'Fill & crop'}),select('transition','Transition',{cut:'Cut',dissolve:'Dissolve',wipe:'Wipe',compare:'Split comparison'}))}
    <p id="vm-compare-note" hidden>Use two matching shots. The last frame of the first stays on the left while the next appears on the right. Change the labels in Clips.</p>
    ${field('title','Opening title','maxlength="80" placeholder="Optional"')}
    ${field('outro','Closing title','maxlength="80" placeholder="Optional"')}
    ${field('accent','Accent colour','type="color"')}
    ${check('motion','Gentle zoom')}
    <details><summary>Reuse this style</summary>
      <p>Save the look and framing. Media, music and written content stay out of the file.</p>
      <div class="row">${button('save','Save style') }${button('load','Load style')}</div>
    </details>`
}

function sound() {
  return `<div class="row">${button('song','Add music') }${remove('forget','Remove music')}</div>
    <p id="vm-track"></p>
    ${range('original','Clip volume',0,100)}
    <div id="vm-song-panel">
      ${range('music','Music volume',0,100)}
      ${check('duck','Lower music under clip audio')}
      ${number('offset','Start music at (seconds)',0,3600,.01)}
    </div>
    <div class="row vm-end">${number('bpm','Beats per minute',0,240,1)}${button('tap','Tap tempo')}</div>
    <p>Use 0 for automatic tempo. Choose Beat cut to align unlocked clips with the music.</p>
    ${button('extract','Download audio mix (WAV)')}`
}
function captions() {
  return `<details id="vm-speech">
      <summary>Automatic captions</summary>
      <p id="vm-speech-note"></p>
      ${select('language','Spoken language',{'':'Detect automatically',en:'English',hi:'Hindi',es:'Spanish',ar:'Arabic',bn:'Bengali',zh:'Chinese',fr:'French',de:'German',gu:'Gujarati',it:'Italian',ja:'Japanese',kn:'Kannada',ko:'Korean',ml:'Malayalam',mr:'Marathi',pt:'Portuguese',pa:'Punjabi',ru:'Russian',ta:'Tamil',te:'Telugu',ur:'Urdu'})}
      <p id="vm-model-status"></p>
      <div class="row">${button('transcribe','Download & generate','primary')}${button('clear-model','Remove model')}</div>
      <p>Whisper Tiny can mishear speech. Review the draft and adjust timings before sharing.</p>
    </details>
    <div class="row">${button('new-caption','Add at playhead') }${button('import','Import subtitles')}</div>
    <p>Import an SRT or WebVTT file or write captions here. Timings follow the finished video.</p>
    <div id="vm-cue-panel">
      <p id="vm-cue-info" hidden>Some captions extend past the video. Downloads include only text within the current timeline. Lengthen your edit or adjust the times to include more.</p>
      <div class="row">${select('cue','Caption',{})}${remove('drop-cue','Remove caption')}</div>
      ${pair(number('cue-start','Start (s)',0,120,.001),number('cue-end','End (s)',0,120,.001))}
      <label>Text<textarea rows="3" maxlength="240" id="vm-cue-text"></textarea></label>
      ${check('burn','Show captions in the video')}
      <p id="vm-burn-note" hidden>Captions are hidden in the preview and MP4. Save the SRT separately.</p>
      ${select('captionStyle','Caption style',{dark:'White on black',light:'Black on white',highlight:'Accent on black'})}
      ${range('position','Vertical position',15,85)}
      ${button('srt','Download SRT')}
    </div>`
}

export function view() {
  return `<p>${pages.video.description}</p>
    <input hidden type="file" id="vm-files" multiple accept="${imageAccept},video/*,.mov,.mkv">
    <input hidden type="file" id="vm-music-file" accept="audio/*">
    <input hidden type="file" id="vm-style-file" accept=".json">
    <input hidden type="file" id="vm-sub-file" accept=".srt,.vtt">
    <div class="vm-feedback" role="status"><span></span><progress hidden max="1" aria-label="Progress"></progress>${button('cancel','Cancel')}</div>
    <div id="vm-start">
      <div class="vm-film" aria-hidden="true">${[0,1,2,3].map(()=>'<canvas width="400" height="600"></canvas>').join('')}</div>
      <h2>Start with your photos and videos</h2>
      <p>Pick a few moments for an automatic reel, or open one video to trim, split or mute it.</p>
      <div class="row">${button('reel','Make a reel','primary') }${button('quick','Edit a video') }${button('example','Try example')}</div>
      <p>Up to 48 items and 2 minutes per edit. You can also drop files here.</p>
    </div>
    <div id="vm-work" hidden>
      <div class="row spread vm-toolbar">
        <div class="row">${button('add','Add media') }${button('undo','Undo') }${button('redo','Redo') }${button('reset','Start over')}</div>
        <div class="row"><select aria-label="Output size" id="vm-quality"><option value="480">480p</option><option value="720">720p</option><option value="1080">1080p</option></select>${button('export','Download MP4','primary')}</div>
      </div>
      <div class="row vm-compression">
        ${check('compress','Limit MP4 size')}
        <div class="row" id="vm-limit-settings" hidden>
          ${number('limitMB','Maximum MB',.1,250,.01)}
          <span id="vm-limit-note" role="status"></span>
        </div>
      </div>
      <div class="vm-columns">
        <div class="vm-monitor">
          <div class="vm-screen">
            <div id="vm-frame"><div><canvas id="vm-canvas" aria-label="Video preview"></canvas><div id="vm-guide" hidden></div></div></div>
            <div class="row vm-play">${button('play','Play')}<input type="range" aria-label="Playhead" id="vm-time" min="0" step=".001"><output id="vm-clock"></output></div>
          </div>
          <div class="row spread vm-footer">${check('guides','Safe zones') }<span id="vm-size"></span>${button('cover','Save frame')}</div>
          <p id="vm-guide-info" hidden>Keep text inside the dashed lines. Guides are approximate and stay out of downloads.</p>
        </div>
        <div class="vm-edit">
          <div class="row spread"><h2 id="vm-count"></h2><span id="vm-duration"></span></div>
          <div id="vm-strip" aria-label="Choose a clip"></div>
          <div id="vm-tabs" role="group" aria-label="Editing tools">
            ${Object.entries({clips:'Clips',reel:'Reel',style:'Style',sound:'Sound',captions:'Text'}).map(([k,v])=>`<button data-panel="${k}">${v}</button>`).join('')}
          </div>
          <div data-pane="clips">${clips()}</div>
          <div data-pane="reel">
            <h2>Make a new cut</h2>
            <p>Choose a pace to time unlocked clips. Your selection order stays the same.</p>
            ${number('target','Target length (seconds)',1,120,1)}
            <div class="vm-looks">${Object.entries(looks).map(([k,v])=>`<button data-look="${k}">${v}<small>${{calm:'Slow zooms and soft dissolves',beat:'Cuts timed to the beat',story:'Chapter labels and a longer opening'}[k]}</small></button>`).join('')}</div>
            ${button('another','Try another edit')}
            <p>Actual length depends on the available footage and locked clips. Use Keep timing in Clips to protect a moment.</p>
          </div>
          <div data-pane="style">${design()}</div>
          <div data-pane="sound">${sound()}</div>
          <div data-pane="captions">${captions()}</div>
        </div>
      </div>
      <p>Edits stay in this tab. An unchanged or muted compatible MP4 can keep its original quality. Effects and precise cuts render a new video.</p>
    </div>`
}
