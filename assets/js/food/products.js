import {foodRecord,barcode} from './nutrition.mjs'

const app='Jeerovan/1.0 (https://jeerovan.github.io/)'
const cache=new Map(),requests={search:[],product:[]}
const fields='code,product_name,product_name_en,brands'
async function query(url,signal,kind) {
  const key=url.href,now=Date.now()
  const hit=cache.get(key)
  if(hit && now-hit.at<3600000) return hit.data
  // Open Food Facts has separate per-minute quotas for searches and product lookups.
  const times=requests[kind]=requests[kind].filter(t=>now-t<60000)
  if(times.length>=(kind==='search'?10:15)) throw Error('Too many requests. Try again in a minute.')
  times.push(now)
  // The dedicated search API rejects extra query parameters.
  if(kind==='product') url.searchParams.set('User-Agent',app)
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'origin'})
  if(response.status===404 && kind==='product') return {status:0}
  if(!response.ok) throw Error(response.status===429?'Too many requests. Try again in a minute.':
    'Open Food Facts is unavailable. Try again or read a nutrition label below.')
  const data=await response.json()
  if(cache.size>=32) cache.delete(cache.keys().next().value)
  cache.set(key,{at:now,data})
  return data
}

export async function searchProducts(name,signal) {
  const url=new URL('https://search.openfoodfacts.org/search')
  url.search=new URLSearchParams({q:name,page_size:20,fields})
  const {hits}=await query(url,signal,'search')
  return (hits||[]).map(r=>({code:barcode(String(r.code)),name:String(r.product_name||r.product_name_en||r.brands||r.code).slice(0,110)}))
    .filter(r=>r.code)
}

export async function lookup(code,signal) {
  const url=new URL('https://world.openfoodfacts.org/api/v2/product/'+code)
  url.searchParams.set('fields',fields+',generic_name,serving_size,serving_quantity,serving_quantity_unit,product_quantity_unit,nutrition_data_per,nutriments,ingredients_text,allergens_tags,traces_tags,additives_tags')
  const data=await query(url,signal,'product')
  return data.status===1 && data.product?foodRecord(data.product,code):null
}
