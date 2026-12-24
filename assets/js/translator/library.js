import {inventory,labels,size,required,download,removePacks} from './packs.js'
import {common} from './languages.mjs'
import {piper,sources} from './catalog-data.mjs'

const hasFiles=row=>row.missing<row.total
const recognition=id=>id==='hi' || id==='en' || id.startsWith('stt-')
function terms(id) {
  const href=piper[id]?.[3] || (['indic','fromEnglish','toEnglish'].includes(id) &&
    new URL('LICENSE',sources.indic[0][3]).href)
  if(!href) return
  const a=document.createElement('a')
  a.href=href.replace('/resolve/','/blob/')
  a.target='_blank'
  a.rel='noopener noreferrer'
  a.textContent=piper[id]?'Voice details':'Model terms'
  return a
}
function used(id,info) {
  return Object.keys(info).some(key=>key!==id && hasFiles(info[key]) && required(key).includes(id))
}

export function library(find,engine,relevant) {
  const settings=find('.tr-settings'),list=find('.tr-files')
  const report=find('.tr-storage')
  let revision=0
  async function refresh() {
    const key=++revision
    const info=await inventory()
    if(key!==revision) return
    list.replaceChildren()
    const stored=Object.keys(info).filter(id=>hasFiles(info[id]) && !(common.includes(id) && used(id,info)))
    for(const id of new Set([...relevant(),...stored])) {
      const group=required(id)
      const missing=group.reduce((sum,key)=>sum+info[key].missing,0)
      const saved=group.reduce((sum,key)=>sum+info[key].saved,0)
      const shared=used(id,info)
      const txt=missing?size(missing)+' to download':saved===group.reduce((sum,key)=>sum+info[key].total,0)?shared?'Shared with saved models':'Saved':'This tab only'
      const row=document.createElement('div')
      row.className='tr-row'
      row.innerHTML=`<span>${labels[id]}<small>${txt}</small></span>`
      const link=terms(id)
      if(link) row.firstChild.append(link)
      const add=action=>{
        const button=document.createElement('button')
        button.textContent=action==='remove'?'Remove':'Get'
        button.dataset.action=action
        button.dataset.id=id
        button.setAttribute('aria-label',button.textContent+' '+labels[id])
        row.append(button)
      }
      if(missing) add('get')
      if(hasFiles(info[id]) && !shared) add('remove')
      list.append(row)
    }
  }

  async function remove(id) {
    engine.close()
    const ids=[id]
    const info=await inventory()
    info[id].missing=info[id].total
    for(const dep of required(id)) {
      if(common.includes(dep) && dep!==id && !used(dep,info)) ids.push(dep)
    }
    await removePacks(ids)
    await refresh()
    report.textContent=labels[id]+' removed.'
  }

  function open() {
    report.textContent=''
    settings.showModal()
    refresh().catch(()=>{report.textContent='Could not read saved files.'})
  }
  return {open,ensure:languageLoader(find,engine),remove,refresh}
}

export function downloadDialog(id) {
  return `<dialog class="tr-download" aria-labelledby="${id}">
    <form method="dialog">
      <h2 id="${id}">Download language files?</h2>
      <p class="tr-prompt"></p><ul></ul><p class="tr-source"></p>
      <div class="row spread"><button value="cancel">Cancel</button><button value="ok" class="primary">Download</button></div>
    </form>
  </dialog>`
}

export function languageLoader(find,engine,beforeDownload) {
  const prompt=find('.tr-download')
  function consent(missing,info,signal) {
    const total=missing.reduce((n,key)=>n+info[key].missing,0)
    find('.tr-prompt').textContent=size(total)+' needed. Only language files are downloaded. Language models run on this device.'
    prompt.querySelector('ul').innerHTML=missing.map(id=>`<li>${labels[id]} · ${size(info[id].missing)}</li>`).join('')
    const source=[]
    if(missing.some(id=>sources[id] && (id.startsWith('en-') || id.endsWith('-en'))))
      source.push('Mozilla translation files come from Hugging Face or Google Cloud Storage.')
    if(missing.some(id=>id==='en' || ['ort','voice','neural','world','indic','toEnglish','fromEnglish'].includes(id) || id.startsWith('piper-') || id.startsWith('stt-')))
      source.push('Speech and neural files come from Hugging Face or jsDelivr.')
    if(missing.includes('neural')) source.push('Mithi includes ten voices across eleven languages.')
    if(missing.some(id=>id==='toEnglish' || id==='fromEnglish')) source.push('Indic Translate Mini is experimental.')
    const note=find('.tr-source')
    note.textContent=source.join(' ')
    const link=terms(missing.find(id=>id==='indic' || id==='toEnglish' || id==='fromEnglish'))
    if(link) note.append(' ',link)
    for(const id of missing) if(piper[id]) note.append(' ',terms(id))
    return new Promise((resolve,reject)=>{
      const abort=()=>prompt.close('cancel')
      signal.addEventListener('abort',abort,{once:true})
      prompt.returnValue=''
      prompt.onclose=()=>{
        signal.removeEventListener('abort',abort)
        prompt.onclose=null
        if(prompt.returnValue==='ok') resolve()
        else reject(new DOMException('Download canceled','AbortError'))
      }
      prompt.showModal()
    })
  }

  async function ensure(ids,signal,status,optionalVoice) {
    if(!window.isSecureContext || !window.crypto?.subtle) throw Error('Use HTTPS or localhost to use language files.')
    if(!window.Worker || !window.WebAssembly || !window.DecompressionStream) throw Error('Use a current browser with WebAssembly and gzip support.')
    const main=new Set(ids.flatMap(required))
    const all=[...new Set([...main,...(optionalVoice?required(optionalVoice):[])])]
    const info=await inventory()
    signal.throwIfAborted()
    const missing=all.filter(key=>info[key].missing && !(key==='en' && engine.ready(key)))
    if(missing.length) {
      beforeDownload?.()
      await consent(missing,info,signal)
      signal.throwIfAborted()
      const local=missing.filter(key=>key!=='en' && main.has(key))
      if(local.length) {
        const total=local.reduce((n,key)=>n+info[key].missing,0)
        let received=0
        status('Downloading '+size(total)+'…')
        await download(local,signal,increment=>{
          received+=increment
          status('Downloading '+size(received)+' of '+size(total))
        })
      }
      const extra=missing.filter(key=>!main.has(key))
      if(extra.length) {
        const total=extra.reduce((n,key)=>n+info[key].missing,0)
        let received=0
        status('Downloading '+labels[optionalVoice]+'…')
        try {
          await download(extra,signal,n=>{
            received+=n
            status('Downloading voices · '+size(received)+' of '+size(total))
          })
        }
        catch {signal.throwIfAborted()} // Keep the text conversation available without speech output.
      }
    }
    for(const lang of ids.filter(recognition)) {
      if(!all.includes(lang) || engine.ready(lang)) continue
      status(lang==='en' && missing.includes(lang)?'Downloading Whisper speech files…':'Preparing speech recognition…')
      await engine.prepare(lang,signal,missing.includes(lang),amount=>status('Loading Whisper speech · '+Math.round(amount*100)+'%'))
    }
  }
  return ensure
}
