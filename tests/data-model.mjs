import assert from 'node:assert/strict'
import {daily,metalPrice,payout} from '../assets/js/data/rates.mjs'
import {localWeek,dayHours,firstWindow,forecast,fresh} from '../assets/js/data/forecast.mjs'
import {hour,read,write} from '../assets/js/data/cache.mjs'

const usd=(quote,rate,date='2026-12-22')=>({base:'USD',quote,rate,date})
const rows=daily([usd('INR',80),usd('XAU',.0005),usd('XAG',.04),
  usd('XAG',.03,'2026-12-21'),usd('USD',0)],['XAG','INR','XAU'])
assert.equal(rows.length,1,'Only join rates from the same date')
assert.equal(metalPrice(rows[0],'XAU','USD',31.1034768,24),2000)
assert.equal(metalPrice(rows[0],'XAU','INR',31.1034768,18),120000)
assert.equal(metalPrice(rows[0],'XAG','USD',31.1034768,18),25)
assert.equal(payout(1000,6,80.125,2),79644.25)
assert.equal(payout(1.15,.15,1.005,2),1.01)
assert.equal(payout(10,0,150.42,0),1504)
assert(Number.isNaN(payout(100,101,1,2)))
assert(Number.isNaN(payout(0,0,1,2)))
assert(Number.isNaN(payout(100,-1,1,2)))
console.log('Same-date rates, units, karats and payouts passed')

// Just after midnight in Bengaluru, the provider can still include the previous day.
const start=Date.parse('2026-12-21T00:00:00Z'),at=Date.parse('2026-12-21T18:32:00Z')
const values=fn=>Array.from({length:216},(_,i)=>fn(i))
const hourly={
  time:values(i=>new Date(start+i*hour).toISOString().slice(0,16)),
  temperature_2m:values(()=>25),wind_speed_10m:values(()=>15),
  precipitation_probability:values(()=>20),precipitation:values(()=>0.1)
}
hourly.precipitation_probability[31]=70
hourly.precipitation[31]=2
hourly.wind_speed_10m[31]=35
hourly.temperature_2m[33]=null
const source={timezone:'Asia/Kolkata',hourly}
const data=localWeek(source,at)
assert.equal(data.rows.length,169)
assert.equal(data.rows[0][0],'2026-12-22T00:00')
assert.equal(data.rows.at(-1)[0],'2026-12-29T00:00')
assert(fresh(data,at,at+hour-1))
assert(!fresh(data,at,at+hour))
assert(!fresh(data,at+23.9*hour,at+24*hour),'Local midnight expires the previous day')
const limits={chance:30,wind:20}
const morning=dayHours(data.rows,0,'2026-12-22T00:02',limits)
assert.equal(morning[6].chance,70,'06:00–07:00 must use the precipitation ending at 07:00')
assert.equal(morning[6].mm,2)
assert.equal(morning[6].wind,15)
assert.equal(morning[9].complete,false)
assert.equal(firstWindow(morning),10)
assert.equal(firstWindow(dayHours(data.rows,0,'2026-12-22T19:03',limits)),-1)
assert.equal(firstWindow(dayHours(data.rows,1,'2026-12-22T19:03',null)),-1)
assert.equal(dayHours(data.rows,6,'2026-12-22T19:03',limits)[23].mm,0.1)
console.log('Local midnight, forecast slots, incomplete hours and outdoor windows passed')

const city={lat:12.97,lon:77.59}
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:()=>JSON.stringify('older'),setItem(){throw new Error('Quota exceeded')}
},configurable:true})
write('test-key','newer')
assert.equal(read('test-key'),'newer')
Object.defineProperty(globalThis,'localStorage',{get(){throw new Error('Storage blocked')},configurable:true})
const originalFetch=globalThis.fetch,originalNow=Date.now
let now=at,count=0,code=200
Date.now=()=>now
globalThis.fetch=async()=>{
  count++
  return Response.json(source,{status:code})
}
try {
  await Promise.all(Array.from({length:8},()=>forecast(city)))
  assert.equal((await forecast(city)).state,'saved')
  assert.equal(count,1)
  now+=hour
  code=429
  assert.equal((await forecast(city)).state,'old')
  now+=hour-1
  assert.equal((await forecast(city)).state,'old')
  assert.equal(count,2,'Respect rate limiting')
  now+=1
  code=503
  assert.equal((await forecast(city)).state,'old')
  assert.equal(count,3)
  now+=4*hour
  await assert.rejects(forecast(city))
  assert.equal(count,4)
  await assert.rejects(forecast(city))
  assert.equal(count,4)
} finally {
  Date.now=originalNow
  globalThis.fetch=originalFetch
}
console.log('Request sharing, storage fallback, six-hour cutoff and retry delays passed')
