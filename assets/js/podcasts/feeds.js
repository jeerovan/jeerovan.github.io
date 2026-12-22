import {streamUrl} from '../radio/directory.mjs'
import {catalog} from '../data/browse.mjs'

const cached=catalog(16,900000)
let calls=[]
async function apple(path,params,signal) {
  const url='https://itunes.apple.com/'+path+'?'+new URLSearchParams(params)
  calls=calls.filter(t=>Date.now()-t<60000)
  if(calls.length>=18) throw Error('Try again in one minute.')
  calls.push(Date.now())
  return (await cached(url,signal)).results
}

const plain=(v,n=160)=>String(v||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&')
  .replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim().slice(0,n)
export function publicUrl(url) {
  if(typeof url!=='string'||url.length>3000) return null
  return streamUrl(url.trim())
}
const audioURL=url=>publicUrl(url?.replace(/^http:\/\//i,'https://'))
const day=s=>/^\d\d\d\d-\d\d-\d\d/.test(s)?s.slice(0,10):
  Number.isFinite(Date.parse(s))?new Date(s).toISOString().slice(0,10):''
const duration=s=>s?.split(':').reduce((n,v)=>60*n+Number(v),0)||0
const text=(el,name)=>el.getElementsByTagName(name)[0]?.textContent?.trim()||''

export async function search(term,country,signal) {
  const rows=await apple('search',{media:'podcast',term,country,limit:24},signal)
  return rows.map(r=>({id:r.collectionId,title:plain(r.collectionName),feed:publicUrl(r.feedUrl),
    author:plain(r.artistName),country,genre:plain(r.primaryGenreName)})).filter(s=>s.title&&s.feed&&Number.isInteger(s.id))
}

// Some long-running shows publish thousands of episodes in a single feed.
// Stop at a complete RSS item, keeping a bounded recent window for mobile.
async function feedText(response) {
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let xml='',size=0,count=0,from=0
  try {
    for(;;) {
      const {value,done}=await reader.read()
      if(done) return xml+decoder.decode()
      size+=value.byteLength
      xml+=decoder.decode(value,{stream:true})
      for(let end;(end=xml.indexOf('</item>',from))>=0;) {
        from=end+7
        if(++count===200) return xml.slice(0,from)+'</channel></rss>'
      }
      if(size>3500000) {
        if(count) return xml.slice(0,from)+'</channel></rss>'
        throw Error('Feed too large')
      }
    }
  } finally {reader.cancel().catch(()=>{})}
}
function parseXML(xml) {
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported feed')
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.querySelector('parsererror')) throw Error('Invalid XML')
  return doc
}
function parseFeed(xml) {
  const doc=parseXML(xml)
  const channel=doc.querySelector('channel')||doc.documentElement
  const episodes=[],seen=new Set()
  for(const el of channel.querySelectorAll('item,entry')) {
    const enclosure=el.querySelector('enclosure,link[rel="enclosure"]')
    const url=audioURL(enclosure?.getAttribute('url')||enclosure?.getAttribute('href'))
    if(!url||seen.has(url)||/^(image|video)\//.test(enclosure.getAttribute('type'))) continue
    seen.add(url)
    episodes.push({url,title:plain(text(el,'title'))||'Untitled episode',
      date:day(text(el,'pubDate')||text(el,'published')||text(el,'updated')),
      length:duration(text(el,'itunes:duration')||text(el,'duration')),
      about:plain(text(el,'description')||text(el,'summary')||text(el,'content:encoded'),700)})
    if(episodes.length>=200) break
  }
  if(!episodes.length) throw Error('No audio')
  return {title:plain(text(channel,'title')),author:plain(text(channel,'itunes:author')||text(channel,'author')),
    language:plain(text(channel,'language'),15),episodes}
}

export async function load(show,signal) {
  const url=publicUrl(show.feed)
  if(!url) throw Error('Invalid URL')
  const reader=new AbortController()
  const stop=()=>reader.abort()
  const limit=setTimeout(stop,show.id?9500:18000)
  signal.addEventListener('abort',stop,{once:true})
  try {
    const rss=await cached(url,reader.signal,async r=>parseFeed(await feedText(r)))
    return {...show,title:rss.title||show.title,author:rss.author||show.author,language:show.language||rss.language,
      episodes:rss.episodes,source:'Publisher RSS'}
  } catch {
    signal.throwIfAborted()
    if(!Number.isInteger(show.id)) throw Error('Unavailable')
  } finally {
    clearTimeout(limit)
    signal.removeEventListener('abort',stop)
  }
  const rows=await apple('lookup',{id:show.id,country:show.country||'us',entity:'podcastEpisode',limit:100},signal)
  const episodes=rows.filter(r=>r.episodeUrl).map(r=>({title:plain(r.trackName),url:audioURL(r.episodeUrl),
    about:plain(r.description||r.shortDescription,700),length:Math.round(r.trackTimeMillis/1000)||0,date:day(r.releaseDate)}))
    .filter(ep=>ep.url)
  if(!episodes.length) throw Error('No episodes')
  return {...show,episodes,source:'Apple Podcasts episode list'}
}

export function readList(xml) {
  return Array.from(parseXML(xml).querySelectorAll('outline[xmlUrl]'),el=>{
    const feed=publicUrl(el.getAttribute('xmlUrl'))
    return {feed,title:plain(el.getAttribute('text')||el.getAttribute('title'))||feed}
  }).filter(s=>s.feed)
}
export function writeList(shows) {
  const doc=parseXML('<opml version="2.0"><head><title>World Podcasts</title></head><body/></opml>')
  for(const s of shows) {
    const el=doc.createElement('outline')
    el.setAttribute('type','rss')
    el.setAttribute('text',s.title)
    el.setAttribute('xmlUrl',s.feed)
    doc.querySelector('body').append(el)
  }
  return new Blob([new XMLSerializer().serializeToString(doc)],{type:'text/x-opml'})
}
