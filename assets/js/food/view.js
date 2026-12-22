import {imageAccept} from '../image/codec.js'
import {metrics,scale} from './nutrition.mjs'

export const template=`<link rel="stylesheet" href="/assets/css/food.css">
  <div class="data-grid food-inputs">
    <button class="primary scan">Scan barcode</button><button class="upload">Upload barcode</button>
    <input hidden type="file" accept="image/*" capture="environment" class="capture">
    <input hidden type="file" accept="${imageAccept}" class="photo">
  </div>
  <video playsinline muted hidden></video>
  <form class="food-search">
    <label>Product or barcode<input type="search" autocomplete="off" required maxlength="100" placeholder="e.g. Amul butter or 8901262010016"></label>
    <button>Search</button>
  </form>
  <small>Names and barcodes go to Open Food Facts. Photos and scanned labels stay on this device.</small>
  <div class="data-row"><p class="food-status" role="status"></p><button class="stop" hidden>Stop</button></div>
  <div class="food-matches"></div>
  <article hidden class="food-product">
    <div class="data-row"><h2></h2><button class="save-food"></button></div>
    <p class="brand-code"></p>
    <div class="data-grid food-actions">
      <label>Serving <span class="portion-unit"></span><input class="portion" type="number" step="any" inputmode="decimal" min="0.01" max="10000"></label>
      <button class="per100"></button>
    </div>
    <p class="serving-note" role="status"></p>
    <div class="food-chart"></div>
    <button class="compare-add"></button>
    <div class="label-info"></div>
    <details class="ingredients"><summary>Ingredients</summary><p></p></details>
    <a class="original" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">View on Open Food Facts ↗</a>
  </article>
  <div class="food-compare" hidden>
    <div class="data-row"><h2>Compare products</h2><button class="clear-compare">Clear</button></div>
    <p>Values per 100 <span></span>. Add up to three products with the same units.</p>
    <div class="data-scroll" tabindex="0" aria-label="Product comparison"><table></table></div>
  </div>
  <details class="manual"><summary>Read nutrition label or enter values</summary>
    <p>Use a clear photo of one column of nutrition values. Check the amounts, units and serving size before saving.</p>
    <div class="data-row"><button class="ocr-pick">Read label photo</button><button class="ocr-lang" value="eng">OCR · <span>English</span></button></div>
    <input hidden type="file" accept="${imageAccept}" class="ocr-file">
    <p role="status" class="ocr-state"></p>
    <button hidden class="ocr-stop">Stop reading</button>
    <details class="recognized" hidden><summary>Recognized text</summary><pre></pre></details>
    <form class="manual-form">
      <label>Product name<input required maxlength="100" placeholder="Name on the package"></label>
      <div class="data-grid">
        <label>Values per<input required type="number" inputmode="decimal" min="0.01" max="10000" step="any" value="100" class="basis"></label>
        <label>Unit<select><option>g</option><option>ml</option></select></label>
        ${metrics.map(([key,label,unit])=>`<label>${label} (${unit})<input data-nutrient="${key}" type="number" min="0" max="100000" inputmode="decimal" step="any"></label>`).join('')}
      </div>
      <p>Leave unknown values blank. Enter salt in grams. If only sodium is listed, multiply sodium in grams by 2.5.</p>
      <button class="primary">Use reviewed values</button>
    </form>
  </details>
  <details class="food-saved"><summary>Favourites</summary><div></div></details>
  <details class="food-recent"><summary>Recent products</summary><div></div><button class="clear-food">Clear history</button></details>
  <p class="footnote">Always check the package for allergens and ingredients. Database records can be incomplete or out of date.</p>
  <small>Product data by <a target="_blank" rel="noreferrer" href="https://world.openfoodfacts.org/">Open Food Facts</a> ·
    <a target="_blank" rel="noreferrer" href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a></small>`

const fmt=new Intl.NumberFormat('en',{maximumFractionDigits:2})
function quantity(n) {
  return n===null?'—':n>0 && n<.01?'<0.01':fmt.format(n)
}

export function showProduct(get,p) {
  get('.food-product').hidden=false
  get('.food-product h2').textContent=p.name
  get('.brand-code').textContent=[p.brand,p.code||'Entered from label',new Date(p.at).toLocaleDateString()].filter(Boolean).join(' · ')
  get('.original').hidden=!p.code
  if(p.code) get('.original').href='https://world.openfoodfacts.org/product/'+p.code
  get('.ingredients').hidden=!p.code
  get('.ingredients').open=false
  get('.ingredients p').textContent=p.ingredients||'Ingredients unavailable. Check the package.'
  get('.label-info').replaceChildren()
  if(p.code) for(const [name,value] of [['Listed allergens',p.allergens],['Possible traces',p.traces],['Additives',p.additives]]) {
    const row=document.createElement('p'),label=document.createElement('strong')
    label.textContent=name+' · '
    row.append(label,String(value||'No data. Check the package.'))
    get('.label-info').append(row)
  }
  get('.portion-unit').textContent='('+p.unit+')'
  get('.portion').value=p.portion
  get('.per100').textContent='Per 100 '+p.unit
  showChart(get,p)
}

export function showChart(get,p) {
  const amount=get('.portion').valueAsNumber,box=get('.food-chart')
  const ok=amount>=.01 && amount<=10000
  get('.serving-note').textContent=ok?'For '+amount+' '+p.unit+' · — means unknown':'Enter a serving from 0.01 to 10,000.'
  if(!ok) return box.replaceChildren()
  const v=scale(p.values,amount)
  const spoons=v.sugars===null?null:v.sugars/4
  const max=Math.max(1,...metrics.slice(1).map(([k])=>v[k]||0))
  box.innerHTML=`<div class="data-grid">
    <div class="tile"><small>Energy</small><strong>${quantity(v['energy-kcal'])} kcal</strong></div>
    <div class="tile"><small>Total sugar</small><strong>${spoons===null?'—':'≈ '+quantity(spoons)} tsp</strong>
      <div class="sugar" aria-hidden="true">${spoons?Array.from({length:Math.min(12,Math.ceil(spoons))},(_,i)=>
        `<i style="--sugar:${Math.min(100,(spoons-i)*100)}%"></i>`).join('')+(spoons>12?'+':''):''}</div>
    </div></div>
    ${metrics.slice(1).map(([key,name])=>`<div class="food-bar">
      <span>${name}</span><div><i style="width:${(v[key]||0)*100/max}%"></i></div>
      <b>${quantity(v[key])}${v[key]===null?'':' g'}</b></div>`).join('')}
    <small>Bars compare grams in this serving. About 4 g of total sugar per teaspoon.</small>`
}

export function listing(box,rows,open,empty) {
  box.replaceChildren()
  if(!rows.length) box.textContent=empty
  for(const row of rows) {
    const b=document.createElement('button'),detail=document.createElement('small')
    b.type='button'
    detail.textContent=row.code||'Label'
    b.append(row.name,' ',detail)
    b.onclick=()=>open(row)
    box.append(b)
  }
}

export function compare(get,products,remove) {
  get('.food-compare').hidden=!products.length
  if(!products.length) return
  get('.food-compare span').textContent=products[0].unit
  const table=get('.food-compare table')
  table.innerHTML='<thead><tr><th>Nutrient</th></tr></thead><tbody></tbody>'
  for(const p of products) {
    const th=document.createElement('th'),b=document.createElement('button')
    b.textContent='Remove'
    b.setAttribute('aria-label','Remove '+p.name)
    b.onclick=()=>remove(p.id)
    th.append(p.name,b)
    table.tHead.rows[0].append(th)
  }
  for(const [key,name,unit] of metrics) {
    const row=table.tBodies[0].insertRow()
    row.insertCell().textContent=name+' ('+unit+')'
    const max=Math.max(0,...products.map(p=>p.values[key]||0))
    for(const p of products) {
      const cell=row.insertCell(),n=p.values[key]
      cell.textContent=quantity(n)
      if(n && max) cell.style.setProperty('--amount',n/max*100+'%')
    }
  }
}
