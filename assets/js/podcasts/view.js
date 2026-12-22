import {featured,markets} from './shows.js'
import {country} from '../radio/directory.mjs'

export const template=`
<link rel="stylesheet" href="/assets/css/podcasts.css">
<article class="pod-player" hidden>
  <small></small><h3></h3>
  <audio preload="metadata" controls></audio>
  <div class="row">
    <button class="pod-back" aria-label="Back 15 seconds">−15 s</button>
    <button class="pod-ahead" aria-label="Forward 30 seconds">+30 s</button>
    <select class="pod-speed" aria-label="Playback speed">${[.75,1,1.25,1.5,1.75,2].map(s=>'<option value="'+s+'" '+(s===1?'selected':'')+'>'+s+'×</option>').join('')}</select>
    <button class="pod-done">Mark played</button>
  </div>
  <p role="status"></p>
</article>
<form class="pod-form">
  <label>Apple Podcasts storefront<select class="pod-country"></select></label>
  <div class="row"><input class="pod-query" type="search" placeholder="Show, topic or public RSS URL" aria-label="Show, topic or public RSS URL" maxlength="3000" required><button class="primary">Search</button></div>
</form>
<div class="pod-tabs row">
  <button data-tab="discover">Discover</button><button data-tab="following">Following</button>
  <button data-tab="history">Continue</button>
</div>
<p role="status" class="pod-state"></p>
<div class="pod-detail" hidden>
  <button class="pod-results" hidden>Back to results</button>
  <div class="data-row"><h2></h2><button class="follow"></button></div>
  <small class="show-info"></small>
  <div class="episode-filters">
    <input type="search" placeholder="Find an episode" aria-label="Find an episode" maxlength="100">
    <select class="pod-duration" aria-label="Episode length">
      <option value="">Any length</option><option value="short">Under 20 min</option><option value="medium">20–60 min</option><option value="long">Over an hour</option>
    </select>
  </div>
</div>
<div class="pod-episodes"></div><button class="pod-more" hidden>More episodes</button>
<div class="pod-directory">
  <h2 class="pod-title"></h2>
  <div class="pod-filters"><select aria-label="Language"><option value="">All languages</option></select>
    <select aria-label="Category"><option value="">All categories</option></select></div>
  <div class="pod-shows"></div>
</div>
<details class="pod-tools"><summary>Subscriptions and listening history</summary>
  <p>Save your subscriptions to an OPML file or import up to 80 public feeds. Followed shows keep a short episode list on this device. Audio streams directly from publishers.</p>
  <div class="row"><button class="pod-export">Export OPML</button><button class="pod-import">Import OPML</button>
    <input hidden type="file" accept=".opml,.xml"><button class="pod-clear">Clear history</button></div>
  <p class="pod-feedback" role="status"></p>
</details>
<small>Discovery by <a target="_blank" rel="noreferrer" href="https://podcasts.apple.com/">Apple Podcasts</a>.
A storefront selects a regional catalog. Use public RSS feeds only. Episodes belong to their publishers.</small>`

export function options(get) {
  const region=get('.pod-country')
  for(const code of [...markets].sort((a,b)=>country(a.toUpperCase()).localeCompare(country(b.toUpperCase()))))
    region.add(new Option(country(code.toUpperCase()),code))
  region.value='in'
  for(const [i,field] of ['language','genre'].entries()) {
    const select=get('.pod-filters').querySelectorAll('select')[i]
    for(const name of [...new Set(featured.map(s=>s[field]))].sort()) select.add(new Option(name,name))
  }
}
export function showTiles(grid,rows,open) {
  const list=document.createDocumentFragment()
  for(const s of rows) {
    const button=document.createElement('button')
    button.innerHTML='<span></span><strong></strong><small></small>'
    button.firstChild.textContent=[s.language,s.genre].filter(Boolean).join(' · ')||'RSS'
    button.querySelector('strong').textContent=s.title
    button.lastChild.textContent=s.author||new URL(s.feed).hostname
    button.onclick=()=>open(s)
    list.append(button)
  }
  grid.replaceChildren(list)
}

export function episodeRow(ep,progress,play,showTitle) {
  const row=document.createElement('article')
  row.className='pod-episode'
  const control=document.createElement('button')
  control.textContent=progress?.finished?'Replay':progress?.seconds?'Resume':'Play'
  control.onclick=play
  const info=document.createElement('div'),name=document.createElement('strong'),small=document.createElement('small')
  name.textContent=ep.title
  small.textContent=[showTitle,ep.date,ep.length?Math.ceil(ep.length/60)+' min':'',
    progress?.finished?'Played':progress?.seconds?Math.floor(progress.seconds/60)+':'+String(progress.seconds%60).padStart(2,'0')+' played':''].filter(Boolean).join(' · ')
  info.append(name,small)
  if(ep.about) {
    const detail=document.createElement('details')
    detail.innerHTML='<summary>Description</summary><p></p>'
    detail.lastChild.textContent=ep.about
    info.append(detail)
  }
  row.append(info,control)
  return row
}
