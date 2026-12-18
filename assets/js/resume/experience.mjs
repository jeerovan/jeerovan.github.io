const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export const validMonth=value=>/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)
const serial=value=>Number(value.slice(0,4))*12+Number(value.slice(5))-1
const label=n=>months[n%12]+' '+Math.floor(n/12)

export function periodFields(dates='') {
  // Preserve dates typed in old projects. Only convert unambiguous month ranges.
  const match=dates.match(/^([A-Z][a-z]{2}) ([1-9]\d{3})\s*[-–—]\s*(?:([A-Z][a-z]{2}) ([1-9]\d{3})|Present)$/)
  const month=(m,y)=>y+'-'+String(months.indexOf(m)+1).padStart(2,'0')
  if(match && months.includes(match[1]) && (!match[3] || months.includes(match[3]))) {
    return {structured:true,start:month(match[1],match[2]),end:match[3]?month(match[3],match[4]):'',current:!match[3]}
  }
  return {structured:!dates,start:'',end:'',current:false}
}

export function period(e) {
  if(!e.structured) return e.dates
  const from=validMonth(e.start)?label(serial(e.start)):''
  const to=e.current?'Present':validMonth(e.end)?label(serial(e.end)):''
  return [from,to].filter(Boolean).join(' – ')
}

export function duration(n) {
  const years=Math.floor(n/12),rest=n%12
  return [years?years+(years===1?' year':' years'):'',rest?rest+(rest===1?' month':' months'):''].filter(Boolean).join(' ') || '0 months'
}

// Inclusive calendar months. A month spent in multiple roles counts once.
export function experience(sections,now=new Date()) {
  const today=now.getFullYear()*12+now.getMonth()
  const intervals=[],notes=[]
  let last=Infinity,outOfOrder=false
  for(const s of sections) {
    if(s.hidden || s.kind!=='work') continue
    for(const e of s.entries) {
      if(e.hidden || ![e.title,e.org,e.body,e.location,e.url,period(e)].some(v=>v.trim())) continue
      const role=e.title.trim() || e.org.trim() || 'Untitled role'
      const skip=reason=>notes.push(role+' — '+reason+' Excluded from the total.')
      if(!e.structured) {skip('Switch from custom dates to month fields.');continue}
      if(!validMonth(e.start) || (!e.current && !validMonth(e.end))) {skip('Enter both months or select Present.');continue}
      const start=serial(e.start),end=e.current?today:serial(e.end)
      if(start>today) {skip('Start month is in the future.');continue}
      if(end<start) {skip('End month is before the start.');continue}
      if(end>today) notes.push(role+' — future end date. Only months through today count.')
      if(start>last) outOfOrder=true
      last=start
      intervals.push({start,end:Math.min(end,today),role})
    }
  }
  if(outOfOrder) notes.push('Consider listing the most recent role first.')
  intervals.sort((a,b)=>a.start-b.start)
  let total=0,through=null
  for(const {start,end,role} of intervals) {
    if(through!==null && start<=through)
      notes.push(role+' overlaps another role. Shared months count once.')
    if(through!==null && start>through+1)
      notes.push('Gap of '+duration(start-through-1)+' from '+label(through+1)+' to '+label(start-1)+'. Check these dates if unexpected.')
    total+=Math.max(0,end-Math.max(start,through===null?start:through+1)+1)
    through=Math.max(through??end,end)
  }
  return {total,notes,count:intervals.length}
}
