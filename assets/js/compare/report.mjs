import {filters,eolName} from './model.mjs'

export const activeFilters=options=>Object.keys(filters).filter(k=>options[k]).map(k=>filters[k])
export const reveal=text=>text.replace(/\r\n?|\n|\t| /g,c=>c===' '?'·':c==='\t'?'⇥':'⟨'+eolName(c)+'⟩')
export const verdict=choice=>choice===1?'Accepted':choice===-1?'Rejected':'Pending'
export const typeOf=c=>!c.old?'Addition':!c.next?'Deletion':'Replacement'

export function report(result,options,choices,only) {
  const ignored=activeFilters(options)
  const output=['Text comparison',result.changes.length+' changes · '+options.level+' comparison',
    'Ignored differences — '+(ignored.join(', ') || 'None'),
    '− Original    + Revised    · Space    ⇥ Tab    ⟨LF⟩ / ⟨CR⟩ / ⟨CRLF⟩ Line ending','']
  for(const row of result.rows) {
    const ids=[...new Set(row.parts.filter(p=>p.id>=0).map(p=>p.id))]
    if(!ids.length && only) continue
    const line=side=>row.parts.map(p=>p.leading?reveal(p.leading)+p[side].slice(p.leading.length):p[side]).join('')
    const old=line('old'),next=line('next')
    if(ids.length) output.push(ids.map(i=>'#'+(i+1)+' '+verdict(choices[i])).join('  '))
    if(old===next) output.push('  '+row.left+' / '+row.right+'  '+old.replace(/[\r\n]+$/,''))
    else {
      if(row.left) output.push('− '+row.left+'  '+readable(old))
      if(row.right) output.push('+ '+row.right+'  '+readable(next))
    }
  }
  return output.join('\n')+'\n'
}
function readable(text) {
  const body=text.replace(/[\r\n]+$/,'')
  const ending=eolName(text.slice(body.length))
  return body.replace(/\t/g,'⇥').replace(/(^ +| +$| {2,})/g,reveal)+(ending?' ⟨'+ending+'⟩':'')
}
