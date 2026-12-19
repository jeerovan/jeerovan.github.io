import {rate,time} from '../audio/timeline.mjs'
import {selection} from './audio.js'
import {drawWave} from './view.js'

// Store accepted passages in source coordinates so edits made in the preview
// survive separation of the full clip. Display times relative to the mix player.
export function vocalCleanup(get,player,listen) {
  let moves=[],suggestions=[],tracks,offset,length
  const note=text=>{get('edit-note').textContent=text}
  const relative=range=>({start:Math.max(0,range.start-offset),end:Math.min(length,range.end-offset)})
  const absolute=({start,end})=>({start:start+offset,end:end+offset})
  const label=({start,end})=>time(start)+' – '+time(end)
  const overlap=(a,b)=>a.start<b.end && b.start<a.end

  function choose({start,end}) {
    get('from').value=time(start)
    get('to').value=time(end)
  }
  function apply(next,text) {
    player.stop()
    moves=next
    render()
    note(text)
  }
  function move(ranges) {
    if(ranges.some(range=>moves.some(other=>overlap(range,other)))) {
      note('This overlaps a moved passage. Undo that move first.')
      return
    }
    apply([...moves,...ranges],'Moved to '+tracks.at(-1).name+'.')
  }
  function render() {
    const active=moves.filter(range=>overlap(range,{start:offset,end:offset+length}))
    const pending=suggestions.filter(s=>!active.some(a=>overlap(s,a)))
    tracks[0].moves=tracks.at(-1).moves=active.map(relative)
    tracks.forEach((track,i)=>drawWave(get('tracks').children[i],track,length))
    const count=pending.length
    get('found').textContent=active.length?' · '+active.length+' moved':
      count?' · '+count+' possible flute passage'+(count===1?'':'s'):''
    get('advice').textContent='Move instrument-only passages from Vocals to '+tracks.at(-1).name+
      '. Listen first. Moving a passage also moves any singing in it.'+
      (count?' These suggestions may include high singing.':'')
    get('move-all').hidden=count<2
    get('move-all').onclick=()=>move(pending)
    get('restore').hidden=!active.length
    get('restore').onclick=()=>apply(moves.filter(range=>!active.includes(range)),'Restored the vocals in this clip.')
    const rows=[...active,...pending].sort((a,b)=>a.start-b.start)
    get('passages').replaceChildren(...rows.map(range=>{
      const row=document.createElement('div'),done=active.includes(range)
      const part=relative(range)
      row.className='row'
      row.innerHTML='<span></span><button>Listen</button><button></button>'
      row.firstChild.textContent=label(part)
      const [play,edit]=row.querySelectorAll('button')
      play.hidden=done
      play.onclick=()=>{
        choose(part)
        note('Adjust From and To to change the suggested range.')
        listen(part.start,part.end)
      }
      edit.textContent=done?'Undo':'Move'
      edit.onclick=()=>done?apply(moves.filter(m=>m!==range),'Restored '+label(part)+'.'):move([range])
      return row
    }))
  }
  function custom(action) {
    try {
      const range=selection(get('from').value,get('to').value,length/rate)
      if(range.end-range.start<rate*.05) throw Error('Choose at least 0.05 seconds.')
      note('')
      action(range)
    } catch(error) {note(error.message)}
  }
  get('listen').onclick=()=>custom(({start,end})=>listen(start,end))
  get('move').onclick=()=>custom(part=>move([absolute(part)]))
  for(const key of ['from','to']) get('mark-'+key).onclick=()=>{
    get(key).value=time(+get('seek').value)
  }
  return {
    reset() {
      moves=[]
      suggestions=[]
      tracks=null
      get('cleanup').open=false
      get('passages').replaceChildren()
    },
    show(output,found,start,size) {
      tracks=output
      offset=start
      length=size
      suggestions=found.map(absolute)
      get('from').value=get('to').value=''
      note('')
      render()
    }
  }
}
