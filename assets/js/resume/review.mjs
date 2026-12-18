import {clean,linkFor} from './model.mjs'
import {period,duration,experience} from './experience.mjs'

const ignore=new Set(('a an the and or at to on of in for from it as any if our with you your yours we us they their by this '+
  'that these those within is be are was were will would can could do have has had must should may all other '+
  'such including into about part who what where why how apply new join job role looking seeking duties '+
  'responsibilities requirements qualifications applicant candidate company position ideal ability '+
  'proven strong excellent required preferred desired plus related relevant minimum years year months experience '+
  'using use used skills knowledge work working team environment opportunity successful full time more than also').split(' '))
function tokens(text) {
  return text.normalize('NFKC').match(/\.?[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*(?:\+\+|#)?/gu) || []
}
const key=t=>t.toLowerCase()

// Compare whole terms. Preserve punctuation in C++, C#, .NET and Node.js.
// A term's presence is a writing aid, never a prediction of hiring outcomes.
export function compare(job,text) {
  const terms=new Map(),found=new Set(tokens(text).map(key))
  for(const word of tokens(job)) {
    const k=key(word)
    if(ignore.has(k) || /^\d+$/.test(word) || (word.length===1 && !['C','R'].includes(word))) continue
    const term=terms.get(k) || {word,count:0}
    term.count++
    terms.set(k,term)
  }
  const ranked=[...terms.values()].sort((a,b)=>b.count-a.count).slice(0,40)
  const matched=[],missing=[]
  for(const {word} of ranked) (found.has(key(word))?matched:missing).push(word)
  return {matched,missing,total:terms.size}
}

export function review(doc,book) {
  const name=clean(doc.profile.name),role=clean(doc.profile.role)
  const timeline=experience(doc.sections)
  const snapshot=[],checks=[],ats=[]
  const add=(label,value)=>{if(value) snapshot.push([label,value])}
  const items=k=>doc.sections.filter(s=>s.kind===k && !s.hidden)
    .flatMap(s=>s.entries.filter(e=>!e.hidden && [e.title,e.org,e.body,period(e),e.location,e.url].some(v=>clean(v))))
  const jobs=items('work'),skills=items('skills'),summary=items('summary')
  const results=items('achievements')
  const heading=e=>[e.title,e.org,period(e)].map(clean).filter(Boolean).join(' · ')
  const firstLine=e=>e?.body.split('\n').map(clean).find(Boolean)
  const excerpt=text=>text.length>180?text.slice(0,177).trimEnd()+'…':text
  const evidence=firstLine(results[0]) || firstLine(jobs[0]) || firstLine(items('projects')[0]) || firstLine(items('research')[0])
  add('Candidate',[name,role].filter(Boolean).join(' — '))
  add('Profile',excerpt(clean(summary[0]?.body || '')))
  add('Experience',timeline.count?duration(timeline.total)+' across dated roles':'')
  add('First role listed',jobs.length?heading(jobs[0]):'')
  add('Skills',excerpt(skills.map(e=>clean(e.body)).filter(Boolean).join(' · ')))
  add('Highlight',excerpt(evidence || ''))
  const education=items('education')[0]
  if(education) add('Education',heading(education))
  const project=items('projects')[0] || items('research')[0]
  if(project) add('Project or research',heading(project))
  add('Portfolio',clean(doc.profile.website))

  if(!name) checks.push('Add your full name.')
  if(!linkFor(clean(doc.profile.email),'email')) checks.push('Add a valid email address.')
  if(!linkFor(clean(doc.profile.phone),'phone')) checks.push('Check whether you want to include a reachable phone number.')
  if(!role) checks.push('Add a professional title that fits the target role.')
  if(summary.some(e=>clean(e.body).split(/\s+/).length>80)) checks.push('Consider shortening your profile to a few lines.')
  if(jobs.some(e=>!clean(e.title) || !clean(e.org) || !clean(e.body)))
    checks.push('Check every role for a job title, employer and description.')
  if(!jobs.length && !project && !education) checks.push('Add experience, education or a relevant project.')
  if((jobs.length || results.length) && ![...jobs,...results].some(e=>/\d/.test(e.body)))
    checks.push('Where accurate, give a result or the scale of your work with a number.')
  if(doc.sections.some(s=>!s.hidden && s.entries.some(e=>!e.hidden && e.body.split('\n').some(line=>clean(line).length>300))))
    checks.push('Split long paragraphs into shorter statements to make them easier to scan.')
  if(doc.photo?.show) ats.push('A photo can interfere with parsing. Use the photo-free PDF for automated applications.')
  if(doc.sections.some(s=>s.kind==='custom' && !s.hidden && (!clean(s.label) || clean(s.label)==='Custom section') &&
    s.entries.some(e=>!e.hidden && (heading(e) || clean(e.body))))) ats.push('Give custom sections descriptive headings.')
  if(!book?.text) ats.push('Add visible content and resolve any layout errors before exporting.')
  else {
    ats.push(...book.warnings)
    ats.push('The layout uses one column with selectable text. Check Text order for missing details or misplaced headings.')
  }
  return {snapshot,checks,timeline,ats}
}
