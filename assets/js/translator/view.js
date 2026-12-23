import {languages,names,native,voiceOptions} from './languages.mjs'

const paths={
  mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>',
  play:'<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 5q7 7 0 14"/>',
  go:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  flip:'<path d="M3 9V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M2 12h20m-12-5 2 2 2-2m-4 10 2-2 2 2"/>',
  clear:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>',
  settings:'<path d="M3 6h7m4 0h7M3 12h12m4 0h2M3 18h2m4 0h12"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="7" cy="18" r="2"/>'
}
export const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`
const options=()=>languages.map(lang=>'<option value="'+lang+'">'+names[lang]+
  (names[lang].toLowerCase()===native[lang].toLowerCase()?'':' · '+native[lang])+'</option>').join('')

function panel() {
  return '<section class="tr-panel"><div class="tr-row"><select>'+options()+
    '</select><button data-action="play" disabled>'+icon('play')+'</button></div>'+
    '<textarea dir="auto" maxlength="500" rows="2" spellcheck="false" autocomplete="off"></textarea>'+
    '<div class="tr-actions"><button data-action="mic"></button>'+
    '<button data-action="go" disabled>'+icon('go')+'</button></div></section>'
}

export function pairedView(){
  const box=document.createElement('div')
  box.className='tr-shared'
  box.innerHTML=`
    <div class="tr-peer-bar">
      <span class="tr-partner">Partner · <strong aria-live="polite"></strong></span>
      <label><input type="checkbox"> Speak replies</label>
    </div>
    <div class="tr-messages" role="log" aria-label="Translations" aria-live="polite" aria-relevant="additions"></div>
    <section class="tr-panel">
      <label>Your language <select aria-label="Your language">${options()}</select></label>
      <textarea dir="auto" aria-label="Your message" placeholder="Speak or type here…" maxlength="500" rows="2" autocomplete="off"></textarea>
      <div class="tr-actions">
        <button data-action="mic"></button>
        <button data-action="go" class="primary">Translate and send ${icon('go')}</button>
      </div>
    </section>`
  const get=selector=>box.querySelector(selector)
  return {box,partner:get('strong'),autoplay:get('input'),log:get('[role=log]'),
    panel:get('.tr-panel'),select:get('select'),field:get('textarea'),mic:get('[data-action=mic]'),go:get('[data-action=go]')}
}

export function labelPanel(side,lang,to) {
  const {panel,field,select,play,go}=side
  panel.dataset.lang=field.lang=select.value=lang
  panel.setAttribute('aria-label',names[lang])
  select.setAttribute('aria-label',names[lang]+' panel language')
  field.setAttribute('aria-label',names[lang]+' text')
  field.placeholder=lang==='hi'?'बोलें या यहाँ लिखें…':'Speak or type here…'
  play.title='Play '+names[lang]
  go.title='Translate to '+names[to]
  go.setAttribute('aria-label','Translate '+names[lang])
}

export function settingsVoice(lang,selected) {
  const id='tr-'+lang+'-voice'
  return '<div class="tr-voice" data-lang="'+lang+'"><label for="'+id+'">'+names[lang]+' voice</label>'+
    '<div class="tr-row"><select id="'+id+'">'+voiceOptions(lang).map(([value,name])=>
      '<option value="'+value+'" '+(value===selected?'selected':'')+'>'+name+'</option>').join('')+
    '</select><button data-action="preview" aria-label="Preview '+names[lang]+'">'+icon('play')+' Preview</button></div></div>'
}

export function view(root) {
  root.className='translator'
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/translator.css">
    <div class="tr-bar">
      <button data-action="flip" aria-label="Face to face" title="Face to face" aria-pressed="false">${icon('flip')} Face to face</button>
      <button data-action="pair">Pair devices</button>
      <button data-action="clear" aria-label="Clear conversation" title="Clear conversation">${icon('clear')}</button>
      <button data-action="settings" aria-label="Settings" title="Settings">${icon('settings')}</button>
    </div>
    <div class="pair-slot" hidden></div>
    <div class="tr-pair">
      ${panel()}
      <div class="tr-feedback">
        <span role="status" aria-live="polite"></span>
        <button data-action="cancel" hidden>Cancel</button>
      </div>
      ${panel()}
    </div>
    <dialog class="tr-settings" aria-labelledby="tr-title">
      <div class="tr-row"><h2 id="tr-title">Settings</h2><button data-action="close">Done</button></div>
      <label><input type="checkbox" name="speak" checked> Speak translations automatically</label>
      <label><input type="checkbox" name="review"> Review speech before translating</label>
      <label>Playback speed <select name="speed"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select></label>
      <div class="tr-voices"></div>
      <p class="tr-voice-note" role="status"></p>
      <h3>Language files</h3>
      <p>Only selected models and their shared files are downloaded. Microphone audio stays on this device.</p>
      <p class="tr-route"></p>
      <div class="tr-files"></div>
      <p class="tr-storage" role="status"></p>
      <p>Whisper speech files are shared with Video Maker. Removing them here also clears its caption model.</p>
    </dialog>
    <dialog class="tr-download" aria-labelledby="tr-question">
      <h2 id="tr-question">Download language files?</h2>
      <p class="tr-prompt"></p>
      <ul></ul>
      <p class="tr-source"></p>
      <div class="tr-row"><button data-action="decline">Cancel</button>
        <button class="primary" data-action="download">Download</button></div>
    </dialog>`
  const find=selector=>root.querySelector(selector)
  const panels=Array.from(root.querySelectorAll('.tr-panel'),panel=>{
    const side={panel,field:panel.querySelector('textarea'),select:panel.querySelector('select')}
    for(const button of panel.querySelectorAll('button')) side[button.dataset.action]=button
    return side
  })
  return {find,panels}
}
