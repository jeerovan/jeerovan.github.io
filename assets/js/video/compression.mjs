import {dimensions,length} from './model.mjs'

export const audioRate=128000
export const videoRate=(width,height)=>Math.round(width*height*4.3)
const minRate=120000

// File limits use decimal MB, like the sizes shown in the editor. Allow for
// AAC padding, MP4 indexes and variable bitrate overshoot. Always check bytes.
export function outputPlan(state,assets) {
  const {style,clips,song}=state
  const first=assets.get(clips[0].id)
  const size=dimensions(style,first)
  const fullRate=videoRate(size.width,size.height)
  if(!style.compress) return {...size,rate:fullRate,limit:0}
  const mb=Number(style.limitMB)
  if(!Number.isFinite(mb) || mb<.1 || mb>250 || mb!==Math.round(mb*100)/100)
    return {...size,error:'Enter 0.1 to 250 MB with up to two decimal places.'}
  const limit=Math.round(mb*1e6)
  const audio=(song && style.music>0) || clips.some(c=>style.original && !c.muted && assets.get(c.id).sound)
  const duration=length(clips)
  const overhead=8000+Math.ceil(duration*(1200+(audio?audioRate/8:0)))
  const room=Math.floor((limit*.94-overhead)*8/duration)
  if(room<minRate) {
    const minimum=Math.ceil((minRate*duration/8+overhead)/.94/10000)/100
    return {...size,limit,error:'Use at least '+minimum+' MB for this edit, or shorten the timeline.'}
  }
  // Keep the chosen resolution as the upper bound. A smaller frame can
  // retain more detail per pixel than a heavily compressed larger frame.
  let target=size
  for(const quality of [720,480]) {
    if(quality>=style.quality) continue
    if(room>=target.width*target.height*1.3) break
    target=dimensions({...style,quality},first)
  }
  return {...target,limit,overhead,rate:Math.min(room,videoRate(target.width,target.height))}
}

export function retryRate({limit,overhead},actual,rate) {
  if(!limit || actual<=limit || rate<=minRate) return 0
  return Math.max(minRate,Math.floor(rate*.9*(limit-overhead)/(actual-overhead)))
}
