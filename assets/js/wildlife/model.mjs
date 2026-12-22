const dataset='50c9509d-22c7-4a22-a47d-8c48425ef4a7' // iNaturalist research-grade observations on GBIF
export const groups={Birds:212,Mammals:359,Insects:216,Reptiles:358,Amphibians:131,Plants:6,Fungi:5}
export const origin='https://inaturalist-open-data.s3.amazonaws.com/photos/'

export function query({code,group,near,name,scientific,month,recent,key,offset=0,free=false}) {
  const p=new URLSearchParams({datasetKey:dataset,hasCoordinate:true,mediaType:'StillImage',
    occurrenceStatus:'PRESENT',limit:key?0:36,offset})
  if(key) {
    p.set('taxonKey',key)
    p.append('facet','month')
    p.append('facet','country')
    p.set('facetLimit',12)
    p.set('facetMincount',1)
  } else {
    p.append('license','CC0_1_0')
    if(!free) p.append('license','CC_BY_4_0')
    if(scientific) p.set('scientificName',scientific)
    else if(name) p.set('q',name)
    if(groups[group]) p.set('taxonKey',groups[group])
    if(month) p.set('month',month)
    if(recent) {
      const date=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10)
      p.set('eventDate',date(90)+','+date(0))
    }
    if(near) {
      const bounds=(x,limit)=>[Math.max(-limit,x-.2),Math.min(limit,x+.2)].map(n=>n.toFixed(1)).join(',')
      p.set('decimalLatitude',bounds(near.lat,90))
      p.set('decimalLongitude',bounds(near.lon,180))
    } else if(code) p.set('country',code)
  }
  return 'https://api.gbif.org/v1/occurrence/search?'+p
}
const licenses={'publicdomain/zero/1.0/':'CC0','licenses/by/4.0/':'CC BY 4.0'}
export function sighting(row) {
  if(!row.species||!row.speciesKey||!row.key) return
  for(const media of row.media||[]) {
    const license=licenses[media.license?.replace(/^https?:\/\/creativecommons\.org\//,'')]
    const src=media.identifier
    if(!license||!src?.startsWith(origin)) continue
    const match=src.slice(origin.length).match(/^(\d+)\/original\.(jpg|jpeg|png)$/i)
    if(!match) continue
    const author=media.creator||media.rightsHolder
    if(!author&&license!=='CC0') continue
    const coarse=n=>Number.isFinite(n)?Math.round(n):null
    return {id:String(row.key),key:row.speciesKey,taxon:String(row.taxonID),name:row.species,species:row.species,
      code:row.countryCode||'',date:row.eventDate?.slice(0,10)||'',group:row.class||row.kingdom,
      lat:coarse(row.decimalLatitude),lon:coarse(row.decimalLongitude),photo:match[1],ext:match[2],
      author:author||'iNaturalist',license}
  }
}
export function picture(item) {
  if(item.bundled && /^\d+$/.test(item.photo)) return new URL('./photos/'+item.photo+'.jpg',import.meta.url).href
  if(/^\d+$/.test(item.photo)&&/^(jpeg|jpg|png)$/i.test(item.ext)) return origin+item.photo+'/medium.'+item.ext
}
export function distribution(data) {
  const facet=name=>data.facets?.find(f=>f.field===name)?.counts||[]
  const counts=new Map(facet('MONTH').map(f=>[+f.name,f.count]))
  return {months:Array.from({length:12},(_,i)=>counts.get(i+1)||0),countries:facet('COUNTRY').slice(0,6),count:data.count}
}
