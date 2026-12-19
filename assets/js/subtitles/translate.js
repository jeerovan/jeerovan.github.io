import {engines} from '../translator/engines.js'
import {languageLoader} from '../translator/library.js'
import {languages,modelIds,names} from '../translator/languages.mjs'

export function language(code) {
  if(code==='zh') return 'zh-Hans'
  if(code==='no') return 'nb'
  return languages.includes(code)?code:'en'
}

export function routeNote(from,to) {
  if(from===to) return 'Choose two different languages.'
  const route=modelIds(from,to).length>1?'Translates through English. ':''
  const experimental=[from,to].some(lang=>['as','or','pa'].includes(lang))?'Experimental language support. ':''
  return route+experimental+'Uses saved Translator models. Missing files require your approval.'
}

export async function translate(root,state,scope,signal,info,progress) {
  const {rows,index,from,to}=state
  if(from===to) throw Error('Choose two different languages.')
  const pending=[]
  for(const [i,row] of rows.entries()) {
    if(scope==='one' && index!==i || scope==='missing' && row.target.trim()) continue
    if(!row.text.trim()) throw Error('Enter original text for subtitle '+(i+1)+' first.')
    pending.push(i)
  }
  if(!pending.length) throw Error('All entries have translations. Select a different scope to translate them again.')
  if(pending.some(i=>rows[i].target.trim()) && !confirm('Replace existing translations in the selected entries?')) return
  const engine=engines()
  const ensure=languageLoader(selector=>root.querySelector(selector),engine)
  // Stage a complete result. A cancellation or failed download leaves edits untouched.
  const updated=rows.slice()
  const repeated=new Map()
  try {
    info('Checking saved language files…')
    await ensure(modelIds(from,to),signal,info)
    for(const [position,i] of pending.entries()) {
      signal.throwIfAborted()
      const text=rows[i].text.trim().replace(/\s+/g,' ')
      info('Translating '+(position+1)+' of '+pending.length+' into '+names[to]+'…')
      if(!repeated.has(text)) repeated.set(text,await engine.translate(from,to,text,signal,false))
      updated[i]={...rows[i],target:repeated.get(text).trim()}
      progress.value=(position+1)/pending.length
    }
    signal.throwIfAborted()
    return updated
  } finally {engine.close()}
}
