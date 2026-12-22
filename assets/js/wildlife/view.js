import {mapMarkup} from '../radio/map.js'
import {country} from '../radio/directory.mjs'
import {external} from '../data/browse.mjs'
import {groups,picture} from './model.mjs'

const months=Array.from({length:12},(_,i)=>new Date(2020,i,1).toLocaleString('en',{month:'short'}))
export const template=`
<link rel="stylesheet" href="/assets/css/radio.css">
<link rel="stylesheet" href="/assets/css/wildlife.css">
<div class="wild-tabs row"><button data-mode="explore">Explore</button><button data-mode="guide">Field guide</button>
  <button data-mode="saved">My checklist</button></div>
<div class="wild-filters">
  <div class="radio">${mapMarkup}</div>
  <form>
    <div class="row"><select class="wild-country" aria-label="Country"><option value="">Worldwide</option></select>
      <button type="button" class="near">Near me</button></div>
    <div class="wild-options">
      <select class="wild-group" aria-label="Group"><option value="">All groups</option></select>
      <select class="wild-month" aria-label="Observation date"><option value="">All dates</option><option value="recent">Last 90 days</option></select>
    </div>
    <div class="row"><input type="search" aria-label="Species" maxlength="80" placeholder="Species, e.g. tiger"><button class="primary">Search</button></div>
  </form>
  <small>Near me uses an approximate area. Pins are rounded to whole degrees.</small>
</div>
<p class="wild-state" role="status"></p>
<div class="wild-grid"></div>
<button hidden class="wild-more">Load more sightings</button>
<p><small>Research-grade observations from <a href="https://www.gbif.org/dataset/50c9509d-22c7-4a22-a47d-8c48425ef4a7" target="_blank" rel="noreferrer">iNaturalist via GBIF</a>.
Map by <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>.
Sightings can take time to appear.</small></p>`

export function options(get) {
  const list=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'})
  const codes=[]
  for(let i=0;i<676;i++) {
    const code=String.fromCharCode(65+Math.floor(i/26),65+i%26)
    if(list.of(code)&&!['ZZ','XA','XB','EU','UN','EZ'].includes(code)) codes.push(code)
  }
  for(const code of codes.sort((a,b)=>country(a).localeCompare(country(b)))) get('.wild-country').add(new Option(country(code),code))
  for(const name of Object.keys(groups)) get('.wild-group').add(new Option(name,name))
  months.forEach((m,i)=>get('.wild-month').add(new Option(m,i+1)))
}
export function chart(box,data) {
  const scale=Math.max(...data.months,1)
  const title=document.createElement('p'),bars=document.createElement('div')
  title.textContent=data.count.toLocaleString('en')+' photo observations worldwide · all years'
  bars.className='season'
  data.months.forEach((n,i)=>{
    const b=document.createElement('span')
    b.style.setProperty('--level',(100*n/scale)+'%')
    b.textContent=months[i]
    b.title=months[i]+' · '+n.toLocaleString('en')
    b.setAttribute('aria-label',b.title)
    bars.append(b)
  })
  const places=document.createElement('p')
  places.textContent=data.countries.map(c=>country(c.name)+' '+c.count.toLocaleString('en')).join(' · ')
  box.replaceChildren(title,bars,places,'Reports reflect observation effort and seasonality. They do not measure population size.')
}
export function card(item,selected,toggle,show) {
  const node=document.createElement('article')
  node.className='wild-card'
  node.tabIndex=-1
  node.innerHTML=`<div class="wild-picture"><img loading="lazy" referrerpolicy="no-referrer"></div>
    <div class="wild-body"><small class="photo-credit"></small>
    <h3></h3><i></i><p></p><button class="mark-seen"></button>
    <details><summary>Species profile</summary><div></div></details></div>`
  const el=s=>node.querySelector(s),img=el('img')
  img.alt=item.name
  img.onerror=()=>el('.wild-picture').replaceChildren('Photo unavailable')
  img.src=picture(item)
  el('h3').textContent=item.name
  el('i').textContent=item.species===item.name?item.group:item.species
  el('p').textContent=[country(item.code),item.date].filter(Boolean).join(' · ')
  const rights=item.license==='CC0'?'publicdomain/zero/1.0/':'licenses/by/4.0/'
  el('.photo-credit').append(external('https://www.inaturalist.org/photos/'+item.photo,item.author),' · ',
    external('https://creativecommons.org/'+rights,item.license),' · ',external('https://www.gbif.org/occurrence/'+item.id,'Record'))
  const button=el('button')
  function mark(value) {
    button.setAttribute('aria-pressed',value)
    button.textContent=value?'✓ Seen':'Mark as seen'
  }
  mark(selected)
  button.onclick=()=>mark(toggle(item))
  const details=el('details')
  details.ontoggle=()=>{if(details.open) show(item,el('details div'))}
  return node
}
