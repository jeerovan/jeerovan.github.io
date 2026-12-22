import {currencies} from './rates.mjs'
import {date,status} from './view.js'

export const marketInfo=`<div class="data-row data-source">
  <span class="market-status" role="status"></span><button class="retry" hidden>Try again</button>
  <a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Frankfurter ↗</a>
</div>`

export function reportRates(get,result,iso) {
  const old=result.state==='old'
  status(get('.market-status'),(old?'Offline or unavailable · saved rates':result.state==='saved'?'Saved daily rates':'Daily reference rates')+' · '+date(iso),old?'warning':'')
  get('.retry').hidden=!old
}

export function unavailable(get) {
  status(get('.market-status'),'Could not load rates. Check your connection and try again later.','error')
  get('.retry').hidden=false
}

export function populate(select,rates,value) {
  const names=new Intl.DisplayNames(['en'],{type:'currency'})
  select.replaceChildren(...currencies(rates).map(code=>new Option(code+' · '+names.of(code),code)))
  select.value=value
}
