import {checkDigit} from '../barcode/model.mjs'

export const metrics=[
  ['energy-kcal','Energy','kcal'],['carbohydrates','Carbohydrate','g'],['sugars','Total sugars','g'],
  ['fat','Fat','g'],['saturated-fat','Saturated fat','g'],['proteins','Protein','g'],
  ['fiber','Fibre','g'],['salt','Salt','g']
]

export function barcode(input) {
  const digits=input.replace(/[\s-]/g,'')
  if(!/^(?:\d{8}|\d{12,14})$/.test(digits) || checkDigit(digits.slice(0,-1))!==digits.at(-1)) return null
  // UPC-A and zero-prefixed EAN-13 represent the same product.
  return digits.length===13 && digits[0]==='0'?digits.slice(1):digits
}

const text=v=>typeof v==='string'?v.trim().slice(0,2000):''
const tags=values=>Array.isArray(values)?values.slice(0,50).map(v=>
  text(v).replace(/^[a-z]{2}:/,'').replace(/-/g,' ').replace(/^e(?=\d)/,'E')).filter(Boolean).join(', '):''
const numeric=v=>typeof v==='number' && Number.isFinite(v) && v>=0
export const metric=(values,key)=>numeric(values?.[key])?values[key]:null

export function foodRecord(raw,id) {
  const nutrients=raw.nutriments||{}
  const values={}
  for(const [key] of metrics) values[key]=metric(nutrients,key+'_100g')
  if(values.salt===null && numeric(nutrients.sodium_100g)) values.salt=nutrients.sodium_100g*2.5
  if(values['energy-kcal']===null && numeric(nutrients['energy-kj_100g'])) values['energy-kcal']=nutrients['energy-kj_100g']/4.184
  // Only use a portion when its units match the nutrition basis.
  const size=text(raw.serving_size)
  const match=size.match(/(\d+(?:[.,]\d+)?)\s*(ml|g)\b/i)
  const servingUnit=text(raw.serving_quantity_unit).toLowerCase() || match?.[2].toLowerCase()
  const basis=text(raw.nutrition_data_per).toLowerCase()
  const quantityUnit=text(raw.product_quantity_unit).toLowerCase()||servingUnit
  const unit=basis==='100ml'||['ml','cl','l'].includes(quantityUnit)?'ml':'g'
  const amount=Number(raw.serving_quantity)||Number(match?.[1].replace(',','.'))
  const portion=servingUnit===unit && amount>0 && amount<=10000?amount:100
  return {id,code:id,name:(text(raw.product_name)||text(raw.product_name_en)||text(raw.generic_name)||id).slice(0,130),
    brand:text(raw.brands).slice(0,100),unit,portion,values,allergens:tags(raw.allergens_tags),
    traces:tags(raw.traces_tags),additives:tags(raw.additives_tags),ingredients:text(raw.ingredients_text),
    at:Date.now()}
}

export function validRecord(p) {
  return !!p && typeof p.name==='string' && typeof p.id==='string' && ['ml','g'].includes(p.unit) &&
    (p.code?typeof p.code==='string' && barcode(p.code)===p.id:/^label-\d+$/.test(p.id)) &&
    numeric(p.portion) && p.portion>0 && p.portion<=10000 && numeric(p.at) &&
    metrics.every(([k])=>p.values?.[k]===null||numeric(p.values?.[k]))
}

export function scale(values,amount,basis=100) {
  return Object.fromEntries(metrics.map(([key])=>{
    const n=metric(values,key)
    return [key,n===null?null:n*amount/basis]
  }))
}

// Use one column only. Never infer missing nutrients from other rows or % daily values.
export function parseLabel(input) {
  const values={},lines=input.toLowerCase().replace(/,(?=\d)/g,'.').split(/\r?\n/)
  const heading=lines.join(' ').match(/\bper\s*(?:serving\b\s*[:(]?\s*)?((?:\d*\.)?\d+)\s*(g|ml)\b/)
  let sodium
  for(const line of lines) {
    const row=line.trim().replace(/^[•–—-]\s*/,'')
    const field=[
      ['energy-kcal',/^(?:energy|calories|calorific value)\b/],
      ['saturated-fat',/^(?:of which\s+)?saturat(?:es|ed(?: fatty acids?| fat)?)\b/],
      ['fat',/^(?:total\s+)?fats?\b/],['proteins',/^proteins?\b/],
      ['carbohydrates',/^(?:total\s+)?carbohydrates?\b/],
      ['sugars',/^(?:of which\s+|total\s+)?sugars?\b/],
      ['fiber',/^(?:dietary\s+)?fib(?:re|er)\b/],['salt',/^salt\b/],['sodium',/^sodium\b/]
    ].find(([,pattern])=>pattern.test(row))
    if(!field || /[<>]/.test(row)) continue
    const key=field[0]
    const token=row.match(/((?:\d*\.)?\d+)\s*(kcal|kj|mg|g|%)?/)
    if(!token || token[2]==='%') continue
    // Sodium is often printed in mg. A missed unit can introduce a 1000-fold error.
    if(key==='sodium' && !token[2] && !/\(\s*m?g\s*\)/.test(row)) continue
    let n=Number(token[1])
    if(key==='energy-kcal') {
      const kcal=row.match(/((?:\d*\.)?\d+)\s*kcal\b/)
      if(kcal) n=Number(kcal[1])
      else if(row.includes('kj')) n/=4.184
    } else if(token[2]==='mg'||/\(\s*mg\s*\)/.test(row)) n/=1000
    if(key==='sodium') sodium=n
    else values[key]??=n
  }
  if(numeric(sodium)) values.salt??=sodium*2.5
  return {basis:heading?Number(heading[1]):100,unit:heading?.[2]||'g',values}
}
