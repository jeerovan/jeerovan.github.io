import {read,write,hour} from './cache.mjs'
import {cities,validCity,forecast,localTime,fresh} from './forecast.mjs'
import {template,week,showHours,windMenu} from './weather-view.js'
import {panel,status,date} from './view.js'

export function weather(root) {
  const get=panel(root,'weather',template)
  const form=get('form'),search=get('input'),lookup=get('.lookup-status'),matches=get('.matches')
  const check=get('.forecast-place button'),view=get('.forecast'),info=get('.forecast-state')
  const saved=read('places')
  let recent=Array.isArray(saved)?saved.filter(validCity).slice(0,5):[]
  let place=recent[0],result,day=0,version=0,searching,timer

  function choices(container,list) {
    container.replaceChildren(...list.map(city=>{
      const button=document.createElement('button')
      button.textContent=city.label
      button.onclick=()=>{
        clearLookup()
        search.value=''
        day=0
        select(city)
      }
      return button
    }))
  }

  function clearLookup() {
    searching?.abort()
    searching=null
    status(lookup,'')
    matches.replaceChildren()
    form.querySelector('button').disabled=false
  }

  search.oninput=clearLookup
  form.onsubmit=async e=>{
    e.preventDefault()
    clearLookup()
    const value=search.value.trim()
    if(value.length<2) return status(lookup,'Enter at least two characters.','error')
    const controller=new AbortController()
    searching=controller
    const timeout=setTimeout(()=>controller.abort(),15000)
    form.querySelector('button').disabled=true
    status(lookup,'Finding places…')
    try {
      const list=await cities(value,controller.signal)
      if(searching!==controller) return
      choices(matches,list)
      status(lookup,list.length?'Choose a location':'No matches. Try a nearby city or check the spelling.')
    } catch {
      if(searching===controller) status(lookup,'Could not search for places. Please try again later.','error')
    } finally {
      clearTimeout(timeout)
      if(searching===controller) {
        searching=null
        form.querySelector('button').disabled=false
      }
    }
  }

  function render() {
    if(!result) return
    const {at,data,state}=result,now=Date.now()
    if(now<at || now-at>=6*hour) {
      view.hidden=true
      status(info,'Forecast expired. Select Check forecast to update.','warning')
      return
    }
    const active=state!=='old' && fresh(data,at,now)
    const stamp=localTime(data.zone,at)
    const label=active?state==='new'?'Downloaded':'Saved forecast from':
      state==='old'?'Refresh failed. Outdated forecast from':'Update needed. Outdated forecast from'
    status(info,label+' '+date(stamp.slice(0,10))+' at '+stamp.slice(-5)+' local time.',active?'':'warning')
    showHours(get,data,day,active,now)
  }

  function renderWeek() {
    week(get,result.data.rows,day,i=>{
      day=i
      get('.hourly').scrollTop=0
      render()
    })
    render()
  }

  async function select(city) {
    const run=++version
    const previous=result?.data.rows[day*24][0]
    place=city
    result=null
    view.hidden=true
    get('.forecast-place').hidden=false
    get('h2').textContent=city.label
    check.disabled=true
    status(info,'Checking forecast…')
    try {
      const next=await forecast(city)
      if(run!==version) return
      result=next
      recent=[city,...recent.filter(p=>p.lat!==city.lat || p.lon!==city.lon)].slice(0,5)
      write('places',recent)
      choices(get('.places'),recent.slice(1))
      if(previous!==result.data.rows[day*24][0]) day=0
      view.hidden=false
      renderWeek()
    } catch {
      if(run===version) {
        choices(get('.places'),recent)
        status(info,'No recent forecast available. Check your connection and try again later.','error')
      }
    } finally {
      if(run===version) check.disabled=false
    }
  }

  check.onclick=()=>select(place)
  for(const control of view.querySelectorAll('select')) control.onchange=render
  get('.units').onchange=()=>{
    windMenu(get)
    renderWeek()
  }
  windMenu(get)

  function refresh() {
    if(place) select(place)
    // Expire old recommendations even if the page stays open. No polling.
    timer=setInterval(render,60000)
    document.addEventListener('visibilitychange',render)
  }
  function cancel() {
    version++
    clearLookup()
    clearInterval(timer)
    document.removeEventListener('visibilitychange',render)
  }
  refresh()
  return {refresh,cancel}
}
