import {reveal,verdict,typeOf} from './report.mjs'

const node=(tag,cls,text)=>{
  const el=document.createElement(tag)
  el.className=cls
  if(text!==undefined) el.textContent=text
  return el
}
const endOf=text=>text.match(/(?:\r\n?|\n)$/)?.[0] || ''

function fragment(part,side,choices) {
  const {id,old,next}=part
  const value=part[side]
  const raw=part.leading && value.length>part.leading.length?value.slice(part.leading.length):value
  const end=endOf(raw)
  const body=raw.slice(0,raw.length-end.length)
  if(id<0 || !raw) return document.createTextNode(body)
  const showSpace=!body.trim() || old.replace(/\s/g,'')===next.replace(/\s/g,'')
  const label=(showSpace?reveal(body):body)+(!body || (old && next && endOf(old)!==endOf(next))?reveal(end):'')
  const mark=node('mark','tc-'+side,label || '∅')
  mark.setAttribute('role','button')
  mark.setAttribute('aria-label','Change '+(id+1)+', '+(side==='old'?'original':'revised')+', '+(label || 'empty'))
  mark.dataset.change=id
  mark.dataset.choice=choices[id]
  mark.title='Change '+(id+1)+' · '+verdict(choices[id])
  mark.tabIndex=-1
  return mark
}
function cell(row,side,choices) {
  const inline=side==='inline'
  const number=inline?[row.left || '–',row.right || '–'].join(' '):side==='old'?row.left:row.right
  const line=node('div','tc-cell tc-'+side)
  const gutter=node('span','tc-gutter',number || '')
  gutter.setAttribute('aria-hidden','true')
  const text=node('span','tc-code')
  text.dir='auto'
  for(const part of row.parts) {
    if(!inline) text.append(fragment(part,side,choices))
    else if(part.id<0) text.append(fragment(part,'old',choices))
    else {
      if(part.old) text.append(fragment(part,'old',choices))
      if(part.next) text.append(fragment(part,'next',choices))
    }
  }
  line.append(gutter,text)
  return line
}
export function sheet(get,onSelect) {
  const container=get('sheet')
  let pages=[],page=0,current,choices,active
  function select(event) {
    const mark=event.target.closest('[data-change]')
    if(mark) onSelect(+mark.dataset.change)
  }
  container.onclick=select
  container.onkeydown=e=>{
    if((e.key==='Enter' || e.key===' ') && e.target.dataset.change!==undefined) {
      e.preventDefault()
      select(e)
    }
  }
  function draw() {
    const inline=get('layout').value==='inline'
    container.classList.toggle('tc-inline',inline)
    container.classList.toggle('tc-nowrap',!get('wrap').checked)
    const list=document.createDocumentFragment()
    const header=node('div','tc-row tc-head')
    if(inline) header.append(node('span','','− Original    + Revised'))
    else header.append(node('span','','− Original'),node('span','', '+ Revised'))
    list.append(header)
    let last=-1
    for(const index of pages[page] || []) {
      const row=current.rows[index]
      if(last!==-1 && index!==last+1) list.append(node('div','tc-gap','⋯'))
      last=index
      const item=node('div','tc-row')
      if(row.parts.some(p=>p.id>=0)) item.classList.add('tc-altered')
      if(inline) item.append(cell(row,'inline',choices))
      else item.append(cell(row,'old',choices),cell(row,'next',choices))
      list.append(item)
    }
    container.replaceChildren(list)
    container.scrollTop=container.scrollLeft=0
    get('pages').hidden=pages.length<2
    get('earlier').disabled=page===0
    get('later').disabled=page>=pages.length-1
    get('page').textContent='Page '+(page+1)+' of '+pages.length
  }
  function highlight(scroll=false) {
    const marks=container.querySelectorAll('mark')
    let first
    for(const mark of marks) {
      const id=+mark.dataset.change
      const selected=id===active
      mark.classList.toggle('tc-picked',selected)
      mark.tabIndex=selected && !first?0:-1
      if(selected) first??=mark
      if(+mark.dataset.choice!==choices[id]) {
        mark.dataset.choice=choices[id]
        mark.title='Change '+(id+1)+' · '+verdict(choices[id])
      }
    }
    if(first && scroll) {
      const box=container.getBoundingClientRect(),rect=first.getBoundingClientRect()
      if(rect.top<box.top+36 || rect.bottom>box.bottom-8)
        container.scrollTop+=rect.top-box.top-Math.max(44,(box.height-rect.height)/2)
      if(container.classList.contains('tc-nowrap')) {
        for(const mark of container.querySelectorAll('.tc-picked')) {
          const code=mark.parentElement,box=code.getBoundingClientRect(),rect=mark.getBoundingClientRect()
          if(rect.left<box.left || rect.right>box.right) code.scrollLeft+=rect.left-box.left-30
        }
      }
    }
  }
  function show(id,scroll=true) {
    active=id
    const target=current.changes[id]
    if(target && !pages[page]?.includes(target.row)) {
      page=Math.max(0,pages.findIndex(batch=>batch.includes(target.row)))
      draw()
    }
    highlight(scroll)
    for(const key of ['accept','reject','to-a','to-b']) get(key).disabled=!target
    get('prev').disabled=get('next').disabled=current.changes.length<(target?2:1)
    if(!target) {
      get('position').textContent='– of '+current.changes.length
      get('current').textContent='No changes on this page. Use the arrows to find a change.'
      for(const key of ['accept','reject']) get(key).setAttribute('aria-pressed','false')
      return
    }
    get('position').textContent=(id+1)+' of '+current.changes.length
    const row=current.rows[target.row]
    const place=row.left?'Original line '+row.left:'Revised line '+row.right
    get('current').textContent=typeOf(target)+' · '+place+' · '+verdict(choices[id])
    for(const [key,value] of [['accept',1],['reject',-1]]) get(key).setAttribute('aria-pressed',String(choices[id]===value))
  }
  function neighbor(delta) {
    const n=current.changes.length
    if(active>=0) return (active+n+delta)%n
    // A page of unchanged lines has no selection. Navigate from this page.
    const next=current.changes.findIndex(c=>c.row>pages[page].at(-1))
    const after=next<0?0:next
    return delta>0?after:(after+n-1)%n
  }
  function render(result,decisions,id) {
    current=result
    choices=decisions
    const only=get('only').checked && current.changes.length
    pages=[]
    let cost=0
    for(const [i,row] of current.rows.entries()) {
      if(only && !row.parts.some(p=>p.id>=0)) continue
      if(!pages.length || cost+row.parts.length>600 || pages.at(-1).length>=150) {
        pages.push([])
        cost=0
      }
      pages.at(-1).push(i)
      cost+=row.parts.length
    }
    page=Math.max(0,pages.findIndex(batch=>batch.includes(current.changes[id]?.row)))
    draw()
    show(id)
  }
  for(const [key,delta] of [['earlier',-1],['later',1]]) get(key).onclick=()=>{
    page+=delta
    draw()
    const change=pages[page].map(i=>current.rows[i].parts.find(p=>p.id>=0)).find(Boolean)
    if(change) onSelect(change.id)
    else show(-1,false)
  }
  return {render,show,neighbor,review(id,values){choices=values;show(id)}}
}
