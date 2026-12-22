// Archive identifiers are the only remote references accepted by the player.
const identifier=/^[a-zA-Z0-9][\w.-]{0,159}$/
const safeFile=name=>typeof name==='string' && /^[^/\\\x00-\x1f]+\.mp3$/i.test(name)
const languageNames=new Intl.DisplayNames(['en'],{type:'language'})
const aliases={fre:'fr',ger:'de',chi:'zh',dut:'nl',gre:'el',rum:'ro',wel:'cy',mul:'mul'}
const clean=v=>typeof v==='string'?v.trim().slice(0,200):''
export function language(code) {
  return /^[a-z]{2,3}$/.test(code)?languageNames.of(aliases[code]||code):'Other'
}
export function info(raw) {
  const id=clean(raw.identifier),title=clean(raw.title)
  if(!identifier.test(id)||!title) return null
  const author=[raw.creator].flat().map(clean).filter(Boolean).slice(0,3).join(', ')
  const lang=clean([raw.language].flat()[0]).toLowerCase()
  return {id,title,author:author||'Various authors',lang}
}
export function audioURL(id,name) {
  if(!identifier.test(id)||!safeFile(name)) throw Error('Invalid chapter')
  return 'https://archive.org/download/'+id+'/'+encodeURIComponent(name)
}
function duration(value) {
  const n=String(value).split(':').reduce((sum,part)=>sum*60+Number(part),0)
  return Number.isFinite(n)&&n>0?Math.round(n):0
}
const natural=new Intl.Collator('en',{numeric:true})
export const languages=['eng','hin','deu','spa','fra','ita','por','zho','nld','rus','jpn','pol',
  'dan','fin','swe','hun','lat','ell','heb','ara','kor','ron','ukr','tur','ces','mul']
const genres={Adventure:'adventure',Children:'children',Fables:'fables',Fantasy:'fantasy',Fiction:'fiction',
  History:'history',Horror:'horror',Mystery:'mystery',Philosophy:'philosophy',Poetry:'poetry',
  Romance:'romance','Science fiction':'science fiction'}
export const categories=Object.keys(genres)
export const words=text=>(text.match(/[\p{L}\p{M}\p{N}]+/gu)||[]).slice(0,15)

const cache=new Map()
async function request(url,signal) {
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
  if(!r.ok) throw Error('Archive request failed')
  return r.json()
}
function save(key,data) {
  if(cache.size>=12) cache.delete(cache.keys().next().value)
  cache.set(key,data)
}

export async function search(filters,page,signal) {
  const terms=['collection:librivoxaudio','mediatype:audio']
  for(const word of words(filters.text)) terms.push('(title:"'+word+'" OR creator:"'+word+'")')
  if(languages.includes(filters.lang)) {
    const codes=[filters.lang]
    for(const k of Object.keys(aliases)) if(k!==filters.lang && language(k)===language(filters.lang)) codes.push(k)
    terms.push('language:('+codes.join(' OR ')+')')
  }
  if(categories.includes(filters.genre)) terms.push('subject:"'+genres[filters.genre]+'"')
  const params=new URLSearchParams({q:terms.join(' AND '),page,rows:24,output:'json',
    'fl[]':'identifier,title,creator,language','sort[]':filters.sort==='recent'?'addeddate desc':'downloads desc'})
  const url='https://archive.org/advancedsearch.php?'+params
  if(cache.has(url)) return cache.get(url)
  const {response}=await request(url,signal)
  const results={books:response.docs.map(info).filter(Boolean),total:response.numFound}
  save(url,results)
  return results
}

export async function loadBook(item,signal) {
  if(!identifier.test(item.id)) throw Error('Invalid book')
  const url='https://archive.org/metadata/'+item.id
  if(cache.has(url)) return cache.get(url)
  const data=await request(url,signal)
  const tracks=chapters(data)
  if(!tracks.length || data.metadata.identifier!==item.id) throw Error('No chapters')
  const book={...item,tracks}
  save(url,book)
  return book
}

export function storedTracks(value) {
  if(!Array.isArray(value)||!value.length||!value.every(t=>Array.isArray(t)&&safeFile(t[0])&&
    typeof t[1]==='string'&&Number.isFinite(t[2]))) return null
  return value.map(([file,label,seconds])=>({file,label,seconds}))
}

export function chapters(data) {
  if(![data.metadata?.collection].flat().includes('librivoxaudio')) throw Error('Not a LibriVox item')
  const mp3=data.files.filter(f=>safeFile(f.name)&&!f.private)
  const originals=mp3.filter(f=>f.source==='original')
  const tracks=originals.length?originals:mp3
  const number=f=>parseInt(f.track,10)||0
  const ordered=tracks.every(f=>f.track!=null)
  return tracks.sort((a,b)=>(ordered&&number(a)-number(b))||natural.compare(a.name,b.name))
    .map(f=>({file:f.name,label:clean(f.title).replace(/^\d+\s+[-–]\s+/,'')||f.name.slice(0,-4),seconds:duration(f.length)}))
}
