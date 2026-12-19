import {stamp} from './model.mjs'

const pageSize=30

export function browse(get,read,select,change,info) {
  let page=0
  const list=get('list')
  const query=()=>get('search').value
  function render(center=false) {
    const {rows,index}=read()
    const needle=query().toLowerCase()
    const items=[]
    for(const [i,row] of rows.entries()) {
      if(!needle || [row.text,row.target].some(t=>t.toLowerCase().includes(needle))) items.push(i)
    }
    const pages=Math.ceil(items.length/pageSize)
    const selected=items.indexOf(index)
    if(center && selected>=0) page=Math.floor(selected/pageSize)
    page=Math.max(0,Math.min(page,pages-1))
    get('count').textContent=needle?items.length+' matches':rows.length+' total'
    get('replace-all').disabled=!needle || !items.length
    get('earlier').parentElement.hidden=pages<=1
    get('earlier').disabled=page===0
    get('later').disabled=page>=pages-1
    get('page').textContent=(page+1)+' / '+pages
    const fragment=document.createDocumentFragment()
    for(const i of items.slice(page*pageSize,(page+1)*pageSize)) {
      const row=rows[i]
      const button=document.createElement('button')
      button.dataset.index=i
      if(i===index) button.setAttribute('aria-current','true')
      const time=document.createElement('strong')
      time.textContent=(i+1)+' · '+stamp(row.start)
      button.append(time)
      for(const value of [row.text || '(empty)',row.target]) {
        if(!value) continue
        const text=document.createElement('span')
        text.dir='auto'
        text.textContent=value
        button.append(text)
      }
      fragment.append(button)
    }
    list.replaceChildren(fragment)
    if(!items.length) list.textContent='No matching subtitles.'
    if(center) {
      const active=list.querySelector('[aria-current]')
      if(active) list.scrollTop+=active.getBoundingClientRect().top-list.getBoundingClientRect().top
    }
  }
  list.onclick=e=>{
    const button=e.target.closest('button')
    if(!button) return
    select(Number(button.dataset.index))
    get('text').focus({preventScroll:true})
    get('screen').scrollIntoView({block:'start'})
  }
  get('earlier').onclick=()=>{page--;render();list.scrollTop=0}
  get('later').onclick=()=>{page++;render();list.scrollTop=0}
  get('search').oninput=()=>{page=0;render();list.scrollTop=0}
  get('replace-all').onclick=()=>{
    if(!query()) return
    const pattern=new RegExp(query().replace(/[^a-z0-9]/gi,'\\$&'),'gi')
    const replacement=get('replacement').value
    const replace=value=>value.replace(pattern,()=>replacement)
    const rows=read().rows.map(row=>({...row,text:replace(row.text),target:replace(row.target)}))
    change({rows})
    info('Replaced matches in both languages. Use Undo to restore them.','success')
  }
  return render
}
