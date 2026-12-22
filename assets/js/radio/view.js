import {country} from './directory.mjs'

export const template=`<link rel="stylesheet" href="/assets/css/radio.css">
  <article class="radio-player" hidden>
    <div class="data-row">
      <span class="play-status" role="status"></span>
      <button class="save-playing" aria-label="Save station"></button>
    </div>
    <h2 class="now-name"></h2><div class="now-detail"></div>
    <canvas class="spectrum" width="560" height="64" aria-hidden="true" hidden></canvas>
    <div class="transport">
      <button class="previous" aria-label="Previous station">❮</button>
      <button class="listen">Play</button>
      <button class="next" aria-label="Next station">❯</button>
      <label>Volume<input class="radio-volume" type="range" min="0" max="1" step=".01" value=".75"></label>
    </div>
    <div class="data-row">
      <label>Sleep timer <select class="sleep"><option value="0">Off</option>
        ${[5,10,15,30,45,60,90,120].map(n=>`<option value="${n}">${n} min</option>`).join('')}</select></label>
      <span class="countdown"></span>
      <label class="skip-label"><input type="checkbox" class="auto-skip" checked> Skip unavailable</label>
    </div>
    <a class="stream-site" href="https://www.radio-browser.info/" target="_blank" rel="noreferrer"></a>
  </article>
  <div class="radio-tabs" role="group" aria-label="Station lists">
    <button data-list="explore" aria-pressed="true">Explore</button>
    <button data-list="saved" aria-pressed="false">Favourites</button>
    <button data-list="recent" aria-pressed="false">Recent</button>
  </div>
  <div class="radio-browse">
    <div class="map-box">
      <svg class="radio-world" viewBox="0 0 3600 1500" role="img" aria-label="World map. Choose a country on the map or in the list below."></svg>
      <div class="data-row">
        <span class="map-hint">Select a country</span>
        <div><button class="zoom-out" aria-label="Zoom out">−</button>
          <button class="zoom-in" aria-label="Zoom in">+</button>
          <button class="zoom-home">Reset map</button></div>
      </div>
    </div>
    <form>
      <div class="data-grid">
        <label>Country<select name="countrycode"><option value="">Worldwide</option></select></label>
        <label>State or region<input name="state" type="search" placeholder="e.g. Kerala" maxlength="60"></label>
        <label>Language<input name="language" type="search" placeholder="e.g. Hindi" maxlength="50"></label>
        <label>Genre<input name="tag" type="search" placeholder="e.g. Jazz" maxlength="50"></label>
      </div>
      <div class="station-search"><label>Station name<input type="search" name="name" maxlength="90"></label>
        <button class="primary">Search</button><button type="reset">Reset</button>
      </div>
    </form>
  </div>
  <div class="data-row list-title">
    <h2>Stations</h2><button class="clear-recent" hidden>Clear recent</button>
    <button class="random" disabled>Shuffle play</button>
  </div>
  <p class="radio-state" role="status"></p>
  <button class="radio-retry" hidden>Try again</button>
  <div class="station-list"></div>
  <button class="more-radio" hidden>Load more stations</button>
  <small>Directory by <a href="https://www.radio-browser.info/" target="_blank" rel="noreferrer">Radio Browser</a> · Map by
    <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>.
    Streams come directly from broadcasters. Only compatible HTTPS links are listed. Some stations allow audio only, without visualization.</small>`

export function renderStations(container,list,listen,favourite) {
  const fragment=document.createDocumentFragment()
  for(const station of list) {
    const row=document.createElement('div')
    row.className='station'
    const button=document.createElement('button')
    button.className='station-play'
    button.dataset.id=station.id
    const icon=document.createElement('span')
    icon.setAttribute('aria-hidden','true')
    icon.textContent='▶'
    const name=document.createElement('strong')
    name.textContent=station.name
    const info=document.createElement('small')
    info.textContent=[country(station.code),station.state,station.languages,station.tags,station.codec].filter(Boolean).join(' · ')
    button.append(icon,name,info)
    button.onclick=()=>listen(station)
    const star=document.createElement('button')
    star.className='station-save'
    star.onclick=()=>favourite(station)
    row.append(button,star)
    fragment.append(row)
  }
  container.replaceChildren(fragment)
}

export function markFavourite(button,station,saved) {
  const active=saved.some(s=>s.id===station.id)
  button.textContent=active?'★':'☆'
  button.setAttribute('aria-pressed',active)
  button.setAttribute('aria-label',(active?'Remove favourite ':'Save favourite ')+station.name)
}
