import {latest,series,currencies,payout} from './rates.mjs'
import {marketInfo,populate,reportRates,unavailable} from './market.js'
import {read,write} from './cache.mjs'
import {panel,number,percent,status} from './view.js'
import {priceChart} from './chart.js'

const pairKey='favourite-pairs'
const digits=rate=>Math.max(4,Math.min(12,5-Math.floor(Math.log10(rate))))

export function currency(root) {
  const get=panel(root,'currency',`${marketInfo}
    <div class="converter" hidden>
      <div class="data-grid exchange">
        <label>Pay in<select class="pay"></select></label>
        <button aria-label="Swap currencies" class="swap">⇄</button>
        <label>Receive in<select class="receive"></select></label>
      </div>
      <div class="data-grid convert-box">
        <label>Total budget, including fees<input class="budget" type="number" step="any" min="0" inputmode="decimal" value="1000"></label>
        <div><small>Before fees</small><output class="converted"></output></div>
      </div>
      <div class="data-row">
        <strong class="exchange-rate"></strong><button class="save-pair"></button>
      </div>
      <div class="pairs" role="group" aria-label="Favourite pairs"></div>
      <div class="data-row offer-title"><h2>Compare quotes</h2><button class="examples">Reset examples</button></div>
      <p class="examples-note">Example offers. Replace the rates and fees with your quotes. Fees come out of your budget. Changing currencies resets the offers.</p>
      <div class="data-grid offers">${['A','B'].map(name=>`<div class="offer" role="group" aria-label="Offer ${name}">
        <strong>Offer ${name}</strong>
        <small class="receives"></small><output></output><small class="margin"></small>
        <label><span class="rate-label"></span><input class="rate" type="number" inputmode="decimal" step="any" min="0"></label>
        <label><span class="fee-label"></span><input class="fee" type="number" inputmode="decimal" step="any" min="0"></label>
      </div>`).join('')}</div>
      <p class="data-note difference" role="status"></p>
      <details class="past"><summary>Exchange rate history</summary>
        <p role="status" class="history-state"></p><div class="price-plot" hidden></div>
      </details>
      <small>Only currency codes and dates go to Frankfurter. Your amounts stay on this device. Receiving banks may charge separately.</small>
    </div>`)
  const pay=get('.pay'),receive=get('.receive'),budget=get('.budget'),save=get('.save-pair')
  const chart=priceChart(get('.price-plot'))
  const offers=[...root.querySelectorAll('.offer')]
  let result,from='USD',to='INR',precision,reference,version=0,historyVersion=0
  let favourites=[]

  function compare() {
    const amount=budget.valueAsNumber,before=amount*reference
    const money=n=>to+' '+number(n,precision)
    get('.converted').textContent=before>0 && Number.isFinite(before)?money(before):'Enter a positive amount'
    const payments=offers.map(offer=>{
      const fee=offer.querySelector('.fee').valueAsNumber,rate=offer.querySelector('.rate').valueAsNumber
      const paid=payout(amount,fee,rate,precision)
      const valid=Number.isFinite(paid) && Number.isFinite(before)
      offer.classList.remove('best')
      offer.querySelector('output').textContent=valid?number(paid,precision):'Check values'
      offer.querySelector('.margin').textContent=valid?percent(paid/before-1)+' vs reference':''
      return valid?paid:NaN
    })
    const difference=+(payments[0]-payments[1]).toFixed(precision)
    const summary=get('.difference')
    if(!Number.isFinite(difference)) summary.textContent='Use a positive budget and rates. Fees must be between zero and the budget.'
    else if(!difference) summary.textContent='Both offers deliver the same amount.'
    else {
      offers[difference>0?0:1].classList.add('best')
      summary.textContent=`Offer ${difference>0?'A':'B'} delivers ${money(Math.abs(difference))} more for the same budget.`
    }
  }

  function examples() {
    offers.forEach((offer,i)=>{
      offer.querySelector('.receives').textContent='Receives '+to
      offer.querySelector('.rate-label').textContent='Rate in '+to
      offer.querySelector('.fee-label').textContent='Fee in '+from
      offer.querySelector('.rate').value=+(reference*(i ? .996 : .982)).toPrecision(6)
      offer.querySelector('.fee').value=i?+(6*result.data[from].rate).toFixed(2):0
    })
    compare()
  }

  function showPairs() {
    const selected=favourites.includes(from+'-'+to)
    save.textContent=selected?'★ Remove pair':'☆ Save pair'
    get('.pairs').replaceChildren(...favourites.map(pair=>{
      const b=document.createElement('button')
      const [a,bCode]=pair.split('-')
      b.textContent=a+' → '+bCode
      b.setAttribute('aria-pressed',a===from && bCode===to)
      b.onclick=()=>{if(pair!==from+'-'+to) change(a,bCode)}
      return b
    }))
  }

  save.onclick=()=>{
    const pair=from+'-'+to
    favourites=favourites.includes(pair)?favourites.filter(p=>p!==pair):[pair,...favourites]
    write(pairKey,favourites)
    showPairs()
  }

  async function history() {
    const run=++historyVersion
    if(!get('.past').open) return
    get('.price-plot').hidden=true
    const state=get('.history-state')
    status(state,'Loading daily exchange rates…')
    try {
      const past=await series([from,to])
      if(run!==historyVersion) return
      status(state,past.state==='old'?'Using saved history. Check the dates.':'','warning')
      get('.price-plot').hidden=false
      chart(past.data,row=>row[to]/row[from],to+' per '+from,digits(reference))
    } catch {
      if(run===historyVersion) status(state,'History unavailable. Reopen this section to try again later.','error')
    }
  }

  function change(a,b,reset=true) {
    from=pay.value=a
    to=receive.value=b
    const left=result.data[from],right=result.data[to]
    reference=right.rate/left.rate
    precision=new Intl.NumberFormat('en',{style:'currency',currency:to}).resolvedOptions().maximumFractionDigits
    reportRates(get,result,left.date<right.date?left.date:right.date)
    if(left.date!==right.date) get('.market-status').textContent+=` (${from} ${left.date}, ${to} ${right.date})`
    get('.exchange-rate').textContent=`1 ${from} = ${number(reference,digits(reference))} ${to}`
    showPairs()
    if(reset) examples()
    else compare()
    history()
  }

  async function load() {
    const run=++version
    status(get('.market-status'),'Checking exchange rates…')
    get('.retry').hidden=true
    try {
      const next=await latest()
      if(run!==version) return
      const codes=currencies(next.data)
      if(codes.length<2) throw new Error('No currency pair')
      const a=codes.includes(from)?from:codes[0]
      const b=codes.includes(to) && to!==a?to:codes.find(c=>c!==a)
      const stored=read(pairKey)
      favourites=Array.isArray(stored)?stored.filter(pair=>typeof pair==='string' && /^[A-Z]{3}-[A-Z]{3}$/.test(pair)
        && pair.split('-').every(c=>codes.includes(c))):[]
      const reset=!result || from!==a || to!==b
      result=next
      populate(pay,result.data,a)
      populate(receive,result.data,b)
      get('.converter').hidden=false
      change(a,b,reset)
    } catch {
      if(run===version) {
        get('.converter').hidden=true
        unavailable(get)
      }
    }
  }

  pay.onchange=()=>change(pay.value,pay.value===to?from:to)
  receive.onchange=()=>change(receive.value===from?to:from,receive.value)
  get('.swap').onclick=()=>change(to,from)
  get('.past').ontoggle=history
  get('.examples').onclick=examples
  get('.offers').oninput=budget.oninput=compare
  get('.retry').onclick=load
  load()
  return {refresh:load,cancel(){version++;historyVersion++}}
}
