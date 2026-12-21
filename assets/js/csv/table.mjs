import {csv} from '../shared/table.mjs'

export const maxLength=32000000,maxCells=2000000,maxRows=200001

function detect(text) {
  const counts=new Map([['\t',0],[',',0],[';',0],['|',0]])
  let quoted=false,start=true
  for(const c of text.slice(0,32000).replace(/^[\uFEFF \r\n]+/,'')) {
    if(c==='"'&&(quoted||start)) quoted=!quoted
    start=counts.has(c)||c==='"'
    if(quoted) continue
    if(c==='\n'||c==='\r') break
    // Tabs from the clipboard separate cells even when values contain many commas.
    if(c==='\t') return c
    if(counts.has(c)) counts.set(c,counts.get(c)+1)
  }
  const [sep,count]=[...counts].sort((a,b)=>b[1]-a[1])[0]
  return count?sep:','
}

export function checkSize(count,width) {
  if(!width || !count) throw Error('No cells found. Try copying the table again.')
  if(count>maxRows || width>256 || width*count>maxCells)
    throw Error('Use up to 200,000 rows, 256 columns and 2 million cells per table.')
}

export function rectangle(input) {
  const width=input.reduce((w,row)=>Math.max(w,row.length),0)
  checkSize(input.length,width)
  return input.map(row=>Array.from({length:width},(_,i)=>row[i]??''))
}

export function readText(text,sep='') {
  if(!text.trim()) throw Error('Paste some rows or choose a file.')
  sep=sep||detect(text)
  const data=csv(text,sep,maxRows,{keepBlank:true,maxLength,maxCells,allowBareQuotes:sep==='\t'})
  return {sep,rows:rectangle(data),uneven:data.some(r=>r.length!==data[0].length)}
}

// Protect text that spreadsheet apps may treat as a formula. Keep signed numeric values usable.
const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
export function writeCSV(rows,sep,safe) {
  function quote(value) {
    if(safe && (/^\s*[=+@-]/.test(value)||/^[\t\n\r]/.test(value))&&!numeric.test(value.trim())) value="'"+value
    return value.includes(sep)||/["\n\r]/.test(value)?'"'+value.replaceAll('"','""')+'"':value
  }
  return rows.map(row=>row.map(quote).join(sep)).join('\r\n')
}

export function uniqueNames(header) {
  const used=new Set()
  return header.map((name,i)=>{
    const base=name.replaceAll('\0','').trim()||'Column '+(i+1)
    let current=base,id=2
    while(used.has(current.toLowerCase())) current=base+'_'+id++
    used.add(current.toLowerCase())
    return current
  })
}

export function view(rows,{term='',column=-1,sort=-1,direction=1,match='contains'}={}) {
  const list=[],key=term.toLowerCase()
  const hit=value=>match==='empty'?!value.trim():match==='equals'?value.toLowerCase()===key:value.toLowerCase().includes(key)
  rows.forEach((row,i)=>{
    if((!key && match!=='empty') || (column<0?row.some(hit):hit(row[column]))) list.push(i)
  })
  if(sort>=0) {
    const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
    list.sort((a,b)=>{
      const x=rows[a][sort],y=rows[b][sort]
      return direction*(numeric.test(x)&&numeric.test(y)?Number(x)-Number(y):collator.compare(x,y))
    })
  }
  return list
}

export function summary(rows,indices,j) {
  if(j<0) return 'Select a column for statistics, sorting and column operations.'
  const distinct=new Set()
  let blank=0,n=0,sum=0,low=Infinity,high=-Infinity
  for(const i of indices) {
    const value=rows[i][j].trim()
    if(!value) {blank++;continue}
    distinct.add(value)
    if(!numeric.test(value)||!Number.isFinite(Number(value))) continue
    n++;sum+=Number(value)
    low=Math.min(low,Number(value));high=Math.max(high,Number(value))
  }
  const fmt=value=>value.toLocaleString('en-US',{maximumFractionDigits:6})
  let text=fmt(distinct.size)+' distinct · '+fmt(blank)+' empty'
  if(n) text+=' · '+fmt(n)+' numeric · Sum '+fmt(sum)+' · Average '+fmt(sum/n)+' · Min '+fmt(low)+' · Max '+fmt(high)
  return text
}

export function clean(rows,action,column,find='',replacement='') {
  const seen=new Set()
  return rows.flatMap(row=>{
    if(action==='blank') return row.some(value=>value.trim())?[row]:[]
    if(action==='unique') {
      const key=column<0?JSON.stringify(row):row[column]
      if(seen.has(key)) return []
      seen.add(key)
      return [row]
    }
    return [row.map((v,i)=>column>=0&&i!==column?v:action==='trim'?v.trim():v.split(find).join(replacement))]
  })
}
