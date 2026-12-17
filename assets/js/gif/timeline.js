import {range} from './art.js'

export function timelineView(root,{choose,edit,finish,jump}) {
  root.innerHTML=`
    <div class="gif-tracks"></div>
    <div class="fields">
      <label>From frame<input data-first type="number" min="1" step="1"></label>
      <label>Till frame<input data-last type="number" min="1" step="1"></label>
    </div>
    <div class="row">
      <button data-start>Start here</button><button data-end>End here</button>
      <button data-single>This frame</button><button data-all>All frames</button>
    </div>
    <p class="gif-range"></p>`
  const $=s=>root.querySelector(s)
  const list=$('.gif-tracks'), from=$('[data-first]'), to=$('[data-last]')
  let frames,active,position=1,drag
  const count=()=>frames.length
  function change(first,last,seek,group) {
    if (first<1 || last>count() || first>last || !Number.isInteger(first) || !Number.isInteger(last)) return
    edit({first,last},group,seek)
  }
  from.onchange=()=>{ const v=+from.value; change(v,Math.max(v,+to.value),v); sync() }
  to.onchange=()=>{ const v=+to.value; change(Math.min(v,+from.value),v,v); sync() }
  $('[data-start]').onclick=()=>change(position,Math.max(position,+to.value))
  $('[data-end]').onclick=()=>change(Math.min(position,+from.value),position)
  $('[data-single]').onclick=()=>change(position,position)
  $('[data-all]').onclick=()=>edit({first:1,last:0})
  function sync() {
    if (!active || !frames?.length) return
    const [a,b]=range(active,count())
    from.max=to.max=count()
    from.value=a
    to.value=b
    const start=frames[a-1].start, end=frames[b-1].start+frames[b-1].delay
    $('.gif-range').textContent='Frames '+a+'–'+b+' of '+count()+' · '+start/1000+'–'+end/1000+' s · Both ends included'
  }
  let items=[]
  function build(layers) {
    list.replaceChildren(...layers.map((layer,i)=>{
      const row=document.createElement('div')
      row.className='gif-track'
      row.innerHTML='<button class="track-name"></button><div class="track-rail"><div class="track-bar"><span></span><span></span></div></div>'
      const name=row.firstChild,rail=row.lastChild,bar=rail.firstChild
      name.onclick=()=>choose(i)
      rail.onpointerdown=e=>{
        if (e.button || drag) return
        const rect=rail.getBoundingClientRect()
        if (!bar.contains(e.target)) {
          jump(Math.max(1,Math.min(count(),Math.floor((e.clientX-rect.left)*count()/rect.width)+1)))
          return
        }
        choose(i,false)
        const [a,b]=range(items[i],count())
        const part=e.target===bar ? 'body' : e.target===bar.firstChild ? 'start' : 'end'
        drag={id:e.pointerId,x:e.clientX,width:rect.width,a,b,part}
        rail.setPointerCapture(e.pointerId)
      }
      rail.onpointermove=e=>{
        if (drag?.id!==e.pointerId) return
        const {a,b,part,x,width}=drag
        const delta=Math.round((e.clientX-x)*count()/width)
        if (part==='start') change(Math.min(b,Math.max(1,a+delta)),b,undefined,'track')
        else if (part==='end') change(a,Math.max(a,Math.min(count(),b+delta)),undefined,'track')
        else {
          const shift=Math.max(1-a,Math.min(count()-b,delta))
          change(a+shift,b+shift,undefined,'track')
        }
      }
      rail.onlostpointercapture=()=>{drag=null;finish()}
      return row
    }))
  }
  return {
    cursor(n) {
      position=n
      if (frames?.length) list.style.setProperty('--playhead',(n-.5)*100/count()+'%')
    },
    sync(layers,layer,sequence,label) {
      active=layer
      frames=sequence
      if (!active || !frames?.length) return
      items=layers
      if (layers.length!==list.children.length) build(layers)
      layers.forEach((item,i)=>{
        const row=list.children[i],name=row.firstChild,bar=row.lastChild.firstChild
        const [a,b]=range(item,count())
        name.textContent=label(item)
        name.title=name.textContent+' · '+a+'–'+b
        name.setAttribute('aria-pressed',item===active)
        bar.style.left=(a-1)*100/count()+'%'
        bar.style.width=(b-a+1)*100/count()+'%'
        row.classList.toggle('current',item===active)
        row.classList.toggle('muted',item.hidden)
      })
      sync()
    }
  }
}
