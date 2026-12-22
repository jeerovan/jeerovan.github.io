import {read,write} from '../data/cache.mjs'
import {panel,status} from '../data/view.js'
import {country,countries,stations,validStation} from './directory.mjs'
import {worldMap} from './map.js'
import {player} from './player.js'
import {template,renderStations,markFavourite} from './view.js'

function restore(key) {
  const list=read(key)
  return Array.isArray(list)?list.filter(validStation):[]
}

export function worldRadio(root) {
  root.classList.add('radio')
  const get=panel(root,'radio',template)
  const form=get('form'),select=get('select[name=countrycode]'),state=get('.radio-state')
  const list=get('.station-list'),more=get('.more-radio'),retry=get('.radio-retry')
  const hls=!!new Audio().canPlayType('application/vnd.apple.mpegurl')
  const saved=restore('radio-saved')
  let recent=restore('radio-recent'),items=[],shown=[],tab='explore',map,selected,playing=false
  let offset=0,hasMore=false,filters,search,regions,loaded=false
  const sound=player(get,mark,played)

  function mark(station=selected,active=playing) {
    selected=station
    playing=active
    for(const [i,row] of Array.from(list.children).entries()) {
      const current=active && shown[i].id===station?.id
      row.classList.toggle('tuned',current)
      row.querySelector('span').textContent=current?'❚❚':'▶'
      markFavourite(row.lastChild,shown[i],saved)
    }
    if(station) markFavourite(get('.save-playing'),station,saved)
  }

  function toggle(station) {
    const i=saved.findIndex(s=>s.id===station.id)
    if(i>=0) saved.splice(i,1)
    else saved.unshift(station)
    write('radio-saved',saved)
    if(tab==='saved') display()
    else mark()
  }

  function played(station) {
    recent=[station,...recent.filter(s=>s.id!==station.id)].slice(0,20)
    write('radio-recent',recent)
    if(tab==='recent') display()
  }

  function listen(station) {
    if(!station) return
    if(selected?.id===station.id && playing) get('.listen').click()
    else sound.start(station,shown.slice())
    get('.radio-player').scrollIntoView({block:'nearest'})
  }

  function display() {
    const explore=tab==='explore'
    shown=explore?items:tab==='saved'?saved:recent
    const where=filters?.countrycode?country(filters.countrycode):'Worldwide'
    get('.list-title h2').textContent=explore?where:tab==='saved'?'Favourites':'Recently played'
    get('.clear-recent').hidden=tab!=='recent'||!shown.length
    get('.random').disabled=!shown.length
    more.hidden=!explore||!hasMore
    retry.hidden=true
    status(state,shown.length?shown.length+(shown.length===1?' station':' stations')+(explore?' · ordered by popularity':''):
      explore?'No compatible stations found. Try fewer filters.':tab==='saved'?'Use the star to save a station.':'No recent stations.')
    renderStations(list,shown,listen,toggle)
    mark()
    if(explore) map?.(filters?.countrycode,items)
  }

  async function browse(append=false) {
    search?.abort()
    search=new AbortController()
    const controller=search
    const {signal}=controller
    if(!append) {
      offset=0
      items=[]
      hasMore=false
      filters=Object.fromEntries(new FormData(form))
      display()
    }
    more.hidden=retry.hidden=true
    status(state,'Finding stations…')
    const timer=setTimeout(()=>controller.abort('timeout'),16000)
    try {
      const result=await stations(filters,offset,signal)
      signal.throwIfAborted()
      const urls=new Set(items.map(s=>s.url))
      for(const s of result.items) {
        if(urls.has(s.url) || s.hls && !hls) continue
        urls.add(s.url)
        items.push(s)
      }
      offset+=100
      hasMore=result.more
      display()
    } catch {
      if(!signal.aborted || signal.reason==='timeout') {
        retry.hidden=false
        status(state,'Could not load the directory. Try again or open your favourites.','error')
      }
    } finally {
      clearTimeout(timer)
      if(search?.signal===signal) search=null
    }
  }
  function choose(code) {
    if(!Array.from(select.options).some(o=>o.value===code)) select.add(new Option(country(code),code))
    select.value=code
    form.elements.state.value=''
    browse()
  }
  async function loadCountries() {
    regions?.abort()
    regions=new AbortController()
    const controller=regions
    const {signal}=controller
    const timer=setTimeout(()=>controller.abort(),15000)
    try {
      const rows=await countries(signal)
      if(signal.aborted) return
      const current=select.value
      select.replaceChildren(new Option('Worldwide',''),...rows.map(row=>new Option(country(row.code),row.code)))
      if(current && !rows.some(r=>r.code===current)) select.add(new Option(country(current),current))
      select.value=current
      loaded=true
    } catch {
      // The map and station search are still useful if the country directory fails.
      if(!root.hidden) get('.map-hint').textContent='Select a country on the map'
    } finally {clearTimeout(timer)}
  }
  function switchTab(next) {
    if(tab===next) return
    search?.abort()
    tab=next
    for(const button of root.querySelectorAll('[data-list]')) button.setAttribute('aria-pressed',button.dataset.list===next)
    get('.radio-browse').hidden=tab!=='explore'
    if(tab==='explore'&&!items.length) browse()
    else display()
  }
  for(const button of root.querySelectorAll('[data-list]')) button.onclick=()=>switchTab(button.dataset.list)
  select.onchange=()=>choose(select.value)
  form.onsubmit=e=>{e.preventDefault();browse()}
  form.onreset=()=>queueMicrotask(()=>browse())
  more.onclick=()=>browse(true)
  retry.onclick=()=>{if(!loaded) loadCountries();browse(offset>0)}
  get('.save-playing').onclick=()=>toggle(selected)
  get('.clear-recent').onclick=()=>{recent=[];write('radio-recent',recent);display()}
  get('.random').onclick=()=>{
    const candidates=shown.filter(s=>s.id!==selected?.id)
    listen(candidates[Math.floor(Math.random()*candidates.length)]||shown[0])
  }
  worldMap(get,choose,id=>listen(items.find(s=>s.id===id))).then(draw=>{
    map=draw
    map(filters?.countrycode,items)
  }).catch(()=>{get('.map-box').hidden=true})

  function refresh() {
    if(!loaded) loadCountries()
    if(tab==='explore') browse()
    else display()
  }
  refresh()
  return {refresh,cancel(){search?.abort();regions?.abort();sound.cancel()}}
}
