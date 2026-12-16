import {byteLimit,Draft} from '../assets/js/shared/rules.js'
import {bytes} from '../assets/js/shared/controls.js'
import {geometry,initialSize,encode,fit} from '../assets/js/image/codec.js'
import {groupPages} from '../assets/js/pdf/groups.js'

const status = document.querySelector('[role=status]')
function check(description, value) {
  if (!value) throw new Error(description)
  const line = document.createElement('li')
  line.textContent = '✓ ' + description
  document.querySelector('ol').append(line)
}

async function refuses(action) {
  try { await action() } catch { return true }
  return false
}

try {
  for (const [count,expected] of [[0,'0 B'],[999,'999 B'],[1000,'1 KB'],[13917,'13.92 KB'],
    [999999,'1 MB'],[3088400,'3.09 MB'],[1000000000,'1 GB']]) {
    check('Format ' + count + ' as ' + expected, bytes(count) === expected)
  }
  for (const [input,unit,bytes] of [['50','KB',50000],['2','MB',2000000],['1.25','KB',1250],['1','B',1]]) {
    check(input + unit + ' boundaries',byteLimit(input,unit,'under') === bytes-1 &&
      byteLimit(input,unit,'atMost') === bytes)
  }
  for (const value of ['0','-1','1e3','0.0001','NaN']) {
    check('Reject ' + value,await refuses(()=>byteLimit(value,'KB','under')))
  }
  const source = {width:1200,height:800}
  for (const [width,height] of [[6000,4000],[4000,6000],[9000,6000],[36000,450],[1200,800]]) {
    const input = {width,height}
    const size = initialSize(input)
    const frame = geometry(input,{...size,turns:0})
    check('Compatible initial frame for ' + width + ' × ' + height,
      frame.width <= width && frame.height <= height &&
      Math.abs(frame.width/width - frame.height/height) <= 1 / Math.min(width,height))
  }
  for (let turns = 0; turns <= 4; turns++) {
    const frame = geometry(source,{edge:600,turns})
    check('Long edge after ' + turns + ' turns', frame.width === (turns%2 ? 400 : 600) &&
      frame.height === (turns%2 ? 600 : 400))
  }
  const draft = new Draft()
  const signal = draft.start()
  draft.invalidate()
  check('Stale job cannot publish',await refuses(()=>draft.verify(signal,new Blob(['x']),'x',{})) && !draft.result)
  check('Canceled fit',await refuses(()=>fit(null,'image/jpeg',50,50000,signal,()=>{})))
  check('Encoder fallback rejected',await refuses(()=>encode(document.createElement('canvas'),'image/unknown',1)))
  const pages = Array.from({length:12},(_,i)=>({id:i+1,excluded:i===2,split:[3,6,10].includes(i)}))
  const {groups,excluded,valid} = groupPages(pages)
  check('Review mapping',valid && excluded[0].id === 3 &&
    JSON.stringify(groups.map(g=>g.map(p=>p.id))) === '[[1,2],[4,5,6],[7,8,9,10],[11,12]]')
  check('Empty output blocked',!groupPages([{id:1,excluded:true}]).valid)
  check('Repeated ID blocked',await refuses(()=>groupPages([...pages,pages[0]])))
  const {preservation} = await import('./preservation.js')
  await preservation(check)
  status.textContent = 'Passed'
} catch (error) {
  status.textContent = 'Failed — ' + error.message
  console.error(error)
}
