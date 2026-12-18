import {review,compare} from './review.mjs'
import {experience,duration} from './experience.mjs'

function element(tag,text) {
  const el=document.createElement(tag)
  el.textContent=text
  return el
}
const list=values=>values.map(v=>element('li',v))

function timeline(panel,{count,total,notes}) {
  panel.replaceChildren(element('strong',count?'Total experience · '+duration(total):'No dated roles to total yet'),
    element('p','Visible roles only. Start and end months count, with each calendar month counted once.'))
  if(notes.length) {
    const ul=document.createElement('ul')
    ul.append(...list(notes))
    panel.append(ul)
  }
}

export function employment(root,sections) {
  const result=experience(sections)
  for(const panel of root.querySelectorAll('.cv-experience')) timeline(panel,result)
}

export function matching(get,text) {
  const job=get('job').value.trim()
  const {matched,missing,total}=compare(job,text)
  get('clear-job').disabled=!get('job').value
  get('match').textContent=!job?'':total?matched.length+' of '+(matched.length+missing.length)+' terms found':'No comparable terms yet.'
  const terms=get('terms')
  terms.replaceChildren()
  if(total>40) terms.append(element('p','Showing the 40 most frequent terms.'))
  for(const [label,values] of [['Found',matched],['Missing',missing]]) {
    if(!values.length) continue
    const group=document.createElement('div')
    group.className=values===matched?'row cv-matched':'row'
    group.append(...values.map(v=>element('span',v)))
    terms.append(element('strong',label),group)
  }
}

export function reviewPanel(get,version,book) {
  const {snapshot,checks,timeline:dates,ats}=review(version.doc,book)
  const panel=get('snapshot')
  panel.replaceChildren(...snapshot.flatMap(([k,v])=>[element('dt',k),element('dd',v)]))
  if(!snapshot.length) panel.append(element('dd','Add details to see the recruiter preview.'))
  get('checks').replaceChildren(...list(checks.length?checks:['No issues found in the basic writing and contact checks.']))
  get('ats').replaceChildren(...list(ats))
  timeline(get('timeline'),dates)
  get('job').value=version.job
  matching(get,book?.text || '')
}
