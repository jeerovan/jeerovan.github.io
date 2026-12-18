import {fontCSS,wrap} from '../shared/document.js'
import {clean,kinds,linkFor,papers} from './model.mjs'
import {period} from './experience.mjs'

const meter=document.createElement('canvas').getContext('2d')
const ink='#20252c',muted='#424d58'
const join=(...values)=>values.map(clean).filter(Boolean).join('  ·  ')
const width=(s,format)=>{
  meter.font=fontCSS(format)
  return meter.measureText(s).width
}
function darkEnough(hex) {
  const rgb=hex.match(/\w\w/g).map(n=>parseInt(n,16)/255).map(n=>n<.04045?n/12.92:((n+.055)/1.055)**2.4)
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722<.184
}

// Keep all text, including contact information, in linear document order.
// Group a section heading with its first visible entry during pagination.
function groups(doc,span,warnings) {
  const {profile,style}=doc,header=[],result=[]
  function part(kind,value,options={}) {
    return {kind,value,...options}
  }
  const name=clean(profile.name),role=clean(profile.role)
  if(name) header.push(part('name',name))
  if(role) header.push(part('role',role))
  const contact={font:style.font,size:Math.max(10,style.size-1)}
  let row=[]
  function flush() {
    if(row.length) header.push(part('contact',row.map(r=>r.text).join('  |  '),{links:row}))
    row=[]
  }
  for(const field of ['location','email','phone','website','linkedin']) {
    const text=clean(profile[field])
    if(!text) continue
    const url=field==='location'?'':linkFor(text,field)
    if(!url && !['location','phone'].includes(field)) warnings.add('Check the email and web addresses. Incomplete links appear as plain text.')
    if(width([...row.map(r=>r.text),text].join('  |  '),contact)>span) flush()
    row.push({text,url})
  }
  flush()
  if(header.length || doc.photo?.show) result.push({rows:header,header:true})
  let count=0
  for(const section of doc.sections) {
    if(section.hidden) continue
    let first=true
    for(const e of section.entries) {
      if(e.hidden) continue
      const rows=[]
      const title=join(e.title,e.org),meta=join(period(e),e.location),site=clean(e.url)
      if(title) rows.push(part('title',title))
      if(meta) rows.push(part('meta',meta))
      if(site) {
        const url=linkFor(site)
        if(!url) warnings.add('Check project links. Incomplete addresses appear as plain text.')
        rows.push(part('link',site,{url}))
      }
      for(const line of e.body.split('\n')) {
        let value=clean(line)
        if(e.bullets) value=value.replace(/^[-*•]\s+/,'')
        if(value) rows.push(part(e.bullets?'bullet':'body',value))
      }
      if(!rows.length) continue
      if(first) rows.unshift(part('section',clean(section.label) || kinds[section.kind]))
      result.push({rows,breakBefore:(first && section.breakBefore) || e.breakBefore})
      count+=rows.reduce((n,row)=>n+row.value.length,0)
      if(count>80000 || result.length>300) throw Error('Shorten this résumé or hide some entries before exporting.')
      first=false
    }
  }
  if(result.length && !name) warnings.add('Your name is missing from the contact section.')
  return result
}

export function layout(doc) {
  const {paper,margin,size,leading,template,font}=doc.style
  const [w,h]=papers[paper],span=w-2*margin,bottom=h-margin
  const photo=doc.photo?.show?{size:doc.photo.size,side:doc.photo.side}:null
  const reserve=photo?photo.size+16:0
  const warnings=new Set()
  const compact=template==='Compact',classic=template==='Classic'
  const accent=darkEnough(doc.style.accent)?doc.style.accent:ink
  if(accent!==doc.style.accent) warnings.add('The accent is light. Headings use dark ink for readability.')
  const unit=compact?.62:1
  const formats={
    name:{size:size+(compact?10:15),bold:true,color:classic?ink:accent},
    role:{size:size+2,color:muted,gap:2},
    contact:{size:Math.max(10,size-1),gap:3,color:muted},
    section:{size:size+(compact?1:2),color:accent,bold:true,gap:15},
    title:{bold:true,gap:8},meta:{color:muted,gap:1,size:Math.max(10,size-1)},
    link:{color:accent,gap:2,size:Math.max(10,size-1)},body:{gap:3},bullet:{gap:3}
  }
  const pages=[[]],paragraphs=[],text=[]
  let page=pages[0],y=margin
  function next() {
    if(pages.length===20) throw Error('This résumé exceeds 20 pages. Hide entries or reduce spacing.')
    page=[]
    pages.push(page)
    y=margin
  }
  const rect=(x,top,width,height,color)=>page.push({type:'rect',x,y:top,w:width,h:height,color})
  function linesFor(row) {
    const {kind,value}=row
    const f={font,size,color:ink,bold:false,gap:0,...formats[kind]}
    const header=['name','role','contact'].includes(kind)
    const centered=classic && header
    const lineWidth=header?span-reserve:span
    const left=margin+(header && photo?.side==='left'?reserve:0)
    const indent=kind==='bullet'?13:kind==='section' && compact?9:0
    const step=f.size*(['section','name'].includes(kind)?1.18:leading)
    const parts=wrap(value,f,lineWidth-indent-1)
    return parts.map((s,i)=>{
      const v=kind==='bullet' && i===0?'•  '+s:s
      const x=(kind==='bullet' && !i)?0:indent
      const measure=width(v,f)
      const links=[]
      if(row.url) links.push({x:0,w:measure,url:row.url})
      // A portfolio domain can also occur in the email address just before it.
      let offset=0
      for(const link of row.links || []) {
        const at=s.indexOf(link.text,offset)
        if(at>=0) offset=at+link.text.length
        if(!link.url) continue
        if(at>=0) links.push({x:width(s.slice(0,at),f),w:width(link.text,f),url:link.url})
        else if(row.links.length===1) links.push({x:0,w:measure,url:link.url})
      }
      const gap=i?0:f.gap*unit
      const op={type:'text',value:v,x:left+(centered?(lineWidth-measure)/2:x),size:f.size,font,bold:f.bold,
        color:f.color,width:measure,links}
      return {op,gap,step,kind,first:i===0,last:i===parts.length-1}
    })
  }

  for(const group of groups(doc,span-reserve,warnings)) {
    const lines=group.rows.flatMap(linesFor)
    const height=lines.reduce((n,line)=>n+line.gap+line.step,0)
    const firstBody=lines.findIndex(l=>['bullet','body'].includes(l.kind))
    const minLines=lines.slice(0,Math.min(lines.length,Math.max(3,firstBody+1)))
    const minimum=minLines.reduce((n,line)=>n+line.gap+line.step,0)
    // Move short entries as a unit. Split a long entry only when needed.
    if(page.length && (group.breakBefore || y+minimum>bottom || (height<(bottom-margin)*.36 && y+height>bottom))) next()
    for(const [i,row] of group.rows.entries()) {
      paragraphs.push({...row,...formats[row.kind],breakBefore:i===0 && group.breakBefore && paragraphs.length>0})
      text.push((row.kind==='bullet'?'• ':'')+row.value)
    }
    for(const line of lines) {
      const {op,kind,gap,step}=line
      if(y+gap+step>bottom && page.length) next()
      if(page.length) y+=gap
      op.y=y
      if(kind==='section' && line.first) {
        if(compact) rect(margin,y+2,3,op.size,doc.style.accent)
        else if(!classic && line.last && op.width<span-24) rect(margin+op.width+10,y+op.size*.72,span-op.width-10,.8,doc.style.accent)
      }
      page.push(op)
      if(classic && kind==='section' && line.last) rect(margin,y+op.size+1.8,span,.8,doc.style.accent)
      y+=step
    }
    if(group.header && photo) {
      const {side,size}=photo
      pages[0].push({type:'image',name:'portrait',x:side==='left'?margin:w-margin-size,y:margin,w:size,h:size})
      if(page===pages[0]) y=Math.max(y,margin+size)
    }
    text.push('')
  }
  if(pages.length>1 && page.filter(op=>op.type==='text').length<=4)
    warnings.add('Only a few lines reach the last page. Check the spacing or try Fit one page.')
  return {pages,w,h,photo,assets:{},paragraphs,text:text.join('\n').trim(),warnings:[...warnings]}
}

export function fit(doc) {
  const s=doc.style
  for(let i=0;i<=12;i++) {
    const style={...s,margin:Math.max(36,s.margin-i*3),leading:Math.max(1.15,+(s.leading-i*.04).toFixed(2)),
      size:Math.max(10,s.size-Math.floor(i/2)*.5)}
    if(layout({...doc,style}).pages.length===1) return style
  }
  return null
}
