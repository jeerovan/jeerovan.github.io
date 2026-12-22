import {cached,hour,request} from './cache.mjs'

const fields=['temperature_2m','precipitation_probability','precipitation','wind_speed_10m']
const geocoding='https://geocoding-api.open-meteo.com/v1/search'
const api='https://api.open-meteo.com/v1/forecast'
const queries=new Map()

export function validCity(city) {
  return typeof city?.label==='string' && city.label.length>0 && city.label.length<300 &&
    Number.isFinite(city.lat) && Math.abs(city.lat)<=90 &&
    Number.isFinite(city.lon) && Math.abs(city.lon)<=180
}

export async function cities(text,signal) {
  const key=text.trim().toLowerCase()
  if(queries.has(key)) return queries.get(key)
  const params=new URLSearchParams({name:text.trim(),count:8,language:'en'})
  const {results=[]}=await request(geocoding+'?'+params,signal)
  const choices=results.map(r=>({
    label:[...new Set([r.name,r.admin1,r.country].filter(Boolean))].join(', '),
    lat:r.latitude,lon:r.longitude
  })).filter(validCity)
  if(queries.size>=20) queries.delete(queries.keys().next().value)
  queries.set(key,choices)
  return choices
}

export function localTime(zone,at) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(at)
  const value=name=>parts.find(p=>p.type===name).value
  return value('year')+'-'+value('month')+'-'+value('day')+'T'+value('hour')+':'+value('minute')
}

function validForecast(data) {
  try {
    if(typeof data?.zone!=='string'||data.zone.length<2||!Array.isArray(data.rows)||data.rows.length!==169) return false
    localTime(data.zone,0)
    const start=Date.parse(data.rows[0][0]+'Z')
    return data.rows.every((row,i)=>{
      const [time,,prob,mm,wind]=row
      return typeof time==='string' && time===new Date(start+i*hour).toISOString().slice(0,16) &&
        row.length===5 && row.slice(1).every(v=>v===null||Number.isFinite(v)) &&
        (prob===null||prob>=0 && prob<=100) && (mm===null||mm>=0) && (wind===null||wind>=0)
    }) && data.rows.some(row=>row.slice(1).every(Number.isFinite))
  } catch {return false}
}

export function fresh(data,at,now) {
  return now>=at && now-at<hour && data.rows[0][0]===localTime(data.zone,now).slice(0,10)+'T00:00'
}

export function localWeek({timezone,hourly},now) {
  // At midnight (especially in half-hour zones) the response can start
  // on yesterday's date. Never label the first API row as today by position.
  const midnight=localTime(timezone,now).slice(0,10)+'T00:00'
  const start=hourly.time.indexOf(midnight)
  if(start<0) throw new Error('Missing local day')
  const rows=hourly.time.slice(start,start+169).map((t,i)=>[t,...fields.map(f=>hourly[f][start+i])])
  return {zone:timezone,rows}
}

export function forecast(city) {
  const latitude=city.lat.toFixed(2),longitude=city.lon.toFixed(2)
  return cached('forecast.'+latitude+','+longitude,{
    async load(signal) {
      // Precipitation is reported for the preceding hour. We need the following
      // midnight as well to display the last day's 23:00–00:00 interval.
      // Allow one extra day if the provider hasn't rolled over yet.
      const params=new URLSearchParams({latitude,longitude,timezone:'auto',forecast_days:9,hourly:fields.join(',')})
      return localWeek(await request(api+'?'+params,signal),Date.now())
    },
    valid:validForecast,fresh,maxAge:6*hour,retryDelay:300000
  })
}

export function dayHours(rows,day,clock,limits) {
  return rows.slice(day*24,day*24+24).map(([time,temp,,,wind],i)=>{
    const [,,chance,mm]=rows[day*24+i+1]
    const past=time<=clock
    const complete=[temp,wind,chance,mm].every(Number.isFinite)
    const fits=!!limits && !past && complete && chance<=limits.chance && wind<=limits.wind
    return {time,temp,wind,chance,mm,past,complete,fits}
  })
}

export function firstWindow(hours) {
  return hours.findIndex((row,i)=>i>=6 && i<=19 && row.fits && hours[i+1].fits)
}
