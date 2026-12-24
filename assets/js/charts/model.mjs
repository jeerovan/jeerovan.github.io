import {readText,rectangle,uniqueNames,maxLength,checkSize} from '../csv/table.mjs'

export function number(value){
  const text=value.trim()
  if(!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null
  const n=Number(text.replaceAll(',',''))
  return Number.isFinite(n)?n:null
}

function fromJSON(text){
  let list
  try{list=JSON.parse(text)}catch{throw Error('Invalid JSON. Use an array of objects or rows.')}
  if(!Array.isArray(list)||!list.length) throw Error('Choose a JSON array of objects or rows.')
  let table
  if(list.every(Array.isArray)) table=list
  else{
    const keys=new Set()
    for(const row of list){
      if(!row||typeof row!=='object'||Array.isArray(row)) throw Error('Use flat JSON objects with consistent keys.')
      for(const key of Object.keys(row)) keys.add(key)
    }
    const headers=[...keys]
    checkSize(list.length+1,headers.length)
    table=[headers,...list.map(o=>headers.map(k=>Object.hasOwn(o,k)?o[k]:''))]
  }
  return rectangle(table).map(row=>row.map(value=>{
    if(value&&typeof value==='object') throw Error('Use flat JSON objects without nested values.')
    return String(value??'')
  }))
}

export function dataset(text,header=true){
  if(text.length>maxLength) throw Error('Choose a smaller table.')
  const rows=(text.trimStart().startsWith('[')?fromJSON(text):readText(text).rows)
    .filter(row=>row.some(cell=>cell.trim()))
  if(!rows.length||rows[0].length<2) throw Error('Use at least two columns for labels and values.')
  const headers=uniqueNames(header?rows.shift():rows[0].map(()=>''))
  if(!rows.length) throw Error('Add at least one data row below the headings.')
  const series=headers.map((_,i)=>i).filter(i=>rows.some(row=>number(row[i])!==null))
  if(!series.length) throw Error('Include a numeric column. Use a dot for decimals.')
  return {rows,headers,series}
}
export const circular=kind=>kind==='pie'||kind==='doughnut'
export function plot(data,{x,ys,kind,group='none',sort='original',limit=0}){
  const scatter=kind==='scatter'
  if(scatter&&!data.series.includes(x)) throw Error('Choose a numeric column for the X axis.')
  if(!ys.length) throw Error('Select at least one numeric series.')
  if(circular(kind)) ys=ys.slice(0,1)
  const buckets=new Map()
  let missing=0,skipped=0
  const rows=[]
  for(const source of data.rows){
    const label=scatter?number(source[x]):source[x].trim()||'(blank)'
    if(label===null){skipped++;continue}
    const values=ys.map(y=>number(source[y]))
    missing+=values.filter(n=>n===null).length
    if(group==='none'||scatter) rows.push([label,...values])
    else{
      if(!buckets.has(label)) buckets.set(label,ys.map(()=>({total:0,n:0})))
      const items=buckets.get(label)
      values.forEach((n,i)=>{
        if(n!==null){items[i].total+=n;items[i].n++}
      })
    }
  }
  for(const [label,items] of buckets){
    rows.push([label,...items.map(({total,n})=>!n?null:group==='average'?total/n:total)])
  }
  if(sort!=='original') rows.sort((a,b)=>{
    if(a[1]===null||b[1]===null) return Number(a[1]===null)-Number(b[1]===null)
    return (a[1]-b[1])*(sort==='desc'?-1:1)
  })
  if(limit>0&&rows.length>limit) rows.length=limit
  if(!rows.some(row=>row.slice(1).some(n=>n!==null))) throw Error('No numbers found for the selected columns.')
  if(circular(kind)){
    if(rows.some(row=>row[1]<0)) throw Error('Pie and doughnut charts cannot show negative values. Choose a bar chart.')
    if(!rows.some(row=>row[1]>0)) throw Error('Include at least one positive value.')
  }
  if(rows.length*ys.length>10000) throw Error('Showing over 10,000 points. Group categories or limit the number of rows.')
  return {headers:[x,...ys].map(i=>data.headers[i]),rows,missing,skipped}
}
