import {findLanguages,languages} from './languages.mjs'
import {bytes} from '../shared/controls.js'

export function choose(button) {
  const dialog=document.createElement('dialog')
  dialog.className='ocr-chooser'
  dialog.setAttribute('aria-labelledby','ocr-choose-title')
  dialog.innerHTML=`<div class="row spread">
      <h2 id="ocr-choose-title">OCR languages</h2>
      <button data-close aria-label="Cancel language selection">×</button>
    </div>
    <input type="search" aria-label="Search languages" placeholder="Search by name or code" autocomplete="off" spellcheck="false" autofocus>
    <div class="row spread">
      <label class="check"><input type="checkbox">Multiple languages</label>
      <span class="ocr-found" role="status"></span>
    </div>
    <div class="ocr-chips row" aria-label="Selected languages"></div>
    <div class="ocr-list" role="group" aria-label="Language choices"></div>
    <p class="ocr-size"></p>
    <p class="ocr-source"></p>
    <div class="row spread ocr-apply">
      <button data-off>Turn OCR off</button>
      <button data-apply class="primary">Apply</button>
    </div>`
  const get=selector=>dialog.querySelector(selector)
  const search=get('[type=search]'),multiple=get('[type=checkbox]'),list=get('.ocr-list')
  const chips=get('.ocr-chips'),apply=get('[data-apply]'),off=get('[data-off]')
  const selected=new Set(button.value?button.value.split('+'):[])
  const byCode=new Map(languages.map(lang=>[lang.code,lang]))
  multiple.checked=selected.size>1
  off.hidden=button.dataset.optional!=='true' || !selected.size
  function summary() {
    chips.replaceChildren()
    chips.hidden=!multiple.checked || !selected.size
    let size=0,remote=false
    for(const code of selected) {
      const lang=byCode.get(code)
      size+=lang.size
      remote ||= lang.remote
      if(multiple.checked) {
        const remove=document.createElement('button')
        remove.textContent=lang.name+' ×'
        remove.setAttribute('aria-label','Remove '+lang.name)
        remove.onclick=()=>{
          selected.delete(code)
          const input=list.querySelector(`input[value="${code}"]`)
          if(input) input.checked=false
          summary()
          search.focus()
        }
        chips.append(remove)
      }
    }
    apply.disabled=!selected.size
    get('.ocr-size').textContent=selected.size
      ? `${selected.size} selected · ${bytes(size)} of language data`
      : 'Select a language to continue.'
    const source=remote
      ? 'Extra models download from Tesseract on GitHub when OCR runs. Your files stay on this device.'
      : 'Models load only when OCR runs. Your files stay on this device.'
    get('.ocr-source').textContent=(selected.size>3?'More languages use more memory. ':'')+source
  }
  function results() {
    const matches=findLanguages(search.value)
    get('.ocr-found').textContent=`${matches.length} of ${languages.length}`
    list.replaceChildren()
    if(!matches.length) list.textContent='No languages found. Try another name or code.'
    for(const lang of matches) {
      const row=document.createElement('label')
      const input=document.createElement('input')
      input.type=multiple.checked?'checkbox':'radio'
      input.name='ocr-choice'
      input.value=lang.code
      input.checked=selected.has(lang.code)
      const label=document.createElement('span')
      label.textContent=lang.name
      if(lang.native) {
        const native=document.createElement('bdi')
        native.textContent=lang.native
        label.append(native)
      }
      const size=document.createElement('small')
      size.textContent=bytes(lang.size)
      row.append(input,label,size)
      list.append(row)
    }
    list.scrollTop=0
  }
  list.onchange=event=>{
    const input=event.target
    if(!multiple.checked) selected.clear()
    if(input.checked) selected.add(input.value)
    else selected.delete(input.value)
    summary()
  }
  multiple.onchange=()=>{
    if(!multiple.checked && selected.size>1) {
      const first=selected.values().next().value
      selected.clear()
      selected.add(first)
    }
    results()
    summary()
  }
  search.oninput=results
  search.onkeydown=event=>{
    if(event.key==='Enter') {
      event.preventDefault()
      const first=list.querySelector('input')
      if(first) {
        first.click()
        if(multiple.checked) search.select()
        else apply.focus()
      }
    } else if(event.key==='ArrowDown') {
      event.preventDefault()
      list.querySelector('input')?.focus()
    }
  }
  function close() {
    dialog.close()
    dialog.remove()
    window.removeEventListener('popstate',close)
  }
  function save(codes) {
    const names=codes.map(code=>byCode.get(code).name)
    button.value=codes.join('+')
    button.title=names.join(' + ') || 'Off'
    button.querySelector('span').textContent=names.length>2 ? names[0]+' + '+(names.length-1)+' more' : button.title
    close()
  }
  apply.onclick=()=>save([...selected])
  off.onclick=()=>save([])
  get('[data-close]').onclick=close
  dialog.oncancel=event=>{event.preventDefault();close()}
  window.addEventListener('popstate',close)
  results()
  summary()
  document.body.append(dialog)
  dialog.showModal()
  list.querySelector('input:checked')?.scrollIntoView({block:'nearest'})
}
