import {read,write} from '../data/cache.mjs'
import {operation,catalog} from '../data/browse.mjs'
import {panel,status} from '../data/view.js'
import {worldMap} from '../radio/map.js'
import {query,sighting,picture,distribution} from './model.mjs'
import {template,options,chart,card} from './view.js'

const getJSON=catalog(14,3600000)
const taxa='https://api.inaturalist.org/v2/taxa/'
async function commonNames(rows,signal) {
  const ids=[...new Set(rows.map(r=>r.taxon).filter(id=>/^\d+$/.test(id)))]
  if(!ids.length) return
  const data=await getJSON(taxa+ids.join(',')+'?fields=id,name,preferred_common_name',signal)
  const lookup=new Map(data.results.map(t=>[String(t.id),t.preferred_common_name]))
  for(const item of rows) item.name=lookup.get(item.taxon)||item.name
}
export function wildlife(root) {
  root.classList.add('wildlife')
  const get=panel(root,'wildlife',template)
  options(get)
  const message=get('.wild-state'),grid=get('.wild-grid'),place=get('.wild-country'),more=get('.wild-more')
  const job=operation(),profiles=new Set(),stored=read('wild-checklist')
  let saved=Array.isArray(stored)?stored.filter(s=>s&&picture(s)&&Number.isFinite(s.key)):[]
  let guide=[],shown=[],mode='explore',draw,filters={},offset=0,near,pending=false
  const has=s=>saved.some(x=>x.key===s.key)
  function toggle(item) {
    saved=has(item)?saved.filter(x=>x.key!==item.key):[item,...saved]
    write('wild-checklist',saved)
    if(mode==='saved') checklist()
    return has(item)
  }
  function clearProfiles() {
    for(const task of profiles) task.stop()
    profiles.clear()
  }
  async function profile(item,box) {
    if(box.childElementCount||box.getAttribute('aria-busy')==='true') return
    const task=operation(),signal=task.start()
    profiles.add(task)
    box.textContent='Finding seasonal patterns…'
    box.setAttribute('aria-busy','true')
    try {
      const data=await getJSON(query({key:item.key}),signal)
      signal.throwIfAborted()
      chart(box,distribution(data))
    } catch {box.textContent='Profile unavailable. Reopen to retry.'}
    finally {box.removeAttribute('aria-busy');task.stop();profiles.delete(task)}
  }
  function display(items,text,kind='',next=false) {
    clearProfiles()
    shown=items
    grid.replaceChildren(...items.map(s=>card(s,has(s),toggle,profile)))
    draw?.(place.value,items)
    status(message,text,kind)
    more.hidden=!next
  }
  function change(next) {
    job.stop()
    pending=false
    mode=next
    get('.wild-filters').hidden=mode!=='explore'
    for(const button of root.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed',button.dataset.mode===mode)
  }
  function checklist() {
    change('saved')
    display(saved,saved.length?saved.length+' species on your checklist.':'Select Mark as seen to add a species here.')
  }
  function featured() {
    change('guide')
    display(guide,'Field guide · photos available without a live connection to GBIF.')
  }
  function explore() {
    change('explore')
    get('form').reset()
    near=null
    display(guide,'Featured sightings · search the live catalog or select a country.')
  }
  async function search(append=false) {
    const signal=job.start()
    pending=true
    const date=get('.wild-month').value
    if(!append) {
      filters={code:place.value,near,name:get('input').value.trim(),group:get('.wild-group').value,
        recent:date==='recent',month:date==='recent'?'':date}
      offset=0
    }
    more.hidden=true
    status(message,'Finding photo observations…')
    try {
      const args={...filters,offset}
      if(args.name) {
        try {
          const data=await getJSON(taxa+'autocomplete?fields=id,name,preferred_common_name&q='+encodeURIComponent(args.name),signal)
          args.scientific=data.results.find(t=>[t.name,t.preferred_common_name].some(n=>n?.toLowerCase()===args.name.toLowerCase()))?.name
        } catch {signal.throwIfAborted()}
      }
      const result=await getJSON(query(args),signal)
      signal.throwIfAborted()
      pending=false
      const list=append?shown.slice():[]
      const keys=new Set(list.map(s=>s.key))
      const added=[]
      for(const row of result.results) {
        const item=sighting(row)
        if(!item||keys.has(item.key)) continue
        keys.add(item.key)
        added.push(item)
      }
      offset+=result.results.length
      const next=!result.endOfRecords&&offset<result.count&&offset<99950
      const items=list.concat(added)
      const note=items.length?items.length+' species shown · '+result.count.toLocaleString('en')+' matching records':
        next?'No reusable photos on this page. Load more sightings.':'No matching sightings. Try a wider search.'
      display(items,(near?'Near you · ':'')+note,'',next)
      try {
        await commonNames(added,signal)
        if(!signal.aborted) {
          added.forEach((s,i)=>{
            const node=grid.children[list.length+i]
            node.querySelector('h3').textContent=s.name
            if(s.name!==s.species) node.querySelector('i').textContent=s.species
          })
          draw?.(place.value,items)
        }
      } catch { /* Scientific names remain available without iNaturalist. */ }
    } catch {
      if(signal.aborted&&signal.reason!=='timeout') return
      pending=false
      display(append?shown:guide,append?'GBIF is unavailable. Retry loading more sightings.':'GBIF is unavailable. Showing the field guide.','error',append)
    }
  }
  function choose(code) {
    near=null
    place.value=code
    search()
  }
  get('.near').onclick=()=>{
    if(!navigator.geolocation) return status(message,'Location unavailable. Choose a country.','error')
    const signal=job.start(60000)
    pending=true
    signal.addEventListener('abort',()=>{
      if(signal.reason==='timeout') status(message,'Location timed out. Choose a country.','error')
    },{once:true})
    status(message,'Waiting for location permission…')
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(signal.aborted) return
      near={lat:coords.latitude,lon:coords.longitude}
      place.value=''
      search()
    },()=>{
      if(signal.aborted) return
      pending=false
      job.stop()
      status(message,'Location unavailable. Choose a country.','error')
    },{timeout:10000,maximumAge:300000})
  }
  place.onchange=()=>choose(place.value)
  get('form').onsubmit=e=>{e.preventDefault();search()}
  more.onclick=()=>search(true)
  get('[data-mode=saved]').onclick=checklist
  get('[data-mode=guide]').onclick=featured
  get('[data-mode=explore]').onclick=explore
  worldMap(get,choose,id=>grid.children[shown.findIndex(s=>s.id===id)]?.focus()).then(fn=>{
    draw=fn
    draw(place.value,shown)
  }).catch(()=>{get('.map-box').hidden=true})
  explore()
  fetch(new URL('./guide.json',import.meta.url)).then(r=>r.json()).then(rows=>{
    guide=rows
    if(mode==='guide') featured()
    else if(mode==='explore'&&!shown.length&&!Object.keys(filters).length) display(guide,message.textContent)
  }).catch(()=>status(message,'Field guide unavailable. Try a live search.','error'))
  return {refresh(){if(pending) explore()},cancel(){job.stop();clearProfiles()}}
}
