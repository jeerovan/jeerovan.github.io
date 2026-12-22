// Optional asset restore from the individually reviewed CC0 records in guide.json.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {sighting,picture} from '../assets/js/wildlife/model.mjs'
const dir=new URL('../assets/js/wildlife/',import.meta.url)
await mkdir(new URL('photos/',dir),{recursive:true})
const guide=JSON.parse(await readFile(new URL('guide.json',dir),'utf8'))
for(const item of guide) {
  const r=await fetch('https://api.gbif.org/v1/occurrence/'+item.id,{signal:AbortSignal.timeout(20000)})
  if(!r.ok) throw Error(item.name+' '+r.status)
  const s=sighting(await r.json())
  if(!s||s.photo!==item.photo||s.license!=='CC0'||s.ext!=='jpg'||s.species!==item.species)
    throw Error('Check source and licence for '+item.name)
  const image=await fetch(picture(s),{signal:AbortSignal.timeout(15000)})
  if(!image.ok||image.headers.get('content-type')!=='image/jpeg') throw Error('Missing photo for '+item.name)
  await writeFile(new URL('photos/'+s.photo+'.jpg',dir),Buffer.from(await image.arrayBuffer()))
  console.log(item.name,s.photo)
}
