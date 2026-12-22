// Natural Earth 1:110m public domain polygons. Rebuild only when updating the basemap.
// https://www.naturalearthdata.com/about/terms-of-use/
import {writeFile} from 'node:fs/promises'

const url='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_admin_0_countries.geojson'
const response=await fetch(url)
if(!response.ok) throw Error('Could not read Natural Earth '+response.status)
const {features}=await response.json()
const paths={}
for(const {properties,geometry} of features) {
  const country=properties.ISO_A2_EH
  const key=/^[A-Z]{2}$/.test(country)?country:'other'
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates
  let path=''
  for(const polygon of polygons) for(const ring of polygon) {
    // Equirectangular, tenths of a degree. Skip points collapsed by rounding.
    let prev=''
    for(const [longitude,latitude] of ring.slice(0,-1)) {
      const point=Math.round((longitude+180)*10)+','+Math.round((90-latitude)*10)
      if(point!==prev) path+=(prev?' ':'M')+point
      prev=point
    }
    path+='Z'
  }
  paths[key]=(paths[key]||'')+path
}
if(!paths.IN || Object.keys(paths).length<160) throw Error('Incomplete basemap')
await writeFile(new URL('../assets/js/radio/world.json',import.meta.url),JSON.stringify(paths)+'\n')
