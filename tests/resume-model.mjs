import assert from 'node:assert/strict'
import {arrange,create,starters,entry,section,project,readProject} from '../assets/js/resume/model.mjs'
import {duration,experience,period} from '../assets/js/resume/experience.mjs'
import {compare,review} from '../assets/js/resume/review.mjs'

const now=new Date(2025,5,10)
const role=(start,end,extra={})=>({title:'Analyst',start,end,current:!end,...extra})
const count=(...items)=>experience([section('work',items)],now)
assert.equal(count(role('2024-02','2024-02')).total,1)
assert.equal(count(role('2025-04','')).total,3)
assert.equal(count(role('2025-04','2026-01')).total,3)
assert.equal(count(role('2026-04','')).total,0)
assert.equal(count(role('2024-05','2024-02')).total,0)
assert.equal(count(role('2024-05','2025-02',{hidden:true})).total,0)
const timeline=count(role('2023-01','2023-12'),role('2023-02','2023-04'),role('2023-11','2024-02'),role('2024-06','2024-06'))
assert.equal(timeline.total,15)
assert.equal(duration(timeline.total),'1 year 3 months')
assert.match(timeline.notes.join(' '),/overlaps/)
assert.match(timeline.notes.join(' '),/Gap of 3 months from Mar 2024 to May 2024/)
assert.equal(period(entry('work',{dates:'Sep 2022 – Present'})),'Sep 2022 – Present')
assert.equal(period(entry('work',{dates:'Spring 2022'})),'Spring 2022')
assert.deepEqual(compare('C C++ SQL Java .NET C# Node.js Python python','JavaScript PostgreSQL C++ C# .NET Node.js python'),{
  matched:['Python','C++','.NET','C#','Node.js'],missing:['C','SQL','Java'],total:8
})
const docs=Object.keys(starters).map(create)
assert.equal(docs.length,7)
assert.deepEqual(readProject(await project(docs,0).text()).versions,docs)
const doc=docs[0]
const existing=doc.sections.find(s=>s.kind==='work')
const sorted=arrange(doc.sections,'technical')
assert.equal(sorted[1],existing)
assert.equal(sorted[0].kind,'skills')
assert.equal(doc.sections[0].kind,'summary')
existing.hidden=true
const r=review(doc,{text:'example',warnings:[]})
assert.equal(r.timeline.total,0)
assert(!JSON.stringify(r.snapshot).includes('Juniper'))
const old=JSON.parse(await project([doc],0).text())
delete old.versions[0].photo
const oldEntry=old.versions[0].sections[1].entries[0]
for(const key of ['structured','current','start','end']) delete oldEntry[key]
assert.equal(readProject(JSON.stringify(old)).versions[0].sections[1].entries[0].start,'2023-04')
old.versions[0].photo={data:'https://example.com/portrait.jpg'}
assert.throws(()=>readProject(JSON.stringify(old)),/valid/)
console.log('Calendar coverage, old projects, template round trips, recruiter preview and term matching passed')
