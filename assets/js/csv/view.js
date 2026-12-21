import {button,trash} from '../shared/document-tool.js'
import {languagePicker} from '../ocr/picker.js'

const separators='<option value=",">Comma</option><option value="tab">Tab</option><option value=";">Semicolon</option><option value="|">Pipe</option>'
export const inputOptions=`<label>Separator<select data-local="separator"><option value="">Detect automatically</option>${separators}</select></label>
  <label class="check"><input data-local="headers" type="checkbox" checked>First row has headings</label>`
export const intro=`<textarea data-local="paste" rows="4" autocomplete="off" aria-label="Paste a table" placeholder="Paste here with Ctrl + V or press and hold to paste on a phone."></textarea>
  <div class="row">${inputOptions}</div>
  <details><summary>PDF and image options</summary>
    ${languagePicker('csv-language',false)}
    <label>PDF pages<input data-local="range" placeholder="First 25 pages or enter 1, 3-6"></label>
    <label class="check"><input type="checkbox" data-local="force">Use OCR even on pages with selectable text</label>
  </details>`

export const body=`<link rel="stylesheet" href="/assets/css/tables.css">
  <div class="doc-panel">
    <div class="row spread"><strong data-local="count"></strong>
      <div class="row">${button('undo','Undo')}${button('redo','Redo')}${button('append','Paste more')}</div>
    </div>
    <div class="row" data-local="choices" hidden>
      <label>Source table<select data-local="table"></select></label>
      ${button('merge','Combine matching tables')}
    </div>
    <small data-local="notice"></small>
    <div class="row csv-filters">
      <label>Column<select data-local="column"></select></label>
      <label>Match<select data-local="match"><option value="contains">Contains</option><option value="equals">Equals</option><option value="empty">Empty</option></select></label>
      <label>Filter rows<input type="search" data-local="filter" placeholder="Search values"></label>
      ${button('resetFilter','Clear filter')}
    </div>
    <small data-local="stats"></small>
    <div class="row">
      ${button('ascending','Sort ↑')}${button('descending','Sort ↓')}${button('unique','Remove duplicates')}
      ${button('trim','Trim spaces')}${button('blank','Remove empty rows')}
    </div>
    <details><summary>Rows, columns and replacements</summary>
      <small>Use a column above to change its position or split values. Structural edits apply to the whole table.</small>
      <div class="row">${button('heading','Toggle first row as headings')}${button('row','Add row')}${button('col','Add column')}
        ${button('left','Move left')}${button('right','Move right')}<button title="Delete column" aria-label="Delete column" data-local="drop">${trash}</button></div>
      <div class="row"><label>Split on<input data-local="splitOn" maxlength="12" placeholder="e.g. /"></label>${button('split','Split column')}</div>
      <div class="row"><label>Find<input data-local="find"></label><label>Replace with<input data-local="replacement"></label>${button('replace','Replace visible')}</div>
    </details>
    <div data-local="scroll" tabindex="0" class="csv-scroll">
      <table aria-label="Editable table"><thead></thead><tbody></tbody></table>
    </div>
    <div class="row spread csv-pages">
      <div class="row">${button('prev','←')}<label>Page <input type="number" min="1" data-local="page"></label><span data-local="total"></span>${button('next','→')}</div>
      ${button('copy','Copy visible rows')}
    </div>
  </div>
  <div class="doc-panel">
    <h2>Export visible rows</h2>
    <div class="row"><label>Format<select data-local="format">
      <option value="csv">CSV / TSV</option><option value="xlsx">Excel (.xlsx)</option>
      <option value="pdf">PDF</option><option value="sqlite">SQLite (.sqlite)</option>
    </select></label>
    <label data-local="delimiterLabel">Separator<select data-local="delimiter">${separators}</select></label>
    <label data-local="dbLabel" hidden>Table name<input data-local="dbName" value="records" maxlength="64"></label></div>
    <label class="check" data-local="safeLabel"><input type="checkbox" data-local="safe" checked>Protect against spreadsheet formulas</label>
    <label class="check" data-local="numbersLabel" hidden><input type="checkbox" data-local="numbers">Store simple numbers as numbers</label>
    <small data-local="tip"></small>
    ${button('save','Download CSV',true)}
  </div>
  <dialog class="doc-panel" data-local="appendBox"><h2>Add rows</h2>
    <textarea rows="6" aria-label="Paste more rows" data-local="more"></textarea>
    <small>Use the same columns. An identical header is skipped.</small>
    <div class="row">${button('join','Append')}${button('dismiss','Cancel')}</div>
  </dialog>`

export function renderGrid(root,data,indices,page,step,edit,remove) {
  const head=document.createElement('tr')
  const corner=document.createElement('th')
  corner.scope='col';corner.textContent='#'
  head.append(corner)
  const body=document.createDocumentFragment()
  function field(row,i) {
    const tr=i===-1?head:document.createElement('tr')
    if(i!==-1) {
      const index=document.createElement('th')
      index.scope='row';index.textContent=i+1
      tr.append(index)
    }
    row.forEach((value,j)=>{
      const cell=document.createElement(i===-1?'th':'td')
      const input=document.createElement(i===-1?'input':'textarea')
      if(i!==-1) input.rows=1
      input.value=value
      input.spellcheck=false
      input.setAttribute('aria-label',i===-1?'Heading '+(j+1):'Row '+(i+1)+' column '+(j+1))
      input.onchange=()=>edit(i,j,input.value)
      cell.append(input);tr.append(cell)
    })
    if(i!==-1) {
      const cell=document.createElement('td'),button=document.createElement('button')
      button.innerHTML=trash
      button.setAttribute('aria-label','Delete row '+(i+1))
      button.onclick=()=>remove(i)
      cell.append(button)
      tr.append(cell);body.append(tr)
    }
  }
  field(data.header,-1)
  for(const i of indices.slice(page*step,(page+1)*step)) field(data.rows[i],i)
  root.querySelector('thead').replaceChildren(head)
  root.querySelector('tbody').replaceChildren(body)
}
