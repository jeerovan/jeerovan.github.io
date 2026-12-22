import {day} from './rates.mjs'
import {date,number,percent,signed} from './view.js'

export function priceChart(box) {
  box.innerHTML=`<div class="periods" role="group" aria-label="History period">
    <button value="7">7 days</button><button value="30">30 days</button>
    <button value="90">90 days</button><button value="365">1 year</button>
  </div>
  <div class="data-row"><strong class="delta"></strong><small class="interval"></small></div>
  <svg role="img"></svg>
  <div class="data-row"><b class="point-date"></b><span class="point-value"></span></div>
  <input type="range" min="0" aria-label="Inspect value by date">
  <small class="bounds"></small>
  <details><summary>View daily values</summary>
    <div class="data-scroll" tabindex="0" aria-label="Daily prices"><table><thead><tr><th>Date</th><th></th></tr></thead><tbody></tbody></table></div>
  </details>`
  const get=s=>box.querySelector(s),svg=get('svg'),slider=get('input')
  let period=30,update,points,title,dp,first,last,low,high,atX

  function render(rows,value,unit,decimals,explain) {
    update=()=>render(rows,value,unit,decimals,explain)
    title=unit
    dp=decimals
    const cutoff=Date.parse(rows.at(-1).date)-period*day
    points=rows.filter(row=>Date.parse(row.date)>=cutoff).map(row=>({
      row,time:Date.parse(row.date),price:value(row)
    }))
    first=points[0]
    last=points.at(-1)
    const values=points.map(p=>p.price)
    low=Math.min(...values)
    high=Math.max(...values)
    for(const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed',+b.value===period)
    const change=last.price-first.price
    get('.delta').textContent=points.length>1?`${signed(change,dp)} (${percent(change/first.price)})`:'Only one observation'
    get('.delta').dataset.kind=change<0?'error':'success'
    get('.interval').textContent=date(first.row.date)+' – '+date(last.row.date)
    const missing=points.length<period+1?' · Some dates unavailable':''
    get('.bounds').textContent=`Low ${number(low,dp)} · High ${number(high,dp)} · ${unit}${missing}`
    get('th:last-child').textContent=unit
    get('tbody').innerHTML=points.slice().reverse().map(p=>
      `<tr><td>${date(p.row.date)}</td><td>${number(p.price,dp)}</td></tr>`).join('')
    slider.max=points.length-1
    slider.value=slider.max
    explain?.(first.row,last.row)
    draw()
  }

  function inspect() {
    const point=points[+slider.value]
    get('.point-date').textContent=date(point.row.date)
    get('.point-value').textContent=number(point.price,dp)+' '+title
    slider.setAttribute('aria-valuetext',date(point.row.date)+' '+get('.point-value').textContent)
    get('svg g').setAttribute('transform',`translate(${point.x} ${point.y})`)
  }

  function draw() {
    const w=svg.clientWidth,h=svg.clientHeight
    if(!w||!points) return
    const top=12,bottom=h-27,right=w-7
    const pad=low===high?high*.01:0,min=low-pad,max=high+pad
    const digits=Math.max(0,Math.min(dp,Math.ceil(-Math.log10(max-min))+1))
    const left=number(max,digits).length*7+12
    const duration=Math.max(day,last.time-first.time)
    const y=value=>bottom-(bottom-top)*(value-min)/(max-min)
    atX=x=>first.time+(x-left)*duration/(right-left)
    const label=(x,y,text,alignment)=>`<text x="${x}" y="${y}" text-anchor="${alignment}">${text}</text>`
    let html='',line=''
    for(let i=0;i<4;i++) {
      const n=min+(max-min)*i/3
      html+=`<path class="guide-line" d="M${left} ${y(n)}H${right}"/>`+label(left-7,y(n)+4,number(n,digits),'end')
    }
    let next=left
    points.forEach((p,i)=>{
      p.x=left+(right-left)*(p.time-first.time)/duration
      p.y=y(p.price)
      const gap=!i||p.time-points[i-1].time>day
      line+=(gap?'M':'L')+p.x.toFixed(2)+' '+p.y.toFixed(2)
      if(gap && (!points[i+1]||points[i+1].time-p.time>day)) html+=`<circle cx="${p.x}" cy="${p.y}" r="2"/>`
      if(p===last||p.x>=next && p.x<=right-100) {
        html+=label(p.x,h-5,date(p.row.date,true),p===last && i?'end':'start')
        next=p.x+Math.max(64,(right-left)/5)
      }
    })
    svg.innerHTML=html+`<path class="trend" d="${line}"/><g><path d="M0 -250V250"/><circle r="5"/></g>`
    svg.setAttribute('aria-label',title+' · '+get('.interval').textContent+' · '+get('.bounds').textContent)
    inspect()
  }

  for(const b of box.querySelectorAll('button')) b.onclick=()=>{
    period=+b.value
    update()
  }
  slider.oninput=inspect
  svg.onpointerdown=svg.onpointermove=e=>{
    if(!atX || e.type==='pointermove' && e.pointerType!=='mouse' && !e.buttons) return
    const time=atX(e.clientX-svg.getBoundingClientRect().left)
    slider.value=points.reduce((best,p,i)=>Math.abs(p.time-time)<Math.abs(points[best].time-time)?i:best,0)
    inspect()
  }
  new ResizeObserver(draw).observe(svg)
  return render
}
