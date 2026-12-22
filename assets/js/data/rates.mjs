import {cached,hour,request} from './cache.mjs'

export const day=24*hour
const api='https://api.frankfurter.dev/v2/rates?base=USD'
const iso=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
const positive=n=>Number.isFinite(n) && n>0
const code=s=>/^[A-Z]{3}$/.test(s)
const major=['USD','INR','EUR','GBP','AED','AUD','CAD','JPY','CHF','CNY','SGD']
const supported=new Set(Intl.supportedValuesOf?.('currency') || major)

export function currencies(rates) {
  const others=Object.keys(rates).filter(s=>supported.has(s) && !major.includes(s)).sort()
  return [...major.filter(s=>rates[s]),...others]
}

export function latest() {
  return cached('rates',{
    async load(signal) {
      const entries=await request(api,signal)
      const rates={}
      for(const {date,quote,rate,base} of entries) {
        if(base==='USD' && code(quote) && iso(date) && positive(rate)) rates[quote]={date,rate}
      }
      return rates
    },
    valid:data=>data?.USD?.rate===1 && Object.keys(data).length>1 &&
      Object.entries(data).every(([k,v])=>code(k) && iso(v?.date) && positive(v.rate)),
    fresh:(_,at,now)=>now-at<hour,maxAge:30*day
  })
}

// Only join quotes from the same trading day. USD itself is always one.
export function daily(entries,codes) {
  const rows=new Map()
  for(const {quote,rate,date,base} of entries) {
    if(base!=='USD'||!codes.includes(quote)||!iso(date)||!positive(rate)) continue
    if(!rows.has(date)) rows.set(date,{date,USD:1})
    if(quote!=='USD') rows.get(date)[quote]=rate
  }
  return [...rows.values()].filter(r=>codes.every(c=>positive(r[c]))).sort((a,b)=>a.date.localeCompare(b.date))
}

export function series(codes) {
  const quotes=codes.filter(c=>c!=='USD').sort()
  return cached('history.'+quotes.join('.'),{
    async load(signal) {
      const from=new Date(Date.now()-375*day).toISOString().slice(0,10)
      return daily(await request(api+'&quotes='+quotes.join(',')+'&from='+from,signal),codes)
    },
    valid:rows=>Array.isArray(rows) && rows.length>1 && rows.length<=400 &&
      rows.every(r=>iso(r?.date) && codes.every(c=>positive(r[c]))),
    fresh:(_,at,now)=>now-at<hour,maxAge:30*day
  })
}

export function metalPrice(row,metal,currency,grams,karat) {
  return row[currency]/row[metal]*grams/31.1034768*(metal==='XAU'?karat/24:1)
}

export function payout(amount,fee,rate,decimals) {
  if(!(amount>0 && fee>=0 && fee<=amount && rate>0)) return NaN
  // Suppress binary float noise before rounding at the recipient’s minor unit.
  const value=+((amount-fee)*rate).toPrecision(15)
  return +value.toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:decimals})
}
