import {parseLabel,scale,metrics} from './nutrition.mjs'
import {status} from '../data/view.js'
import {choose} from '../ocr/language-dialog.js'

export function labelForm(get,open) {
  const form=get('.manual-form'),file=get('.ocr-file'),lang=get('.ocr-lang'),stop=get('.ocr-stop')
  const message=get('.ocr-state'),name=form.querySelector('input'),basis=get('.basis'),unit=form.querySelector('select')
  const nutrient=key=>form.querySelector('[data-nutrient="'+key+'"]')
  let job
  function cancel() {
    if(!job) return
    job.abort()
    job=null
    stop.hidden=true
    form.inert=false
    status(message,'')
  }
  stop.onclick=cancel
  lang.onclick=()=>choose(lang)
  get('.ocr-pick').onclick=()=>file.click()
  file.onchange=async()=>{
    const image=file.files[0]
    file.value=''
    if(!image) return
    cancel()
    job=new AbortController()
    const {signal}=job
    const notify=text=>{if(!signal.aborted) status(message,text)}
    stop.hidden=false
    form.inert=true
    get('.recognized').hidden=true
    try {
      notify('Reading the label on this device…')
      const {readDocument}=await import('../ocr/import.js')
      signal.throwIfAborted()
      const result=await readDocument(image,signal,lang.value,notify)
      signal.throwIfAborted()
      if(!result?.text) throw Error('Try a clear photo or enter the values below.')
      get('.recognized pre').textContent=result.text
      get('.recognized').hidden=false
      const label=parseLabel(result.text)
      basis.value=label.basis
      unit.value=label.unit
      for(const [key] of metrics) {
        const value=label.values[key]
        nutrient(key).value=Number.isFinite(value)?+value.toFixed(4):''
      }
      notify('Check against the package. Automatic field matching uses English labels. Edit any missing or incorrect amounts.')
    } catch(error) {
      if(!signal.aborted) status(message,error.message,'error')
    } finally {
      if(job?.signal===signal) {
        job=null
        stop.hidden=true
        form.inert=false
      }
    }
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if(job) return
    const values={}
    for(const [key] of metrics) {
      const value=nutrient(key).valueAsNumber
      if(Number.isFinite(value)) values[key]=value
    }
    if(!name.value.trim()||!Object.keys(values).length) return status(message,'Enter a name and at least one nutrient.','error')
    const at=Date.now(),portion=basis.valueAsNumber
    open({name:name.value.trim(),id:'label-'+at,unit:unit.value,portion,values:scale(values,100,portion),at})
    form.reset()
    get('.recognized pre').textContent=''
    get('.manual').open=false
    get('.recognized').hidden=true
    status(message,'')
    get('.food-product').scrollIntoView({block:'start'})
  }
  return cancel
}
