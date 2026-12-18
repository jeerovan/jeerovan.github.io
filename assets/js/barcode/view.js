import {pages} from '../shared/pages.mjs'
import {formats,fields,presets} from './model.mjs'

const button=(id,title,cls='')=>`<button id="bc-${id}" class="${cls}" type="button">${title}</button>`
const options=items=>Object.entries(items).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')
const select=(id,title,items)=>`<label>${title}<select id="bc-${id}">${options(items)}</select></label>`
const check=(id,title,checked=false)=>`<label class="check"><input id="bc-${id}" type="checkbox" ${checked?'checked':''}>${title}</label>`
const input=(id,title,value='',props='maxlength="160"')=>`<label>${title}<input id="bc-${id}" value="${value}" ${props}></label>`
const number=(id,title,value,min,max,step=1)=>input(id,title,value,`type="number" step="${step}" min="${min}" max="${max}"`)
const pair=(...content)=>`<div class="bc-pair">${content.join('')}</div>`
const row=(...content)=>`<div class="row">${content.join('')}</div>`
const details=(title,content)=>`<details><summary>${title}</summary>${content}</details>`

function products() {
  return `<div class="bc-tabs" role="group" aria-label="Entry method">
      <button data-mode="single" aria-pressed="true">Single</button>
      <button data-mode="batch" aria-pressed="false">Bulk / CSV</button>
      <button data-mode="series" aria-pressed="false">Sequence</button>
    </div>
    <div class="row spread">
      ${select('format','Barcode type',formats)}
      ${row(button('example','Example'),button('clear','Clear'))}
    </div>
    <p id="bc-help"></p>
    <div id="bc-single">
      ${input('code','Barcode value','TEA-0042','autocomplete="off" spellcheck="false" maxlength="80"')}
      <p id="bc-check"></p>
      ${input('name','Product name','Assam black tea')}
    ${pair(input('variant','Variant'),input('price','Price','₹249'))}
      ${pair(input('sku','SKU'),number('copies','Copies',1,1,1000))}
    </div>
    <div id="bc-batch" hidden>
      <label>Paste rows or a list of codes<textarea id="bc-list" rows="6" placeholder="code,name,variant,price,sku,copies" maxlength="512000" spellcheck="false"></textarea></label>
      <input type="file" id="bc-file" accept=".csv,.tsv,.txt" hidden>
      ${row(button('import','Open CSV or TSV'),button('sample','Sample CSV'))}
      ${pair(select('separator','Separator',{auto:'Detect',comma:'Comma',tab:'Tab',semi:'Semicolon'}),check('header','Header row'))}
      <div id="bc-map" hidden><p>Match your columns</p>${pair(...Object.entries(fields).map(([id,name])=>select('map-'+id,name,{})))}</div>
      <p>Up to 500 product rows and 1,000 labels. Export spreadsheet codes as text to keep leading zeros.</p>
    </div>
    <div id="bc-series" hidden>
      ${pair(input('prefix','Prefix','BIN-','maxlength="48"'),input('start-code','First number','0001','inputmode="numeric" maxlength="32"'))}
      ${pair(number('count','Different codes',12,1,500),number('step','Step',1,1,1000000),number('each','Copies per code',1,1,1000))}
      <p>Sequences use Code 128 for internal inventory. Use Single or Bulk for assigned retail numbers.</p>
    </div>
    <div id="bc-errors" hidden>
      <strong id="bc-issue-count"></strong><ol></ol>
      ${check('skip','Use only valid rows')}
    </div>`
}

function paper() {
  const shapes=Object.fromEntries(Object.entries(presets).map(([k,v])=>[k,v.title]))
  const length=(id,name)=>number(id,name,'',id==='dx'||id==='dy'?-10:0,300,'any')
  return `<h2>Label setup</h2>
    ${select('preset','Label stock',{...shapes,custom:'Custom dimensions'})}
    ${pair(select('unit','Measure in',{mm:'Millimetres',in:'Inches'}),select('dpi','Printer resolution',{203:'203 dpi',300:'300 dpi',600:'600 dpi'}))}
    <div id="bc-start-box">${number('start','First position on sheet',1,1,1000)}</div>
    <details id="bc-dimensions">
      <summary>Paper, dimensions & spacing</summary>
      ${select('paper','Page',{A4:'A4',Letter:'US Letter',Roll:'Thermal · one label per page'})}
      ${pair(length('w','Label width'),length('h','Label height'))}
      <div id="bc-spacing">${pair(length('left','Left margin'),length('top','Top margin'),length('gx','Column gap'),length('gy','Row gap'))}</div>
      <p>Label dimensions, gaps and starting margins determine how many fit. Check the sheet preview.</p>
    </details>
    ${details('Text & bars',`
      ${pair(check('show-product','Product name'),check('show-variant','Variant'),check('show-sku','SKU'),check('show-price','Price'),check('show-digits','Show value'),check('show-guides','Cut guides'))}
      ${pair(number('font','Text size (pt)',10,6,24),number('bar','Bar height (%)',100,60,100))}
      <p>Retail formats keep the digits and proportional bar height. White space at both ends helps scanners read the code.</p>`)}
    ${details('Printer calibration',`
      ${pair(length('dx','Shift right'),length('dy','Shift down'))}
      <p>Use negative values to shift left or up. Print the ruler at actual size on plain paper, check it with a ruler and compare the outlines with your stock.</p>
      ${row(button('calibrate','Calibration PDF'),button('zero','Reset offsets'))}`)}
    ${details('Reusable templates',`
      <p>Save just your format, label layout and printer settings. Product data stays out of the template.</p>
      ${row(button('template','Save template'),button('load','Open template'))}
      <input id="bc-config" type="file" accept=".json,.jeerolabel" hidden>`)}`
}

export function view() {
  return `<h1>${pages.barcode.heading}</h1><p>${pages.barcode.description}</p>
    <div class="bc-work">
      <div class="bc-controls">${products()}${button('jump','Preview & download ↓')}${paper()}</div>
      <div class="bc-preview" tabindex="-1">
        <div class="row spread"><h2>Label preview</h2><span id="bc-badge"></span></div>
        <div id="bc-picture"></div>
        <div id="bc-browse" class="row" hidden>
        ${button('prev','←')}<select id="bc-current" aria-label="Preview product"></select>${button('next','→')}
        ${button('longest','Longest name')}
        </div>
        <p id="bc-info"></p>
        <p id="bc-warning" data-kind="warning"></p>
        <p id="bc-error" role="alert"></p>
        <div id="bc-buttons">
          <div class="row bc-download">${button('pdf','Download label PDF','primary')}${button('png','PNG')}${button('svg','SVG')}</div>
          <div class="row" id="bc-zips">${button('zip-png','ZIP of PNGs')}${button('zip-svg','ZIP of SVGs')}</div>
          <p id="bc-caption"></p>
        </div>
        <div class="row bc-progress"><span role="status"></span>${button('stop','Cancel')}</div>
        <details id="bc-sheet">
          <summary>Sheet preview</summary>
          <div class="row spread">${button('back','Previous')}<output id="bc-page"></output>${button('forward','Next')}</div>
          <canvas aria-label="Positions of labels on the selected sheet"></canvas>
          <p>Dark green marks this product. Light green marks the other products. Blank positions stay empty.</p>
        </details>
        <p>Print at 100% or actual size. A digital check cannot guarantee a physical scan. Try one printed label first.</p>
      </div>
    </div>`
}
