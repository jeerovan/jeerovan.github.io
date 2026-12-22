import {read,write} from '../data/cache.mjs'
import {operation} from '../data/browse.mjs'
import {panel,status} from '../data/view.js'
import {downloadFile} from '../shared/controls.js'
import {featured} from './shows.js'
import {load,search,readList,writeList,publicUrl} from './feeds.js'
import {template,options,showTiles,episodeRow} from './view.js'
import {player} from './player.js'

export function podcasts(root) {
  root.classList.add('podcasts')
  const get=panel(root,'podcasts',template)
  const job=operation(),state=get('.pod-state'),detail=get('.pod-detail'),list=get('.pod-episodes')
  const query=get('.pod-query'),directory=get('.pod-directory'),more=get('.pod-more')
  const follow=get('.follow'),feedback=get('.pod-feedback'),upload=get('input[type=file]')
  const [language,category]=get('.pod-filters').querySelectorAll('select')
  const find=get('.episode-filters input'),duration=get('.pod-duration')
  const saved=read('pod-following')
  let followed=Array.isArray(saved)?saved.filter(s=>s&&publicUrl(s.feed)):[]
  let mode,show,results,limit=12,working=false
  const sound=player(get,()=>{if(mode==='detail'||mode==='history') episodes()})
  const byFeed=feed=>followed.find(s=>s.feed===feed)
  options(get)
  function save() {
    write('pod-following',followed)
    get('.pod-export').disabled=!followed.length
  }
  function keep(item) {
    const {episodes,source,...meta}=item
    const recent=episodes?.slice(0,15).map(e=>({...e,about:e.about.slice(0,240)}))||[]
    followed=[{...meta,episodes:recent},...followed.filter(s=>s.feed!==item.feed)]
    save()
  }
  function mark() {
    const active=!!byFeed(show.feed)
    follow.textContent=active?'Unfollow':'Follow'
    follow.setAttribute('aria-pressed',active)
  }
  follow.onclick=()=>{
    if(byFeed(show.feed)) {
      followed=followed.filter(s=>s.feed!==show.feed)
      save()
      if(!show.episodes.length) return tab('following')
    } else {
      if(followed.length>=80) return status(state,'Remove a subscription before following more than 80 shows.','error')
      keep(show)
    }
    mark()
  }
  function change(tab) {
    job.stop()
    working=false
    mode=tab
    status(state,'')
    list.replaceChildren()
    limit=12
    detail.hidden=mode!=='detail'
    directory.hidden=mode==='detail'||mode==='history'
    get('.pod-filters').hidden=mode!=='discover'
    more.hidden=true
    for(const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed',b.dataset.tab===tab)
  }
  function episodes() {
    const resume=mode==='history'
    const needle=find.value.toLowerCase().trim()
    const items=resume?sound.history():show.episodes.filter(e=>{
      if(!e.title.toLowerCase().includes(needle)) return false
      const n=e.length
      if(duration.value==='short') return n>0&&n<1200
      if(duration.value==='medium') return n>=1200&&n<=3600
      if(duration.value==='long') return n>3600
      return true
    })
    list.replaceChildren(...items.slice(0,limit).map(ep=>{
      const feed=resume?ep.feed:show.feed,title=resume?ep.show:show.title
      return episodeRow(ep,sound.find(feed,ep),()=>sound.play(feed,title,ep),resume?title:null)
    }))
    if(!items.length) list.textContent=resume?'Start an episode to continue listening here.':'No episodes match these filters.'
    more.hidden=items.length<=limit
  }
  more.onclick=()=>{limit+=12;episodes()}
  find.oninput=duration.onchange=()=>{limit=12;episodes()}

  function present(item) {
    get('.pod-results').hidden=mode!=='results'
    change('detail')
    show=item
    find.value=duration.value=''
    get('.pod-detail h2').textContent=show.title
    const count=show.episodes.length
    get('.show-info').textContent=[show.author,show.language,show.source,
      count+(count===1?' episode':' episodes')+(count>=100?' listed':'')].filter(Boolean).join(' · ')
    get('.episode-filters').hidden=!count
    mark()
    if(count) episodes()
    detail.scrollIntoView({block:'nearest'})
  }
  function tiles(title,rows) {
    get('.pod-title').textContent=title
    const grid=get('.pod-shows')
    showTiles(grid,rows,open)
    if(!rows.length) status(state,mode==='following'?'Follow a show or import an OPML file.':'No shows found. Try another search or category.')
  }
  function tab(name) {
    change(name)
    if(mode==='discover') {
      tiles('Around the world',featured.filter(s=>(!language.value||s.language===language.value)&&(!category.value||s.genre===category.value)))
    } else if(mode==='following') tiles('Following',followed)
    else episodes()
  }
  for(const b of root.querySelectorAll('[data-tab]')) b.onclick=()=>tab(b.dataset.tab)
  language.onchange=category.onchange=()=>tab('discover')
  function begin(label) {
    working=true
    status(state,label)
    state.scrollIntoView({block:'nearest'})
    return job.start(25000)
  }
  async function open(item) {
    const signal=begin('Loading episodes…')
    try {
      const data=await load(item,signal)
      signal.throwIfAborted()
      if(byFeed(data.feed)) keep(data)
      present(data)
    } catch {
      if(signal.aborted&&signal.reason!=='timeout') return
      working=false
      const prior=byFeed(item.feed)
      const episodes=prior?.episodes?.filter(e=>e&&publicUrl(e.url))||[]
      if(episodes.length) present({...prior,episodes,source:'Saved episodes · publisher unavailable'})
      else {
        if(prior) present({...prior,episodes:[]})
        status(state,'Cannot reach this public feed or find playable audio. Try searching for the show by name.','error')
      }
    }
  }
  get('.pod-form').onsubmit=async e=>{
    e.preventDefault()
    const term=query.value.trim()
    if(!term) return
    if(/^[a-z]+:\/\//i.test(term)) {
      const feed=publicUrl(term)
      if(!feed) return status(state,'Use a public HTTPS feed URL without credentials.','error')
      return open(byFeed(feed)||featured.find(s=>s.feed===feed)||{feed,title:new URL(feed).hostname})
    }
    const signal=begin('Searching Apple Podcasts…')
    try {
      const rows=await search(term,get('.pod-country').value,signal)
      signal.throwIfAborted()
      results=rows
      showResults()
    } catch {
      if(signal.aborted&&signal.reason!=='timeout') return
      working=false
      status(state,'Catalog unavailable. Try again later, open a public RSS feed or browse Discover.','error')
    }
  }
  function showResults() {
    change('results')
    tiles('Search results',results)
  }
  get('.pod-results').onclick=showResults
  get('.pod-export').disabled=!followed.length
  get('.pod-export').onclick=()=>downloadFile({name:'podcasts.opml',blob:writeList(followed)},feedback)
  get('.pod-import').onclick=()=>upload.click()
  upload.onchange=async()=>{
    const file=upload.files[0]
    upload.value=''
    if(!file) return
    try {
      if(file.size>2000000) throw Error()
      const rows=readList(await file.text())
      if(!rows.length) throw Error()
      const before=followed.length
      for(const s of rows) {
        if(followed.length>=80) break
        if(!byFeed(s.feed)) followed.push(featured.find(f=>f.feed===s.feed)||s)
      }
      save()
      tab('following')
      status(feedback,'Added '+(followed.length-before)+' subscriptions. Duplicates and entries beyond 80 are skipped.')
    } catch {status(feedback,'Choose an OPML file under 2 MB with public HTTPS feeds.','error')}
  }
  get('.pod-clear').onclick=()=>{
    if(confirm('Clear episode progress in this browser?')) {
      sound.clear()
      status(feedback,'Listening history cleared.')
    }
  }
  function refresh() {window.addEventListener('pagehide',sound.remember)}
  refresh()
  tab('discover')
  return {refresh,cancel(){
    window.removeEventListener('pagehide',sound.remember)
    job.stop()
    if(working) status(state,'')
    sound.stop()
  }}
}
