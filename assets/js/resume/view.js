import {pages} from '../shared/pages.mjs'
import {profileFields,kinds,titles,styles,fonts,fieldLimit,limits,starters} from './model.mjs'
import {imageAccept} from '../image/codec.js'

const btn=(id,text,cls='')=>`<button type="button" id="cv-${id}" class="${cls}">${text}</button>`
const options=values=>Object.entries(values).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')
const select=(id,label,values)=>`<label>${label}<select id="cv-${id}">${options(values)}</select></label>`
const field=(key,label,placeholder='',extra='')=>`<label>${label}<input data-field="${key}" autocomplete="off" maxlength="${fieldLimit(key)}" placeholder="${placeholder}" ${extra}></label>`
const check=(key,label)=>`<label class="check"><input type="checkbox" data-field="${key}">${label}</label>`
const action=(key,text,label=text)=>`<button type="button" data-action="${key}" aria-label="${label}" title="${label}">${text}</button>`
const trashIcon=`<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
  fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7"/>
</svg>`
const moves=(what,i,n)=>`<div class="row cv-moves">
  ${i?action('up','↑','Move '+what+' up'):''}${i<n-1?action('down','↓','Move '+what+' down'):''}
  ${n>1?action('delete',trashIcon,'Remove '+what):''}</div>`
const pair=(...fields)=>`<div class="cv-pair">${fields.join('')}</div>`

function employmentDates() {
  const month=(key,label)=>`<label>${label}<input type="month" data-field="${key}" min="1000-01" max="9999-12" maxlength="7" placeholder="YYYY-MM"></label>`
  return `<div class="cv-period">
    <div class="row">${check('structured','Use month fields')}<span class="cv-current">${check('current','Present')}</span></div>
    <div class="cv-months">${pair(month('start','Start month'),month('end','End month'))}</div>
    <div class="cv-custom-date">${field('dates','Custom dates','2022 – Present')}<p>Custom dates are excluded from the total.</p></div>
  </div>${field('location','Location')}`
}

function entryForm(kind,i,n) {
  const detailed=!!titles[kind]
  const names=titles[kind] || []
  const hint=kind==='skills'?'Languages, tools and specialist skills':kind==='summary'?'Your field, experience and the results you deliver':'One point per line. Include your contribution and the result.'
  return `<div class="cv-entry" data-entry="${i}">
    ${n>1?`<div class="row spread"><strong>Entry ${i+1}</strong>${moves('entry',i,n)}</div>`:''}
    ${detailed?field('title',names[0])+field('org',names[1])+
      (kind==='work'?employmentDates():pair(field('dates','Dates','2022 – Present'),field('location','Location')))+
      field('url','Link','https://example.com'):''}
    <label>${kind==='summary'?'Profile':kind==='skills'?'Skills':kind==='languages'?'Languages':kind==='achievements'?'Achievements':'Details'}
      <textarea data-field="body" maxlength="${limits.body}" rows="5" placeholder="${hint}"></textarea>
    </label>
    <div class="row">${check('bullets','Bullets')}${check('hidden','Hide entry')}${check('breakBefore','New page')}</div>
  </div>`
}

export function sectionForm(s,i,n) {
  return `<details data-section="${i}">
    <summary><span></span></summary>
    <label>Section heading<input data-field="label" maxlength="80"></label>
    <div class="row spread">
      <div class="row">${check('hidden','Hide section')}${check('breakBefore','New page')}</div>
      ${moves('section',i,n)}
    </div>
    ${s.kind==='work'?'<div class="cv-experience"></div>':''}
    ${['work','achievements','projects'].includes(s.kind)?'<p>Lead with an action, then explain the result. For example, “Automated weekly reports and saved four hours per store.” Use numbers you can support.</p>':''}
    ${s.entries.map((_,index)=>entryForm(s.kind,index,s.entries.length)).join('')}
    ${action('add','+ Add entry')}
  </details>`
}

function portrait() {
  const range=(key,label,min,max,step=1)=>`<label>${label}<input id="cv-photo-${key}" type="range" min="${min}" max="${max}" step="${step}"></label>`
  return `<details id="cv-portrait">
    <summary>Profile photo <small>Optional</small></summary>
    <p>Use a photo when the employer requests one. Some applicant tracking systems have trouble reading résumés with pictures.</p>
    <input type="file" id="cv-image" accept="${imageAccept}" hidden>
    ${btn('photo-add','Add photo')}
    <div id="cv-photo-tools" hidden>
      <div class="row spread">
        <label class="check"><input id="cv-photo-show" type="checkbox">Show in PDF and Word</label>
        <button type="button" id="cv-photo-remove" title="Remove photo" aria-label="Remove photo">${trashIcon}</button>
      </div>
      <canvas id="cv-crop" width="400" height="400" aria-label="Portrait crop"></canvas>
      <p>Drag to crop or use the position sliders. Project files keep the uncropped, compressed photo even when hidden.</p>
      <div class="row spread"><output id="cv-portrait-label"></output>${btn('photo-reset','Reset crop')}</div>
      ${pair(range('zoom','Zoom',1,4,.01),range('size','Print size',48,108))}
      ${pair(range('x','Horizontal position',0,100),range('y','Vertical position',0,100))}
      ${pair(select('photo-shape','Shape',{circle:'Circle',rounded:'Rounded square',square:'Square'}),select('photo-side','Position',{left:'Left',right:'Right'}))}
    </div>
  </details>`
}

function reviewPanel() {
  return `<div id="cv-review">
    <h2>Recruiter preview</h2>
    <p>A quick view of visible details in this version. Review notes stay out of your downloads.</p>
    <dl id="cv-snapshot"></dl>
    <h3>Job description</h3>
    <label>Paste a job posting or list of skills<textarea id="cv-job" rows="4" maxlength="25000" autocomplete="off" placeholder="SQL, Tableau, inventory planning…"></textarea></label>
    <div class="row spread"><output id="cv-match"></output>${btn('clear-job','Clear')}</div>
    <div id="cv-terms"></div>
    <p>Compares exact words in visible text, ignoring case and common English terms. Use only skills you have. The posting stays in this tab, outside your project.</p>
    <h3>Quality checklist</h3><ul id="cv-checks"></ul>
    <h3>Employment timeline</h3><div id="cv-timeline"></div>
    <h3>Applicant tracking systems (ATS)</h3><ul id="cv-ats"></ul>
    <p>Test the PDF before downloading. This checks page count and text order. Hiring systems can interpret files differently.</p>
    <div class="row">${btn('pdf-test','Test PDF')}${btn('read-order','View text order')}</div>
  </div>`
}

function design() {
  return `<h2>Layout</h2>
  <div class="cv-templates" role="group" aria-label="Visual style">
    ${Object.keys(styles).map(name=>`<button type="button" data-template="${name}">
      <span aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>${name}</button>`).join('')}
  </div>
  <p>Switch styles without changing the content or section order.</p>
  ${pair(select('font','Typeface',fonts),select('paper','Page size',{A4:'A4',Letter:'US Letter'}))}
  ${pair(select('size','Text size',Object.fromEntries([10,10.5,11,11.5,12,12.5,13].map(n=>[n,n+' pt']))),
    '<label>Accent<input id="cv-accent" type="color"></label>')}
  <label>Margins <output id="cv-margin-label"></output><input id="cv-margin" type="range" min="36" max="72" step="1"></label>
  <label>Line spacing <output id="cv-leading-label"></output><input id="cv-leading" type="range" min="1.15" max="1.6" step="0.01"></label>
  <div class="row">${btn('fit','Fit one page')}${btn('restore','Reset layout')}</div>
  <p>Fit adjusts spacing, margins and text down to 10 pt. Manual page breaks stay in place.</p>`
}

export function view() {
  return `<p>${pages.resume.description}</p>
  <div class="row spread cv-toolbar">
    <div class="row">
      ${btn('blank','Start blank')}
      <select id="cv-example" aria-label="Open an example"><option value="">Examples</option>
        ${options(starters)}
      </select>
      ${btn('open','Open project')}${btn('save','Save project')}
      <input type="file" hidden id="cv-file" accept=".json,.jeeroresume">
    </div>
    ${btn('pdf','Download PDF','primary')}
  </div>
  <div class="row spread cv-versions">
    <div class="row">
      <select id="cv-version" aria-label="Current version"></select>
      ${btn('duplicate','Duplicate')}${btn('manage','Manage')}
    </div>
    <div class="row">${btn('undo','Undo')}${btn('redo','Redo')}</div>
  </div>
  <div id="cv-project" hidden>
    <div class="row">
      <label>Version name<input id="cv-title" maxlength="80" autocomplete="off"></label>
      ${btn('delete','Delete version')}
    </div>
    <p>Projects include all versions, hidden entries and photos. Reopen a project to continue editing. Application downloads include only visible content in the selected version.</p>
  </div>
  <div class="row cv-feedback"><span role="status"></span>${btn('stop','Cancel')}</div>
  <div class="cv-work" data-tab="content">
    <div class="cv-tabs" role="group" aria-label="Editor view">
      <button data-tab="content" aria-pressed="true">Content</button>
      <button data-tab="design" aria-pressed="false">Design</button>
      <button data-tab="review" aria-pressed="false">Review</button>
      <button data-tab="preview" aria-pressed="false">Preview</button>
    </div>
    <div id="cv-content">
      ${portrait()}
      <details id="cv-contact" open>
        <summary>Personal details</summary>
        ${Object.entries(profileFields).map(([key,label])=>field(key,label,key==='website'?'example.com':key==='linkedin'?'linkedin.com/in/name':'')).join('')}
      </details>
      <details id="cv-order">
        <summary>Section order</summary>
        <div class="row cv-arrange">${select('preset','Template',starters)}${btn('arrange','Apply order')}</div>
        <p id="cv-order-preview"></p>
        <p>Keeps your writing and design. Missing sections start empty. Other sections move to the end.</p>
      </details>
      <div id="cv-sections"></div>
      <div class="row cv-add">
        ${select('kind','New section',kinds)}${btn('add','Add section')}
      </div>
      <p>Only filled fields appear in the document. Move entries with the arrows or hide them for this application.</p>
    </div>
    <div id="cv-design">${design()}</div>
    ${reviewPanel()}
    <div class="cv-preview">
      <div class="row spread cv-modes">
        <div class="row">${btn('pages','Pages')}${btn('text','Text order')}</div>
        <div class="row" id="cv-pager">${btn('prev','←')}<output id="cv-count"></output>${btn('next','→')}</div>
      </div>
      <p id="cv-warning" role="alert"></p>
      <div id="cv-sheet"><button id="cv-enlarge" aria-label="Enlarge page"><canvas></canvas></button><p id="cv-empty">Enter your details to preview your résumé.</p></div>
      <div id="cv-plain" hidden>
        <p>Check the reading order before pasting into an application. Hiring systems can interpret files differently.</p>
        <textarea readonly rows="15" aria-label="Plain text in reading order"></textarea>
        ${btn('copy','Copy text')}
      </div>
      <div class="row spread cv-downloads">
        ${btn('pdf-preview','Download PDF','primary')}
        ${btn('pdf-clean','Download PDF without photo')}
        ${btn('docx','Download DOCX')}${btn('txt','Download TXT')}
      </div>
      <p>PDF keeps the page layout. Editable Word documents can reflow. Save a project file to keep your versions after closing this tab.</p>
    </div>
  </div>
  <dialog id="cv-zoom">
    <div class="row spread"><strong></strong>${btn('close','Close')}</div>
    <div><canvas></canvas></div>
  </dialog>`
}
