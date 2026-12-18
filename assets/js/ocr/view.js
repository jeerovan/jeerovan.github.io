import {pages} from '../shared/pages.mjs'
import {imageAccept} from '../image/codec.js'
import {languagePicker} from './picker.js'

const paths={
  camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  add:'M4 15v5h16v-5M12 15V4m-5 5 5-5 5 5',
  remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  rotate:'M5 4v6h6M5 10a8 8 0 1 1 1 7',
  crop:'M3 6l17-3 1 18-17-2zM8 8v7h8V8z',
  scan:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5M2 12h20',
  copy:'M9 8h11v13H9zM15 5V3H4v13h2'
}
const icon=name=>`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
export function view() {
  return `<p class="ocr-lead">${pages.ocr.description}</p>
    <div id="oc-intake">
      <div class="ocr-welcome">
        <div>
          <h2>Start with a printed page</h2>
          <p>Drop photos or PDFs here, or paste an image.</p>
        </div>
        <svg viewBox="0 0 250 165" aria-hidden="true">
          <g transform="rotate(-8 105 83)">
            <rect x="52" y="14" width="107" height="136" rx="4" fill="var(--inset)"/>
            <rect x="47" y="9" width="107" height="136" rx="4" fill="var(--surface)" stroke="var(--line)"/>
            <text x="61" y="49" font-size="32" font-family="Georgia, serif" fill="var(--ink)">Aa</text>
            <path d="M62 64h77m-77 12h68m-68 12h77m-77 12h60m-60 12h75m-75 12h57" stroke="var(--line)" stroke-width="3"/>
          </g>
          <rect x="31" y="63" width="141" height="20" fill="var(--selected)" opacity=".75"/>
          <path d="M31 73h141" stroke="var(--action)" stroke-width="2"/>
          <rect x="126" y="79" width="95" height="63" rx="5" stroke="var(--action)" fill="var(--selected)"/>
          <text x="144" y="121" font-size="31" font-family="Georgia, serif" fill="var(--action)">Abc</text>
          <path d="M199 94v33m-4-33h8m-8 33h8" stroke="var(--action)" stroke-width="2"/>
        </svg>
      </div>
      <div class="row ocr-inputs">
        <input id="oc-files" type="file" multiple accept="${imageAccept},application/pdf,.pdf" hidden>
        <input id="oc-capture" type="file" accept="image/*" capture="environment" hidden>
        <button id="oc-open" class="primary">${icon('add')}<span>Choose images or PDFs</span></button>
        <button id="oc-camera">${icon('camera')}Take photo</button>
        <button id="oc-clear" hidden>Clear all</button>
      </div>
      <p class="ocr-hint">JPEG, PNG, WebP, HEIC or PDF · Up to 25 pages · Files stay on this device</p>
    </div>
    <div id="oc-stream" hidden>
      <video autoplay playsinline muted aria-label="Camera preview"></video>
      <div class="row">
        <button id="oc-snap" class="primary" disabled>Capture page</button>
        <button id="oc-close">Close camera</button>
      </div>
    </div>
    <div id="oc-work" hidden>
      <div class="row ocr-options">
        ${languagePicker('oc-language',false)}
        <label class="check"><input id="oc-contrast" type="checkbox" checked> Even out shadows</label>
        <button id="oc-run" class="primary">${icon('scan')}<span>Extract text</span></button>
        <button id="oc-one">Read this page</button>
      </div>
      <div class="row ocr-paging">
        <button id="oc-prev" aria-label="Previous page">←</button>
        <select id="oc-pages" aria-label="Current page"></select>
        <button id="oc-next" aria-label="Next page">→</button>
        <button id="oc-remove" aria-label="Remove page" title="Remove page">${icon('remove')}</button>
      </div>
    </div>
    <div class="row ocr-progress">
      <p id="oc-status" role="status"></p>
      <button id="oc-stop" hidden>Stop</button>
    </div>
    <div id="oc-review" hidden>
      <div class="ocr-columns">
        <div>
          <div class="row ocr-head">
            <h2>Page preview</h2>
            <button id="oc-rotate" aria-label="Rotate clockwise" title="Rotate clockwise">${icon('rotate')}</button>
            <button id="oc-crop">${icon('crop')}Corners</button>
            <button id="oc-zoom" aria-label="Zoom in" title="Zoom in">+</button>
          </div>
          <div id="oc-window" tabindex="0" aria-label="Page preview">
            <div id="oc-sheet"><canvas></canvas><div id="oc-marks"></div></div>
          </div>
          <div class="row spread ocr-note"><span id="oc-info"></span><button id="oc-auto" hidden></button></div>
        </div>
        <div>
          <div class="row ocr-head">
            <h2><label for="oc-text">Extracted text</label></h2>
            <button id="oc-copy">${icon('copy')}Copy</button>
          </div>
          <textarea id="oc-text" dir="auto" spellcheck="false" autocomplete="off" placeholder="Choose the printed language and extract text to start editing."></textarea>
          <div class="row spread ocr-note"><span id="oc-count"></span><button id="oc-check" hidden></button></div>
        </div>
      </div>
      <div id="oc-results" hidden>
        <p>Check names and numbers before using the text. Highlighted words may need correction.</p>
        <div class="row">
          <button id="oc-save" class="primary">Download TXT</button>
          <button id="oc-pdf">Searchable PDF</button>
          <button id="oc-words">Word Counter</button>
          <button id="oc-compare">Text Compare</button>
        </div>
        <p class="ocr-hint" id="oc-scope"></p>
        <p class="ocr-hint">The new PDF keeps each preview as an image. Corrections change its search text only. Forms, links and digital signatures are not preserved.</p>
        <p id="oc-saved" role="status"></p>
      </div>
    </div>`
}
