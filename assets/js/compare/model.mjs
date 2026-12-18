import {matches} from './matches.mjs'

export const maxBytes=1000000
export const maxLines=20000
export const filters={space:'Whitespace',blank:'Blank lines',ending:'Line endings',case:'Case'}
export const eolName=end=>({'\r\n':'CRLF','\n':'LF','\r':'CR'}[end] || '')
export const normalize=text=>text.replace(/\r\n?/g,'\n')
export const bytesOf=text=>new TextEncoder().encode(text).length

// HTML textareas normalize newlines. Keep the actual source separately and
// splice only the edited interval, preserving untouched mixed line endings.
export function editSource(source,value) {
  const old=normalize(source)
  if(old===source) return value
  let from=0,tail=0
  while(from<old.length && old[from]===value[from]) from++
  while(tail<Math.min(old.length,value.length)-from && old.at(-1-tail)===value.at(-1-tail)) tail++
  const end=old.length-tail
  const eol=source.match(/\r\n?|\n/)?.[0] || '\n'
  let startRaw=from,endRaw=end,pos=0,extra=0
  while((pos=source.indexOf('\r\n',pos))!==-1 && pos-extra<end) {
    if(pos-extra<from) startRaw++
    endRaw++
    pos+=2
    extra++
  }
  return source.slice(0,startRaw)+value.slice(from,value.length-tail).replaceAll('\n',eol)+source.slice(endRaw)
}

export function validate(text) {
  if(text.length>maxBytes || bytesOf(text)>maxBytes) throw Error('Keep each text within 1 MB.')
  if(/[\0-\x08\x0E-\x1F]/.test(text)) throw Error('Choose a PDF, plain text or source code file.')
  let count=0
  for(const ending of text.matchAll(/\r\n?|\n/g)) if(++count>=maxLines && ending.index+ending[0].length<text.length)
    throw Error('Use at most 20,000 lines per version.')
}
export async function readText(file) {
  if(file.size>maxBytes) throw Error('Choose a text file up to 1 MB.')
  const data=new Uint8Array(await file.arrayBuffer())
  const encoding=data[0]===255 && data[1]===254?'utf-16le':data[0]===254 && data[1]===255?'utf-16be':'utf-8'
  let text
  try {text=new TextDecoder(encoding,{fatal:true}).decode(data)}
  catch {throw Error('Choose UTF-8 text or Unicode text with a UTF-16 byte order mark.')}
  validate(text)
  return text
}

function key(text,options) {
  if(options.space) text=text.replace(/\s+/gu,'')
  return options.case?text.toLowerCase():text
}
function lines(text,options) {
  const result=[]
  for(const match of text.matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)) {
    if(!match[0]) continue
    const [,body,end]=match
    result.push({body,end,key:key(body,options),skip:options.blank && !body.trim()})
  }
  return result
}
function indexes(all) {
  const active=[]
  for(const [i,line] of all.entries()) if(!line.skip) active.push(i)
  return active
}
function alignLines(a,b,budget) {
  const left=indexes(a),right=indexes(b),pairs=[]
  const equal=matches(left.map(i=>a[i].key),right.map(i=>b[i].key),budget)
  let x=0,y=0
  for(const [i,j] of [...equal,[left.length,right.length]]) {
    const stopA=left[i]??a.length,stopB=right[j]??b.length
    while(x<stopA || y<stopB) {
      const skipA=x<stopA && a[x].skip,skipB=y<stopB && b[y].skip
      pairs.push([x<stopA && (!skipB || skipA)?x++:null,y<stopB && (!skipA || skipB)?y++:null])
    }
    if(x<a.length && y<b.length) pairs.push([x++,y++])
  }
  return pairs
}
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null
function tokens(text,level) {
  if(level==='character') return graphemes?Array.from(graphemes.segment(text),v=>v.segment):Array.from(text)
  return text.match(/[\p{L}\p{M}\p{N}_]+|\s+|[^\s\p{L}\p{M}\p{N}_]+/gu) || []
}
function inside(a,b,options,budget,add) {
  if(a.key===b.key || !a.body || !b.body) return add(a.body,b.body,a.key!==b.key)
  if(a.body.length+b.body.length>150000) {
    // Strip complete shared words before tokenizing a very long paragraph.
    const l=a.body,r=b.body,n=Math.min(l.length,r.length)
    let start=0,tail=0
    for(let i=0;i<n && l[i]===r[i];i++) if(l[i]===' ') start=i+1
    for(let i=1;i<=n-start && l.at(-i)===r.at(-i);i++) if(l.at(-i)===' ') tail=i
    if(start || tail) {
      const first=l.slice(0,start),last=l.slice(l.length-tail)
      const center=body=>({body,key:key(body,options)})
      add(first,first,false)
      inside(center(l.slice(start,l.length-tail)),center(r.slice(start,r.length-tail)),options,budget,add)
      add(last,last,false)
      return
    }
    budget.coarse=true
    return add(l,r,true)
  }
  if(budget.left<=0) {
    budget.coarse=true
    return add(a.body,b.body,true)
  }
  const left=tokens(a.body,options.level),right=tokens(b.body,options.level)
  const keys=list=>list.map(t=>key(t,options))
  const equal=matches(keys(left),keys(right),budget)
  let x=0,y=0
  for(const [i,j] of [...equal,[left.length,right.length]]) {
    const old=left.slice(x,i).join(''),next=right.slice(y,j).join('')
    if(old || next) add(old,next,key(old,options)!==key(next,options))
    if(i<left.length) add(left[i],right[j],false)
    x=i+1
    y=j+1
  }
}

// Each change carries exact UTF-16 offsets for applying it in either direction.
// Ignored characters remain in their source, including the original merge base.
export function compare(original,revised,options={}) {
  validate(original)
  validate(revised)
  const a=lines(original,options),b=lines(revised,options)
  const budget={left:1500000,coarse:false}
  const pairs=alignLines(a,b,budget),rows=[],changes=[]
  let x=0,y=0,leading=''
  for(const [index,[i,j]] of pairs.entries()) {
    const left=a[i],right=b[j],parts=[]
    const row={left:i===null?0:i+1,right:j===null?0:j+1,parts}
    rows.push(row)
    function add(old,next,changed) {
      if(!old && !next) return
      const id=changed?changes.length:-1
      if(changed) changes.push({id,x,y,old,next,row:index})
      const prior=parts.at(-1)
      if(prior?.id===id) {prior.old+=old;prior.next+=next}
      else parts.push({old,next,id})
      x+=old.length
      y+=next.length
    }
    if(!left || !right) {
      const line=left || right
      const carry=leading && index+1<pairs.length
      const raw=leading+line.body+(carry?'':line.end)
      add(left?raw:'',right?raw:'',!line.skip)
      if(leading) {
        parts[0].leading=leading
        leading=carry?line.end:''
      }
      continue
    }
    if(left.skip && right.skip) {
      add(left.body+left.end,right.body+right.end,false)
      continue
    }
    const different=left.key!==right.key
    // At an unterminated last line, give each subsequent insertion or
    // deletion its own leading separator so any subset can stand alone.
    if(index+1<pairs.length && (!left.end || !right.end)) leading=left.end || right.end
    const ending=left.end!==right.end && !options.ending
    if(options.level==='line' && !leading && !options.ending)
      add(left.body+left.end,right.body+right.end,different || ending)
    else {
      if(options.level==='line') add(left.body,right.body,different)
      else inside(left,right,options,budget,add)
      if(!leading) add(left.end,right.end,ending)
    }
  }
  return {rows,changes,coarse:budget.coarse}
}

export function merge(source,changes,choices) {
  const result=[]
  let pos=0
  for(const c of changes) {
    if(choices[c.id]!==1) continue
    result.push(source.slice(pos,c.x),c.next)
    pos=c.x+c.old.length
  }
  result.push(source.slice(pos))
  return result.join('')
}
export function applyChange(source,change,toLeft) {
  const {old,next,x,y}=change
  const start=toLeft?x:y
  const text=source.slice(0,start)+(toLeft?next:old)+source.slice(start+(toLeft?old:next).length)
  validate(text)
  return text
}
