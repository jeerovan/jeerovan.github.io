import {filters} from './model.mjs'
import {pages} from '../shared/pages.mjs'
import {languagePicker} from '../ocr/picker.js'

const icons={
  open:'M4 15v4h16v-4M12 15V4m-5 5 5-5 5 5',
  swap:'M3 8h17l-4-4M21 16H4l4 4',
  undo:'M9 5 3 11l6 6M4 11h10q7 0 7 8',
  redo:'M15 5l6 6-6 6M20 11H10q-7 0-7 8',
  clear:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  previous:'M6 14l6-6 6 6',next:'M6 10l6 6 6-6',
  left:'M21 12H3l7-7M3 12l7 7',right:'M3 12h18l-7-7m7 7-7 7',
  accept:'M4 12l5 5L20 6',reject:'M6 6l12 12M18 6 6 18'
}
function button(id,title,icon='',compact=false) {
  const svg=icon?`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${icons[icon]}"/></svg>`:''
  return `<button type="button" id="tc-${id}" ${compact?`title="${title}" aria-label="${title}"`:''}>${svg}${compact?'':title}</button>`
}
const check=(id,text,on=false)=>`<label class="check"><input id="tc-${id}" type="checkbox" ${on?'checked':''}>${text}</label>`

function field(side,title) {
  return `<div class="tc-field" data-side="${side}">
    <div class="row spread">
      <label for="tc-${side}">${title}</label>
      <input id="tc-file-${side}" type="file" multiple hidden>
      ${button('open-'+side,'Open file','open')}
      <button id="tc-stop-${side}" type="button" hidden>Cancel import</button>
    </div>
    <textarea id="tc-${side}" dir="auto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Paste ${title.toLowerCase()} text or drop a file…"></textarea>
    <div class="tc-meta"><span id="tc-name-${side}"></span><span id="tc-count-${side}"></span></div>
    <p class="tc-import" id="tc-info-${side}" role="status"></p>
  </div>`
}

export function view() {
  return `<div class="row spread tc-intro">
    <p>${pages.compare.description}</p>
    <div class="row tc-tools">
      ${button('swap','Swap','swap')}
      ${button('undo','Undo','undo',true)}${button('redo','Redo','redo',true)}
      ${button('clear','Clear both texts','clear',true)}
    </div>
  </div>
  ${languagePicker('tc-ocr')}
  <div class="tc-panes">${field('a','Original')}${field('b','Revised')}</div>
  <div class="tc-settings row">
    <label>Compare by <select id="tc-level"><option value="word">Word</option><option value="character">Character</option><option value="line">Line</option></select></label>
    <div class="row tc-ignore" role="group" aria-label="Ignore differences">
      <strong>Ignore</strong>${Object.entries(filters).map(([k,v])=>check(k,v)).join('')}
    </div>
  </div>
  <p id="tc-ignored" hidden></p>
  <p id="tc-message" role="status"></p>
  <div id="tc-welcome">
    <div class="tc-sample" aria-hidden="true">
      <div><b>−</b>Meet at the <del>east</del> gate at <del>6</del> pm.</div>
      <div><b>+</b>Meet at the <ins>west</ins> gate at <ins>7</ins> pm.</div>
    </div>
    <div>${button('example','Try example')}</div>
  </div>
  <p id="tc-format">Open or drop images, PDFs, text or source files. OCR reads images and pages without selectable text. Each side supports up to 1 MB of text and 20,000 lines.</p>
  <div id="tc-results" hidden>
    <div class="row spread tc-heading">
      <h2 id="tc-total" aria-live="polite"></h2>
      <div class="row tc-options">
        ${check('only','Changes only') }${check('wrap','Wrap lines',true)}
        <select aria-label="Comparison view" id="tc-layout">
          <option value="split">Side by side</option><option value="inline">Inline</option>
        </select>
      </div>
    </div>
    <p id="tc-detail"></p>
    <div id="tc-review">
      <div class="row tc-reviewbar">
        <div class="row tc-nav">
          ${button('prev','Previous change','previous',true)}
          <span id="tc-position" aria-live="polite"></span>
          ${button('next','Next change','next',true)}
        </div>
        <div class="row tc-decide">
          ${button('accept','Accept','accept') }${button('reject','Reject','reject')}
        </div>
        <div class="row tc-transfer">
          ${button('to-a','Copy to original','left') }${button('to-b','Copy to revised','right')}
        </div>
      </div>
      <p id="tc-current"></p>
    </div>
    <div id="tc-sheet" tabindex="0" aria-label="Compared lines"></div>
    <div class="row spread" id="tc-pages" hidden>
      ${button('earlier','Previous page')}<span id="tc-page"></span>${button('later','Next page')}
    </div>
    <div class="row spread tc-mergebar">
      <h2><label for="tc-output">Merged text</label></h2>
      <div class="row">
        ${button('accept-all','Accept all') }${button('reject-all','Reject all') }${button('reset','Reset choices')}
      </div>
    </div>
    <p id="tc-progress"></p>
    <textarea readonly spellcheck="false" dir="auto" id="tc-output"></textarea>
    <div class="row tc-files">
      ${button('save','Download TXT') }${button('copy','Copy text')}
      <div class="row">
        <select id="tc-scope" aria-label="Report content"><option value="full">Full comparison</option><option value="changes">Changes only</option></select>
        ${button('report','Save report')}
      </div>
    </div>
    <p id="tc-saved" role="status"></p>
  </div>`
}
