import {date} from './view.js'
import {dayHours,firstWindow,localTime} from './forecast.mjs'

const clock=h=>String(h).padStart(2,'0')+':00'
const times=defaultHour=>Array.from({length:24},(_,i)=>
  `<option value="${i}" ${i===defaultHour?'selected':''}>${clock(i)}</option>`).join('')

export const template=`<form class="city-search">
    <label>City or postal code<input type="search" autocomplete="off" maxlength="90" required minlength="2" placeholder="e.g. Bengaluru"></label>
    <button type="submit" class="primary">Search</button>
  </form>
  <small class="search-info">Searches and chosen city coordinates go to Open-Meteo. This browser saves recent places and forecasts.</small>
  <p class="lookup-status" role="status"></p>
  <div class="matches"></div><div class="places"></div>
  <div class="data-row forecast-place" hidden><h2></h2><button>Check forecast</button></div>
  <p class="forecast-state" role="status"></p>
  <div class="forecast" hidden>
    <div class="week" role="group" aria-label="Forecast days"></div>
    <div class="data-row day-label"><strong></strong>
      <select class="units" aria-label="Weather units"><option value="metric">°C · km/h · mm</option><option value="imperial">°F · mph · in</option></select>
    </div>
    <div class="data-grid">
      <div><label>Leave at<select class="departure">${times(8)}</select></label><div class="tile outbound"></div></div>
      <div><label>Return at<select class="return">${times(18)}</select></label><div class="tile inbound"></div></div>
    </div>
    <h2>Outdoor planner</h2>
    <div class="data-grid limits">
      <label>Max rain or snow chance<select class="chance">${[0,10,20,30,40,50,60,70,80,90,100].map(n=>
        `<option value="${n}" ${n===30?'selected':''}>${n}%</option>`).join('')}</select></label>
      <label>Max wind<select class="wind"></select></label>
    </div>
    <p class="data-note suggestion" role="status"></p>
    <h2>Hourly forecast</h2>
    <small>✓ marks upcoming hours within your limits. Chance and amount refer to rain or snow during the hour. Wind and temperature are measured at its start.</small>
    <div class="data-scroll hourly" tabindex="0" aria-label="Weather by local hour"><table></table></div>
  </div>
  <small class="credit">Hourly forecasts adapted from <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> ·
    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> ·
    Places by <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a></small>`

function format(imperial) {
  const windUnit=imperial?'mph':'km/h',tempUnit=imperial?'°F':'°C',depthUnit=imperial?'in':'mm'
  const temp=n=>imperial?Math.round((n*1.8+32)*10)/10:n
  const wind=n=>imperial?Math.round(n/1.609344*10)/10:n
  const amount=n=>imperial?+(n/25.4).toFixed(3):n
  return {temp,wind,amount,windUnit,tempUnit,depthUnit}
}

export function windMenu(get) {
  const select=get('.wind'),prev=select.value||'20'
  const {wind,windUnit}=format(get('.units').value==='imperial')
  select.replaceChildren(...[5,10,15,20,25,30,40,50,60,80,100].map(n=>new Option(wind(n)+' '+windUnit,n)))
  select.value=prev
}

function trip(row,limits,f) {
  if(!row.complete) return 'Incomplete hourly forecast'
  const reasons=[]
  if(row.chance>limits.chance) reasons.push('Precipitation')
  if(row.wind>limits.wind) reasons.push('Wind')
  const verdict=!limits.active?'Outdated':row.past?'Started or past':row.fits?'✓ Fits limits':reasons.join(' and ')+' above limit'
  return `<strong>${f.temp(row.temp)} ${f.tempUnit}</strong>
    <div>${row.chance}% chance · ${f.amount(row.mm)} ${f.depthUnit}</div>
    <div>${f.wind(row.wind)} ${f.windUnit} wind</div><small>${verdict}</small>`
}

function table(hours,f) {
  const cell=(n,convert)=>Number.isFinite(n)?convert(n):'—'
  return `<thead><tr><th>Hour</th><th>${f.tempUnit}</th><th>Chance</th><th>${f.depthUnit}</th><th>${f.windUnit}</th></tr></thead>
    <tbody>${hours.map((r,i)=>`<tr class="${r.fits?'fits':''}">
      <td>${clock(i)}${r.fits?' ✓':''}</td><td>${cell(r.temp,f.temp)}</td>
      <td>${cell(r.chance,n=>n+'%')}<div class="prob"><i style="width:${r.chance??0}%"></i></div></td>
      <td>${cell(r.mm,f.amount)}</td><td>${cell(r.wind,f.wind)}</td></tr>`).join('')}</tbody>`
}

export function week(get,rows,selected,choose) {
  const {temp}=format(get('.units').value==='imperial')
  get('.week').replaceChildren(...Array.from({length:7},(_,i)=>{
    const iso=rows[i*24][0].slice(0,10)
    const b=document.createElement('button')
    const weekday=new Date(iso+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'})
    const temperatures=rows.slice(i*24,i*24+24).map(row=>row[1]).filter(Number.isFinite)
    const high=temperatures.length?Math.round(temp(Math.max(...temperatures)))+'°':'—'
    b.innerHTML=`${weekday}<b>${iso.slice(-2)}</b><span>${high}</span>`
    b.setAttribute('aria-label',weekday+' '+date(iso)+' · High '+high)
    b.setAttribute('aria-pressed',i===selected)
    b.onclick=()=>choose(i)
    return b
  }))
}

export function showHours(get,data,day,active,now) {
  const f=format(get('.units').value==='imperial')
  const limits={chance:+get('.chance').value,wind:+get('.wind').value,active}
  const hours=dayHours(data.rows,day,localTime(data.zone,now),active?limits:null)
  const iso=hours[0].time.slice(0,10)
  const start=firstWindow(hours)
  get('.day-label strong').textContent=date(iso)+' · '+data.zone.replaceAll('_',' ')
  for(const [i,b] of [...get('.week').children].entries()) b.setAttribute('aria-pressed',i===day)
  get('.outbound').innerHTML=trip(hours[+get('.departure').value],limits,f)
  get('.inbound').innerHTML=trip(hours[+get('.return').value],limits,f)
  get('.suggestion').textContent=!active?'Update the forecast before choosing a time.':
    start<0?'No upcoming two-hour match between 06:00 and 21:00. Try another day or adjust your limits.':
    `First two-hour match on ${date(iso,true)} · ${clock(start)}–${clock(start+2)}. Search hours 06:00–21:00.`
  get('.hourly table').innerHTML=table(hours,f)
}
