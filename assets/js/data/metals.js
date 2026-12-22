import {latest,series,metalPrice} from './rates.mjs'
import {marketInfo,populate,reportRates,unavailable} from './market.js'
import {panel,number,percent,signed,status} from './view.js'
import {priceChart} from './chart.js'

export function metals(root) {
  const get=panel(root,'metals',`${marketInfo}
    <div class="data-grid data-controls">
      <label>Currency<select class="money-code" disabled><option>INR</option></select></label>
      <label>Weight<select class="weight">
        <option value="1">1 gram</option><option value="10" selected>10 grams</option>
        <option value="31.1034768">1 troy oz</option><option value="1000">1 kg</option>
        <option value="custom">Custom grams</option>
      </select></label>
      <label>Gold purity<select class="purity">${[24,23,22,21,20,18,14,10,9].map(k=>`<option value="${k}">${k}K</option>`).join('')}</select></label>
    </div>
    <label class="custom" hidden>Net weight in grams<input type="number" inputmode="decimal" min="0" step="any" value="10"></label>
    <p class="weight-error" role="alert"></p>
    <div class="metal-results" hidden>
      <div class="data-grid metal-tabs" role="group" aria-label="Choose metal for chart and quote">
        <button value="XAU"></button><button value="XAG"></button>
      </div>
      <div class="price-plot"></div>
      <p class="factors"></p>
      <details class="shop"><summary>Compare a jewellery quote</summary>
        <p class="quote-unit"></p>
        <div class="data-grid">
          <label>Quoted total<input class="total" type="number" inputmode="decimal" step="any" min="0"></label>
          <label>Included charges<input class="charges" type="number" inputmode="decimal" step="any" min="0" value="0"></label>
        </div>
        <p class="data-note premium" role="status"></p>
      </details>
    </div>
    <small>Daily metal value before local premiums, tax and labour. Your quote stays on this device.</small>`)
  const currency=get('.money-code'),weight=get('.weight'),karat=get('.purity'),results=get('.metal-results')
  const plot=priceChart(get('.price-plot'))
  let metal='XAU',history,loadedCode,version=0,benchmark

  function compare() {
    const total=get('.total').valueAsNumber,charges=get('.charges').valueAsNumber
    const difference=total-charges-benchmark
    get('.premium').textContent=!Number.isFinite(total)?'Enter the quoted total to compare.':
      !(total>0 && charges>=0 && total>=charges)?'Check the total and included charges.':
      `After charges, the quoted metal value differs by ${signed(difference)} ${currency.value} (${percent(difference/benchmark)}) from the daily benchmark.`
  }

  function render() {
    const custom=weight.value==='custom'
    get('.custom').hidden=!custom
    const grams=custom?get('.custom input').valueAsNumber:+weight.value
    const valid=grams>=0.001 && grams<=1000000
    get('.weight-error').textContent=valid?'':'Enter 0.001 to 1,000,000 grams.'
    results.hidden=!valid||!history
    if(results.hidden) return
    const code=currency.value,k=+karat.value
    const unit=code+' / '+(custom?grams+' g':weight.selectedOptions[0].text)
    const name=id=>id==='XAU'?k+'K gold':'Fine silver'
    const value=(row,id)=>metalPrice(row,id,code,grams,k)
    const last=history.at(-1)
    benchmark=value(last,metal)
    for(const button of root.querySelectorAll('.metal-tabs button')) {
      const id=button.value
      button.setAttribute('aria-pressed',id===metal)
      const amount=value(last,id)
      button.innerHTML=`${name(id)}<strong>${number(amount,amount<1?6:2)}</strong><small>${unit}</small>`
    }
    plot(history,r=>value(r,metal),name(metal)+' · '+unit,benchmark<1?6:2,(start,end)=>{
      const world=start[metal]/end[metal]-1,fx=end[code]/start[code]-1
      get('.factors').textContent=`${name(metal)} changed by ${percent(world)} in USD.`+
        (code==='USD'?'':` The value of one dollar in ${code} changed by ${percent(fx)}. Together they changed the ${code} price by ${percent(benchmark/value(start,metal)-1)}.`)
    })
    get('.quote-unit').textContent=`${name(metal)} · ${unit}. Use the same net weight. Include any tax, stones and labour in the charges.`
    compare()
  }

  async function load() {
    const run=++version
    const code=currency.value
    if(code!==loadedCode) {
      history=null
      results.hidden=true
    }
    get('.retry').hidden=true
    status(get('.market-status'),'Checking daily prices…')
    try {
      const [catalog,result]=await Promise.all([latest(),series(['XAU','XAG',code])])
      if(run!==version) return
      if(!catalog.data[code]) throw new Error('No reference rate')
      populate(currency,catalog.data,code)
      currency.disabled=false
      history=result.data
      loadedCode=code
      reportRates(get,result,history.at(-1).date)
      render()
    } catch {
      if(run===version) {
        history=null
        results.hidden=true
        unavailable(get)
      }
    }
  }
  for(const button of root.querySelectorAll('.metal-tabs button')) button.onclick=()=>{
    if(metal!==button.value) {
      metal=button.value
      get('.total').value=''
      get('.charges').value='0'
      render()
    }
  }
  currency.onchange=()=>{
    get('.total').value=''
    get('.charges').value='0'
    load()
  }
  karat.onchange=()=>{
    if(metal==='XAG') get('.total').value=''
    metal='XAU'
    render()
  }
  weight.onchange=get('.custom input').oninput=render
  get('.total').oninput=get('.charges').oninput=compare
  get('.retry').onclick=load
  load()
  return {refresh:load,cancel(){version++}}
}
