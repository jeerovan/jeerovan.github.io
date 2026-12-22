// Optional refresh of the independently browsable starter shelf. Normal builds require no network.
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {info,chapters,audioURL} from '../assets/js/books/catalog.mjs'

const entries=[
  ['panchatantra_2604_librivox','Fables'],
  ['adventures_sherlockholmes_1007_librivox','Mystery'],
  ['ozymandias_librivox','Poetry'],
  ['alice_in_wonderland_librivox','Children'],
  ['pride_prejudice_krs_librivox','Romance'],
  ['frankenstein_shelley','Fiction'],
  ['dosakhiyan_2512_librivox','Fiction'],
  ['art_of_war_librivox','History'],
  ['treasure_island_ap_librivox','Adventure'],
  ['fabulas_esopo_01_librivox','Fables'],
  ['fables_lafontaine_01_librivox','Fables'],
  ['alices_abenteuer_0911','Children']
]
const dir=new URL('../assets/js/books/',import.meta.url)
async function get(url) {
  const r=await fetch(url,{signal:AbortSignal.timeout(30000)})
  if(!r.ok) throw Error(url+' returned '+r.status)
  return r
}
const books=[]
for(const [id,genre] of entries) {
  const data=await (await get('https://archive.org/metadata/'+id)).json()
  const record=info(data.metadata)
  if(record?.id!==id) throw Error('Check metadata for '+id)
  const tracks=chapters(data)
  if(!tracks.length) throw Error('No MP3 files for '+id)
  if(id==='ozymandias_librivox') {
    // Complete reading by Annie Coleman Rothenberg. Source and public domain notice in the player.
    const file='ozymandias_of_egypt_shelley_apc.mp3'
    const bytes=Buffer.from(await (await get(audioURL(id,file))).arrayBuffer())
    if(createHash('sha1').update(bytes).digest('hex')!=='b97d8c337fed0b977886358d260c53af43c3d4dd') throw Error('Recording changed')
    await writeFile(new URL('ozymandias.mp3',dir),bytes)
    books.push({...record,genre,tracks:[{file,label:'Read by Annie Coleman Rothenberg',seconds:78}]})
  } else books.push({...record,genre,tracks})
  console.log(record.title,record.lang,books.at(-1).tracks.length)
}
await writeFile(new URL('shelf.json',dir),JSON.stringify(books)+'\n')
