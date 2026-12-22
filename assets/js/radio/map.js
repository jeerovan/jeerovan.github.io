import {country} from './directory.mjs'

export const mapMarkup=`
    <div class="map-box">
      <svg class="radio-world" viewBox="0 0 3600 1500" role="img" aria-label="World map. Choose a country on the map or in the list below."></svg>
      <div class="data-row">
        <span class="map-hint">Select a country</span>
        <div><button class="zoom-out" aria-label="Zoom out">−</button>
          <button class="zoom-in" aria-label="Zoom in">+</button>
          <button class="zoom-home">Reset map</button></div>
      </div>
    </div>`

const ns='http://www.w3.org/2000/svg'
function shape(tag,attrs,title) {
  const node=document.createElementNS(ns,tag)
  for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value)
  if(title) {
    const label=document.createElementNS(ns,'title')
    label.textContent=title
    node.append(label)
  }
  return node
}

// Same projection and scale as scripts/build-radio-map.mjs.
export async function worldMap(get,select,play) {
  const svg=get('.radio-world'),label=get('.map-hint')
  const response=await fetch(new URL('./world.json',import.meta.url))
  if(!response.ok) throw Error('Map unavailable')
  const countries=await response.json(),areas=new Map(),pins=shape('g',{})
  for(const [code,d] of Object.entries(countries)) {
    const land=shape('path',{d,'fill-rule':'evenodd'},country(code))
    if(code!=='other') {
      areas.set(code,land)
      land.dataset.code=code
    }
    svg.append(land)
  }
  svg.append(pins)
  let zoom=1,x=0,y=0,drag,selected
  function position(left,top) {
    const w=3600/zoom,h=1500/zoom
    x=Math.max(0,Math.min(3600-w,left))
    y=Math.max(0,Math.min(1500-h,top))
    svg.setAttribute('viewBox',[x,y,w,h].join(' '))
    svg.classList.toggle('zoomed',zoom>1)
    get('.zoom-out').disabled=zoom===1
    get('.zoom-in').disabled=zoom===8
    for(const dot of pins.children) dot.setAttribute('r',20/Math.sqrt(zoom))
  }
  function scale(n) {
    const cx=x+1800/zoom,cy=y+750/zoom
    zoom=n
    position(cx-1800/zoom,cy-750/zoom)
  }
  get('.zoom-in').onclick=()=>scale(zoom*2)
  get('.zoom-out').onclick=()=>scale(zoom/2)
  get('.zoom-home').onclick=()=>scale(1)
  function hint(name) {
    label.textContent=name || (zoom>1?'Drag to pan · select a country':'Select a country')
  }
  svg.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return
    drag={id:e.pointerId,px:e.clientX,py:e.clientY,x,y,target:e.target}
    svg.setPointerCapture(e.pointerId)
  }
  svg.onpointermove=e=>{
    if(!drag) return hint(e.target.dataset.code?country(e.target.dataset.code):e.target.dataset.name)
    if(e.pointerId!==drag.id) return
    const dx=e.clientX-drag.px,dy=e.clientY-drag.py
    if(Math.hypot(dx,dy)>6) drag.moved=true
    const ratio=3600/svg.clientWidth/zoom
    if(drag.moved && zoom>1) position(drag.x-dx*ratio,drag.y-dy*ratio)
  }
  svg.onpointerup=e=>{
    if(!drag || drag.id!==e.pointerId) return
    const {moved,target}=drag
    drag=null
    if(!moved && target.dataset.code) select(target.dataset.code)
    if(!moved && target.dataset.station) play(target.dataset.station)
  }
  svg.onpointercancel=()=>{drag=null}
  svg.onpointerleave=()=>hint()
  position(0,0)
  return (code,stations)=>{
    selected?.classList.remove('selected')
    selected=areas.get(code)
    selected?.classList.add('selected')
    hint(code?country(code):'')
    pins.replaceChildren()
    for(const s of stations) {
      if(!Number.isFinite(s.lon)||!Number.isFinite(s.lat)) continue
      const dot=shape('circle',{cx:1800+s.lon*10,cy:900-s.lat*10,r:20/Math.sqrt(zoom)},s.name)
      dot.dataset.station=s.id
      dot.dataset.name=s.name
      pins.append(dot)
    }
  }
}
