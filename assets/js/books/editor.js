import {panel,status} from '../data/view.js'
import {template,filters,renderBooks} from './view.js'
import {search,loadBook,words,language} from './catalog.mjs'
import {player} from './player.js'
import {library} from './library.js'

export function audiobooks(root) {
  root.classList.add('books')
  const get=panel(root,'books',template)
  const saved=library(get,()=>{if(mode==='library') showLibrary()})
  const sound=player(get,saved)
  const files=get('.book-files')
  const form=get('.book-search'),message=get('.book-state'),more=get('.more-books')
  const title=get('.shelf-title'),count=get('.shelf-count')
  let shelf=[],job,mode='featured',criteria,results=[],page=0,total=0
  filters(get)

  function stop() {
    job?.abort()
    job=null
    status(message,'')
  }
  async function run(text,task,onError) {
    stop()
    const controller=job=new AbortController()
    const timer=setTimeout(()=>controller.abort('timeout'),18000)
    status(message,text)
    try {
      const apply=await task(controller.signal)
      controller.signal.throwIfAborted()
      status(message,'')
      apply()
    } catch {
      if(job===controller) onError()
    } finally {
      clearTimeout(timer)
      if(job===controller) job=null
    }
  }
  function open(item) {
    stop()
    if(item.local) {
      status(message,'Select the same chapter files to resume '+item.title+'.')
      return files.click()
    }
    const local=shelf.find(b=>b.id===item.id)
    if(local) return sound.open(local)
    const tracks=saved.tracks(item.id)
    if(tracks && mode==='library') return sound.open({...item,tracks})
    run('Opening '+item.title+'…',async signal=>{
      const book=await loadBook(item,signal)
      return ()=>sound.open(book)
    },()=>{
      if(tracks) sound.open({...item,tracks})
      else status(message,'Could not load chapters. Retry or choose a featured book.','error')
    })
    message.scrollIntoView({block:'nearest'})
  }
  function show(tab,heading,list) {
    mode=tab
    for(const b of root.querySelectorAll('[data-list]')) b.setAttribute('aria-pressed',b.dataset.list===tab)
    more.hidden=tab!=='search'||page*24>=total
    title.textContent=heading
    count.textContent=tab==='search'?total.toLocaleString('en')+' results':''
    get('.clear-books').hidden=tab!=='library'||!saved.history()
    renderBooks(get,list,open,tab==='library'?saved.note:undefined)
  }
  function showLibrary() {
    const list=saved.list()
    show('library','My library',list)
    status(message,list.length?'':'Your favourites, bookmarks and recently played books will appear here.')
  }
  function featured() {
    stop()
    form.reset()
    show('featured','Featured books',shelf)
  }
  function fallback() {
    const parts=words(criteria.text.toLowerCase())
    const list=shelf.filter(b=>(!criteria.lang||language(b.lang)===language(criteria.lang))&&
      (!criteria.genre||b.genre===criteria.genre)&&parts.every(w=>(b.title+' '+b.author).toLowerCase().includes(w)))
    show('fallback','Featured books',list.length?list:shelf)
    status(message,'Catalog unavailable. Showing '+(list.length?'matching ':'')+'featured books. Online audio may be unavailable.','error')
  }
  function browse(append) {
    if(!append) criteria=Object.fromEntries(new FormData(form))
    const next=append?page+1:1
    more.hidden=true
    run('Searching LibriVox…',async signal=>{
      const data=await search(criteria,next,signal)
      return ()=>{
        page=next
        total=data.total
        results=append?[...results,...data.books]:data.books
        show('search','Search results',results)
        if(!results.length) status(message,'No books found. Try fewer words or filters.')
      }
    },()=>{
      if(!append) return fallback()
      more.hidden=false
      status(message,'Could not load more books. Please retry.','error')
    })
  }
  get('[data-list=featured]').onclick=featured
  get('[data-list=library]').onclick=()=>{stop();sound.remember();showLibrary()}
  get('.open-files').onclick=()=>files.click()
  files.onchange=()=>{
    const picked=Array.from(files.files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
    files.value=''
    if(!picked.length) return
    stop()
    const title=picked[0].name.replace(/\.[^.]+$/,'')
    const id='files:'+JSON.stringify([picked[0].name,picked.at(-1).name,picked.length,picked.reduce((sum,f)=>sum+f.size,0)])
    const tracks=picked.map(f=>({file:f.name,label:f.name,local:f}))
    sound.open({id,title,tracks,local:true,author:'On this device',genre:'Local files'})
  }
  form.onsubmit=e=>{e.preventDefault();browse(false)}
  more.onclick=()=>browse(true)
  fetch(new URL('./shelf.json',import.meta.url)).then(r=>r.json()).then(rows=>{
    shelf=rows.map(b=>({...b,featured:true,included:b.id==='ozymandias_librivox'}))
    if(mode==='featured') show('featured','Featured books',shelf)
    if(mode==='fallback') fallback()
  }).catch(()=>status(message,'Could not load featured books. Search or open your own files.','error'))
  function refresh() {
    window.addEventListener('pagehide',sound.remember)
    sound.refresh()
  }
  refresh()
  return {refresh,cancel(){
    window.removeEventListener('pagehide',sound.remember)
    stop()
    sound.cancel()
  }}
}
