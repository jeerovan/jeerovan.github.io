// Retain a short lead-in to preserve initial consonants. Count sound and
// silence in samples so the boundaries don't depend on the UI frame rate.
export function phrases(rate,submit){
  let blocks=[],count=0,voice=0,silence=0
  function flush(){
    const data=blocks,heard=voice>=rate*.20
    blocks=[]
    count=voice=silence=0
    if(heard) submit(data,rate)
  }
  function push(block){
    let energy=0
    for(const sample of block) energy+=sample*sample
    const level=Math.sqrt(energy/block.length)
    blocks.push(block)
    count+=block.length
    if(level>.011){
      voice+=block.length
      silence=0
    }else{
      silence+=block.length
      if(!voice&&count>rate*.24) count-=blocks.shift().length
    }
    if((voice&&silence>=rate*.85)||count>=rate*12) flush()
    return level
  }
  return {push,flush}
}
