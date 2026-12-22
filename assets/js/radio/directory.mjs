import {request} from '../data/cache.mjs'

const base='https://all.api.radio-browser.info/json/'
const names=new Intl.DisplayNames(['en'],{type:'region'})
export function country(code) {
  if(!/^[A-Z]{2}$/.test(code)) return 'Unknown'
  return names.of(code)||code
}

function short(s,n=90) {
  return typeof s==='string'?s.trim().slice(0,n):''
}

export function streamUrl(input) {
  try {
    const url=new URL(input)
    if(url.protocol!=='https:' || url.username || url.password || !url.hostname.includes('.') ||
      url.hostname.endsWith('.local') || url.hostname.endsWith('.localhost') ||
      /^(?:0|127|10|192\.168|169\.254|172\.(?:1[6-9]|2\d|3[01]))\./.test(url.hostname)) return null
    return url.href
  } catch {return null}
}

export function station(o) {
  const url=streamUrl(o.url_resolved)||streamUrl(o.url)
  const id=short(o.stationuuid),name=short(o.name)
  if(!url || !name || !/^[a-f0-9-]{36}$/i.test(id) || o.lastcheckok===0) return null
  const coords=Number.isFinite(o.geo_lat) && Math.abs(o.geo_lat)<=90 &&
    Number.isFinite(o.geo_long) && Math.abs(o.geo_long)<=180
  return {id,name,url,code:short(o.countrycode,2),state:short(o.state,60),
    languages:short(o.language).split(',').filter(Boolean).slice(0,3).join(', '),
    tags:short(o.tags).split(',').filter(Boolean).slice(0,3).join(' · '),codec:short(o.codec,12),
    bitrate:Number(o.bitrate)||0,hls:!!o.hls || /\.m3u8\b/i.test(url),
    lat:coords?o.geo_lat:null,lon:coords?o.geo_long:null}
}

export function validStation(s) {
  return s && typeof s.name==='string' && typeof s.id==='string' && typeof s.url==='string' &&
    streamUrl(s.url)===s.url && /^[a-f0-9-]{36}$/i.test(s.id) && typeof s.code==='string'
}

const pages=new Map()

async function directory(path,signal) {
  const hit=pages.get(path)
  if(hit && Date.now()-hit.at<900000) return hit.rows
  let rows
  try {rows=await request(base+path,signal)}
  catch(error) {
    if(signal.aborted || error.delay) throw error
    rows=await request('https://de1.api.radio-browser.info/json/'+path,signal)
  }
  if(!Array.isArray(rows)) throw Error('Invalid station list')
  if(pages.size>=12) pages.delete(pages.keys().next().value)
  pages.set(path,{rows,at:Date.now()})
  return rows
}

export async function countries(signal) {
  const list=await directory('countries?hidebroken=true',signal)
  return list.map(row=>({code:row.iso_3166_1,count:row.stationcount}))
    .filter(row=>/^[A-Z]{2}$/.test(row.code)&&row.count>0)
    .sort((a,b)=>country(a.code).localeCompare(country(b.code)))
}

export async function stations(filters,offset,signal) {
  const params=new URLSearchParams({hidebroken:'true',order:'clickcount',reverse:'true',limit:100,offset})
  for(const [key,value] of Object.entries(filters)) if(value) params.set(key,value.trim())
  const rows=await directory('stations/search?'+params,signal)
  return {items:rows.map(station).filter(Boolean),more:rows.length===100}
}
