import {pairs,piper,sources} from './catalog-data.mjs'

export const mithi=['hi','en','bn','gu','kn','ml','mr','or','pa','ta','te']
export const voiceNames=['Charvi','Ahana','Vaidehi','Malini','Jahnavi','Satvik','Anirban','Nakul','Vasant','Siddhant']
export const languages=['en',...pairs,'as','pa','or']
const english=new Intl.DisplayNames('en',{type:'language'})
const special={bn:'Bengali',or:'Odia',nb:'Norwegian',tl:'Filipino','zh-Hans':'Chinese (Simplified)','zh-Hant':'Chinese (Traditional)'}
export const names={},locale={},native={}
const regions={en:'en-IN',hi:'hi-IN',pa:'pa-IN',tl:'fil-PH',pt:'pt-BR','zh-Hans':'zh-CN','zh-Hant':'zh-TW'}
for(const lang of languages) {
  names[lang]=special[lang] || english.of(lang)
  const region=new Intl.Locale(lang).maximize().region
  locale[lang]=regions[lang] || (region?lang+'-'+region:lang)
  native[lang]=new Intl.DisplayNames(lang,{type:'language'}).of(lang)
}
languages.sort((a,b)=>names[a].localeCompare(names[b],'en'))
export const whisperCode=lang=>lang.startsWith('zh-')?'zh':lang==='nb'?'no':lang
export const micPack=lang=>lang==='hi'?'hi':sources['stt-'+lang]?'stt-'+lang:lang==='ug'?null:'en'
export const basicCode=lang=>['gl','tl'].includes(lang)?null:lang.startsWith('zh-')?'cmn':({en:'en-us',pt:'pt-br'})[lang]||lang
export const basicPack=lang=>basicCode(lang)?mithi.includes(lang)?'voice':'world':null
export function international(lang) {
  return Object.keys(piper).filter(key=>piper[key][0]===lang)
}
export function voiceName(id) {
  const [,name,region]=piper[id]
  return name[0].toUpperCase()+name.slice(1).replaceAll('_',' ')+' ('+region+')'
}

export function voiceOptions(lang,includeDevice=true) {
  const voices=[]
  if(mithi.includes(lang)) voiceNames.forEach((name,i)=>voices.push([name.toLowerCase(),name+' · '+(i<5?'Female':'Male')]))
  for(const pack of international(lang)) voices.push([pack,voiceName(pack)])
  if(includeDevice) voices.push(['device','Device voice'])
  if(basicPack(lang)) voices.push([basicPack(lang),'Basic · robotic'])
  return voices
}

export function downloadable(lang,id) {
  if(id===basicPack(lang) || id.startsWith('piper-')) return {pack:id}
  return {pack:'neural',id}
}

// Each direction is independent. Only pivot when a direct model is unavailable.
export function route(from,to) {
  if(from===to) return []
  if(from!=='en' && to!=='en') return [...route(from,'en'),...route('en',to)]
  const special=['or','pa','as']
  const pack=special.includes(from)?'toEnglish':special.includes(to)?'fromEnglish':from+'-'+to
  return [{from,to,pack}]
}
export const modelIds=(from,to)=>route(from,to).map(leg=>leg.pack)
export const common=['core','indic','ort']
export function required(id) {
  if(['toEnglish','fromEnglish'].includes(id)) return ['ort','indic',id]
  if(id==='neural') return ['ort','voice',id]
  if(piper[id]) return ['ort','world',id]
  if(id.startsWith('stt-')) return ['ort',id]
  if(id.startsWith('en-') || id.endsWith('-en')) return ['core',id]
  return [id]
}
