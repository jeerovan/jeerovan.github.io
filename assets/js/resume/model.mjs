import {periodFields,validMonth} from './experience.mjs'

export const profileFields={name:'Full name',role:'Professional title',email:'Email',phone:'Phone',location:'City / region',website:'Portfolio or website',linkedin:'LinkedIn URL'}
export const kinds={summary:'Summary',work:'Experience',education:'Education',skills:'Skills',projects:'Projects',
  achievements:'Key achievements',certs:'Certifications',volunteer:'Volunteering',languages:'Languages',
  research:'Research',publications:'Publications',teaching:'Teaching',awards:'Awards',custom:'Custom section'}
export const titles={
  work:['Job title','Employer'],education:['Degree or qualification','School or university'],
  projects:['Project','Team or tools'],certs:['Certification','Issued by'],
  research:['Research topic','Institution or lab'],publications:['Publication title','Journal or publisher'],
  teaching:['Course or position','Institution'],awards:['Award','Awarded by'],
  volunteer:['Role','Organization'],custom:['Title','Organization or context']
}
export const styles={Classic:{font:'Serif',accent:'#243044'},Modern:{font:'Sans',accent:'#205448'},Compact:{font:'Sans',accent:'#254979'}}
export const fonts={Sans:'Arial',Serif:'Times New Roman',Mono:'Courier New'}
export const papers={A4:[595.28,841.89],Letter:[612,792]}
export const sizes={size:[10,13],margin:[36,72],leading:[1.15,1.6]}
export const defaults={template:'Modern',...styles.Modern,paper:'A4',size:11,margin:46,leading:1.32}
export const limits={versions:20,sections:24,entries:60,body:12000,file:8388608}
export const projectType='Jeerovan Resume 1'
export const starters={professional:'Professional',graduate:'Graduate',technical:'Technical',executive:'Executive',
  change:'Career change',portfolio:'Project-based',academic:'Academic'}
const orders={
  professional:['summary','work','skills','education'],graduate:['education','projects','work','skills'],
  technical:['skills','work','projects','education'],executive:['summary','achievements','work','education'],
  change:['summary','skills','achievements','work','education'],portfolio:['summary','projects','skills','work'],
  academic:['education','research','publications','teaching','awards']
}
export function arrange(sections,type) {
  const order=orders[type]
  const result=order.flatMap(kind=>{
    const existing=sections.filter(s=>s.kind===kind)
    if(existing.length) return existing
    const block=section(kind)
    if(type==='portfolio' && kind==='summary') block.label='Portfolio'
    if(type==='change' && kind==='skills') block.label='Transferable skills'
    if(type==='executive' && kind==='summary') block.label='Leadership summary'
    return [block]
  })
  return result.concat(sections.filter(s=>!order.includes(s.kind)))
}

export function entry(kind,values={}) {
  return {title:'',org:'',dates:'',location:'',url:'',body:'',
    bullets:['work','projects','volunteer','achievements','research'].includes(kind),
    hidden:false,breakBefore:false,...(kind==='work'?periodFields(values.dates):{}),...values}
}
export function section(kind,items=[{}]) {
  return {kind,label:kinds[kind],hidden:false,breakBefore:false,entries:items.map(values=>entry(kind,values))}
}
export function create(starter='blank') {
  const profile=Object.fromEntries(Object.keys(profileFields).map(k=>[k,'']))
  const doc={title:starter==='blank'?'Untitled résumé':starters[starter]+' sample',profile,photo:null,style:{...defaults},sections:[]}
  if(starter==='blank') {
    doc.sections=['summary','work','education','skills'].map(k=>section(k))
    return doc
  }
  Object.assign(profile,{name:'Maya Thomas',role:'Operations Analyst',location:'Kochi, India',email:'maya@example.com',website:'example.com/maya'})
  const school={title:'BSc in Statistics',org:'Lakeview College',location:'Kochi',dates:'2017 – 2020'}
  const project={title:'Neighbourhood bus tracker',org:'Python, SQLite',url:'example.com/bus-tracker',
    body:'Mapped 4,800 bus arrivals to find gaps in evening service across 12 routes.\nPublished a weekly report that volunteers used to propose two new stops.'}
  const skills={body:'Analysis: SQL, Excel, Python, Tableau\nMethods: Forecasting, inventory planning, process mapping\nLanguages: English, Malayalam'}
  const graduate=starter==='graduate',technical=starter==='technical'
  const work=[
    {title:'Operations Analyst',org:'Juniper Supply Co.',location:'Kochi',dates:'Apr 2023 – Present',
      body:'Built a weekly stock report for 14 stores, reducing urgent transfers by 23% in six months.\nPartnered with purchasing teams to cut the time spent reviewing orders from two days to four hours.\nTrained 18 store leads to identify stock shortages before the weekend rush.'},
    {title:'Inventory Coordinator',org:'Harbour Market',location:'Kochi',dates:'Jul 2020 – Mar 2023',
      body:'Reconciled 1,200 product records across three warehouses and corrected 240 duplicate listings.\nDesigned a cycle count schedule that raised inventory accuracy from 91% to 98%.'}
  ]
  if(graduate) {
    profile.role='Statistics Graduate'
    Object.assign(doc.style,{template:'Classic',...styles.Classic})
    doc.sections=[section('education',[{...school,dates:'2023 – 2026',body:'Coursework in regression, survey methods and statistical computing.'}]),
      section('projects',[project]),section('work',[{title:'Data Intern',org:'Harbour Market',dates:'May 2025 – Jul 2025',body:'Reviewed sales records for 600 products and built a weekly dashboard for store leads.'}]),
      section('skills',[{body:'Python, SQL, Excel, Tableau, survey design'}]),
      section('volunteer',[{title:'Peer Tutor',org:'Lakeview College',dates:'2024 – 2026',body:'Led 24 introductory statistics sessions for a group of 15 first-year students.'}])]
    doc.sections[2].label='Internships'
  } else if(technical) {
    profile.role='Data Engineer'
    Object.assign(doc.style,{template:'Compact',...styles.Compact,margin:40,leading:1.22})
    doc.sections=[section('skills',[{body:'Languages: Python, SQL, TypeScript\nData: PostgreSQL, dbt, Airflow, Kafka\nInfrastructure: Docker, Linux, Terraform'}]),
      section('projects',[project,{title:'Order reconciliation service',org:'Python, PostgreSQL',url:'example.com/orders',
        body:'Matched orders across three sources using retry-safe imports and daily integrity checks.\nAdded tests for partial refunds and out-of-order events.'}]),
      section('work',[{title:'Data Engineer',org:'Juniper Supply Co.',dates:'Jan 2022 – Present',body:'Reduced nightly import time from 96 to 28 minutes by processing only changed records.\nSet up data quality checks for 36 reporting tables and documented recovery steps.'}]),section('education',[school])]
  } else if(starter==='executive') {
    profile.role='Director of Operations'
    doc.sections=[
      section('summary',[{body:'Retail operations leader responsible for 120 stores, three warehouses and a team of 85 across two regions.'}]),
      section('achievements',[{body:'Reduced annual distribution costs by 14% while opening 18 stores.\nRaised on-time delivery from 87% to 96% by redesigning warehouse shifts.'}]),
      section('work',[
        {title:profile.role,org:'Juniper Supply Co.',dates:'Feb 2021 – Present',body:'Introduced common delivery targets for two regions and reviewed outcomes with eight area managers.'},
        {title:'Regional Manager',org:'Harbour Market',dates:'Jul 2014 – Jan 2021',body:'Opened six sites on schedule and promoted four supervisors to store managers.'}]),
      section('education',[{title:'MBA in Operations',org:'Lakeview College',dates:'2012 – 2014'}])]
    doc.sections[0].label='Leadership summary'
  } else if(starter==='change') {
    profile.role='Business Analyst'
    doc.sections=[
      section('summary',[{body:'Retail operations specialist moving into business analysis, with experience interviewing users, mapping processes and testing reporting tools.'}]),
      section('skills',[{body:'Requirements gathering, SQL, Excel, process mapping, user acceptance testing'}]),
      section('achievements',[{body:'Interviewed 14 store leads and turned their feedback into 12 reporting requirements.\nTested a new ordering workflow with 26 users before rollout.'}]),
      section('work',work),section('education',[school])]
    doc.sections[1].label='Transferable skills'
  } else if(starter==='portfolio') {
    profile.role='Independent Data Consultant'
    doc.sections=[
      section('summary',[{body:'Selected analytics tools for community transport and retail teams. Each case study includes the dataset, approach and results.'}]),
      section('projects',[project,{title:'Stock planning dashboard',org:'Juniper Supply Co.',url:'example.com/stock',
        body:'Built a weekly forecast for 14 stores and trained the purchasing team to investigate outliers.'}]),
      section('skills',[{body:'Python, SQL, Tableau, SQLite, data visualization, stakeholder interviews'}]),
      section('work',[{title:'Data Consultant',org:'Independent',dates:'Aug 2020 – Present',body:'Delivered 16 projects for eight clients across retail and transport.'}])]
    doc.sections[0].label='Portfolio'
  } else if(starter==='academic') {
    profile.role='Researcher in Applied Statistics'
    Object.assign(doc.style,{template:'Classic',...styles.Classic})
    doc.sections=[
      section('education',[{title:'PhD in Statistics',org:'Lakeview College',dates:'2020 – 2025',body:'Dissertation on estimating passenger waiting times from incomplete transit data.'},school]),
      section('research',[{title:'Urban mobility research fellow',org:'Coastal Transit Lab',dates:'2025 – Present',body:'Developed a sampling method to estimate waiting times across 12 routes.'}]),
      section('publications',[{title:'Sampling gaps in transit records',org:'Journal of Local Mobility',dates:'2025',body:'Thomas, M. and Rao, S. Vol. 14, pp. 82–95.',url:'example.com/transit-paper'}]),
      section('teaching',[{title:'Teaching assistant, Regression Analysis',org:'Lakeview College',dates:'2022 – 2024',body:'Led weekly labs for 35 students and designed four practice datasets.'}]),
      section('awards',[{title:'Doctoral Research Award',org:'Lakeview College',dates:'2024'}])]
  } else {
    doc.sections=[section('summary',[{body:'Operations analyst with six years in retail inventory. I turn store data into purchasing decisions that keep shelves stocked and reduce last-minute transfers.'}]),
      section('work',work),section('education',[school]),section('skills',[skills]),
      section('certs',[{title:'Certificate in Supply Planning',org:'Lakeview College',dates:'2024'}])]
  }
  doc.sections=arrange(doc.sections,starter)
  return doc
}

export function clean(value) {
  return value.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim()
}
export function linkFor(value,kind='url') {
  if(!value) return ''
  if(kind==='phone') {
    const digits=value.replace(/[(). -]/g,'')
    return /^\+?\d{6,16}$/.test(digits)?'tel:'+digits:''
  }
  if(kind==='email') return /^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(value)?'mailto:'+value:''
  if(!/^(?:https?:\/\/)?[^\s:/@]+\.[^\s/@]+(?:[/?#][^\s]*)?$/i.test(value)) return ''
  try {
    const url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value)
    return ['http:','https:'].includes(url.protocol) && !url.username && !url.password?url.href:''
  } catch {return ''}
}

// Build an allowlisted copy so imported keys never become selectors or markup.
const invalid=()=>{throw Error('Choose a valid Jeerovan résumé project.')}
function string(value,max=160,multi=false) {
  if(typeof value!=='string' || value.length>max || (!multi && /[\r\n]/.test(value))) invalid()
  return value
}
function list(items,max) {
  if(!Array.isArray(items) || !items.length || items.length>max) invalid()
  return items
}
function choice(val,options) {
  if(typeof val!=='string' || !Object.hasOwn(options,val)) invalid()
  return val
}
function flags(source,target,keys) {
  for(const key of keys) {
    if(typeof source[key]!=='boolean') invalid()
    target[key]=source[key]
  }
}
export const fieldLimit=k=>k==='body'?limits.body:['url','website','linkedin'].includes(k)?500:160
function restorePhoto(raw) {
  if(raw==null) return null
  const data=string(raw.data,320000)
  if(!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(data)) invalid()
  const photo={data,shape:choice(raw.shape,{circle:1,square:1,rounded:1}),side:choice(raw.side,{left:1,right:1})}
  flags(raw,photo,['show'])
  for(const [k,min,max] of [['x',0,100],['y',0,100],['zoom',1,4],['size',48,108]]) {
    if(!Number.isFinite(raw[k]) || raw[k]<min || raw[k]>max) invalid()
    photo[k]=raw[k]
  }
  return photo
}
function restore(raw) {
  const doc=create()
  doc.photo=restorePhoto(raw.photo)
  doc.title=string(raw.title,80)
  for(const k in profileFields) doc.profile[k]=string(raw.profile[k],fieldLimit(k))
  const s=raw.style
  const template=choice(s.template,styles),font=choice(s.font,fonts),paper=choice(s.paper,papers)
  if(!/^#[\da-f]{6}$/i.test(string(s.accent))) invalid()
  Object.assign(doc.style,{template,font,paper,accent:s.accent})
  for(const [k,[min,max]] of Object.entries(sizes)) {
    if(!Number.isFinite(s[k]) || s[k]<min || s[k]>max) invalid()
    const factor=k==='size'?2:k==='leading'?100:1
    if(Math.round(s[k]*factor)/factor!==s[k]) invalid()
    doc.style[k]=s[k]
  }
  doc.sections=list(raw.sections,limits.sections).map(block=>{
    const s=section(choice(block.kind,kinds))
    s.label=string(block.label,80)
    flags(block,s,['hidden','breakBefore'])
    s.entries=list(block.entries,limits.entries).map(item=>{
      const e=entry(s.kind)
      if(titles[s.kind]) {
        for(const k of ['title','org','location','dates','url']) e[k]=string(item[k],fieldLimit(k))
      }
      e.body=string(item.body,fieldLimit('body'),true)
      if(s.kind==='work') {
        if(item.structured===undefined) Object.assign(e,periodFields(e.dates))
        else {
          flags(item,e,['structured','current'])
          for(const k of ['start','end']) {
            e[k]=string(item[k],7)
            if(e[k] && !validMonth(e[k])) invalid()
          }
        }
      }
      flags(item,e,['hidden','breakBefore','bullets'])
      return e
    })
    return s
  })
  return doc
}

export function readProject(text) {
  try {
    if(new TextEncoder().encode(text).length>limits.file) invalid()
    const raw=JSON.parse(text)
    if(raw.type!==projectType) invalid()
    const versions=list(raw.versions,limits.versions).map(restore)
    if(!Number.isInteger(raw.active) || !versions[raw.active]) invalid()
    return {versions,active:raw.active}
  } catch {invalid()}
}
export function project(versions,active) {
  const blob=new Blob([JSON.stringify({type:projectType,versions,active})],{type:'application/json'})
  if(blob.size>limits.file) throw Error('Project exceeds 8 MB. Save a smaller set of versions.')
  return blob
}
