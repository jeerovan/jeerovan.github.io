import {read,write} from '../data/cache.mjs'
import {panel,status} from '../data/view.js'
import {barcode,validRecord} from './nutrition.mjs'
import {lookup,searchProducts} from './products.js'
import {cameraCode,photoCode} from './scan.js'
import {template,showProduct,showChart,listing,compare} from './view.js'
import {labelForm} from './label.js'

function records(key) {
  const list=read(key)
  return Array.isArray(list)?list.filter(validRecord):[]
}

export function foodScanner(root) {
  root.classList.add('food')
  const get=panel(root,'food',template)
  const input=get('.food-search input'),matches=get('.food-matches'),info=get('.food-status')
  const stop=get('.stop'),save=get('.save-food'),add=get('.compare-add')
  let current,job,compared=[],saved=records('foods'),recent=records('food-history')
  const cancelLabel=labelForm(get,open)
  const has=(list,p)=>list.some(item=>item.id===p.id)

  function buttons() {
    if(!current) return
    const selected=has(saved,current)
    save.textContent=selected?'★ Saved':'☆ Favourite'
    save.setAttribute('aria-pressed',selected)
    const included=has(compared,current)
    add.textContent=included?'Remove from comparison':'Add to comparison'
    add.disabled=!included && compared.length===3
  }

  function library() {
    listing(get('.food-saved div'),saved,open,'Save products using the star.')
    listing(get('.food-recent div'),recent,open,'No recent products.')
    get('.clear-food').hidden=!recent.length
    buttons()
  }

  function cancel() {
    job?.abort()
    job=null
    stop.hidden=true
    cancelLabel()
    status(info,'')
  }

  function open(product) {
    cancel()
    matches.replaceChildren()
    current=product
    recent=[product,...recent.filter(p=>p.id!==product.id)].slice(0,15)
    write('food-history',recent)
    showProduct(get,current)
    library()
    get('.food-product').scrollIntoView({block:'nearest'})
  }

  function compareWith(list) {
    compared=list
    compare(get,list,id=>compareWith(compared.filter(p=>p.id!==id)))
    buttons()
  }
  save.onclick=()=>{
    if(!has(saved,current) && saved.length>=40) return status(info,'Remove a favourite to save more than 40 products.','warning')
    saved=has(saved,current)?saved.filter(p=>p.id!==current.id):[current,...saved]
    write('foods',saved)
    library()
  }
  add.onclick=()=>{
    if(has(compared,current)) return compareWith(compared.filter(p=>p.id!==current.id))
    if(compared.length && current.unit!==compared[0].unit) {
      status(get('.serving-note'),'Compare products in the same unit. Clear the comparison to switch units.','warning')
      return
    }
    compareWith([...compared,current])
    get('.food-compare').scrollIntoView({block:'nearest'})
  }
  get('.clear-compare').onclick=()=>compareWith([])
  get('.clear-food').onclick=()=>{
    recent=[]
    write('food-history',recent)
    library()
  }
  get('.portion').oninput=()=>showChart(get,current)
  get('.per100').onclick=()=>{
    get('.portion').value=100
    showChart(get,current)
  }

  async function find(source) {
    cancel()
    get('.manual').open=false
    job=new AbortController()
    const controller=job
    const {signal}=controller
    const notify=text=>{if(!signal.aborted) status(info,text)}
    stop.hidden=false
    matches.replaceChildren()
    get('.food-product').hidden=true
    let timeout
    try {
      let code
      if(typeof source==='string') {
        if(!/^[\d\s-]+$/.test(source)) {
          if(source.length<2) throw Error('Enter at least two characters.')
          notify('Searching Open Food Facts…')
          timeout=setTimeout(()=>controller.abort('timeout'),18000)
          const rows=await searchProducts(source,signal)
          signal.throwIfAborted()
          listing(matches,rows,r=>{input.value=r.code;find(r.code)},'')
          return notify(rows.length?'Choose the matching package.':'No results. Try its barcode or read a label below.')
        }
        code=barcode(source)
        if(!code) throw Error('Check the digits. Enter a complete EAN or UPC barcode including its check digit.')
      } else if(source) {
        notify('Reading barcode…')
        code=await photoCode(source,signal)
      } else {
        notify('Waiting for camera access…')
        code=await cameraCode(get('video'),signal,notify)
      }
      signal.throwIfAborted()
      if(!code) throw Error('No readable barcode. Crop around one code or enter its number.')
      input.value=code
      notify('Looking up '+code+'…')
      timeout=setTimeout(()=>controller.abort('timeout'),18000)
      const product=await lookup(code,signal)
      signal.throwIfAborted()
      if(!product) return status(info,'Product not found. Check the number or read the nutrition label below.','warning')
      open(product)
    } catch(error) {
      if(signal.reason==='timeout') status(info,'Search timed out. Try the barcode or enter values below.','error')
      else if(!signal.aborted) status(info,source===null && error.name==='NotAllowedError'?
        'Camera access denied. Allow camera access or upload a photo.':
        error instanceof TypeError?'Connection failed. Try a saved product or read a label.':error.message,'error')
    } finally {
      clearTimeout(timeout)
      if(job?.signal===signal) {
        stop.hidden=true
        job=null
      }
    }
  }

  get('.food-search').onsubmit=e=>{
    e.preventDefault()
    if(input.value.trim()) find(input.value.trim())
  }
  get('.scan').onclick=()=>navigator.mediaDevices?.getUserMedia?find(null):get('.capture').click()
  get('.upload').onclick=()=>get('.photo').click()
  for(const file of [get('.photo'),get('.capture')]) file.onchange=()=>{
    if(file.files[0]) find(file.files[0])
    file.value=''
  }
  stop.onclick=cancel
  get('.manual').ontoggle=()=>{
    if(!get('.manual').open) cancelLabel()
    else if(job) cancel()
  }
  const hide=()=>{if(document.hidden && !get('video').hidden) cancel()}
  function refresh(){document.addEventListener('visibilitychange',hide)}
  library()
  refresh()
  return {refresh,cancel(){cancel();document.removeEventListener('visibilitychange',hide)}}
}
