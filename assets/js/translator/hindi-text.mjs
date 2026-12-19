// Speech-only normalization. Leave the displayed translation exactly as it was.
const small=(`शून्य एक दो तीन चार पाँच छह सात आठ नौ
  दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस
  बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस
  तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस
  चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास
  पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
  साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर
  सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी
  अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी
  नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`).split(/\s+/)
const digits=s=>[...s].map(c=>small[c]).join(' ')
function number(s) {
  if(s.length>9 || /^0\d/.test(s)) return digits(s)
  const n=Number(s)
  if(n<100) return small[n]
  for(const [scale,label] of [[1e7,'करोड़'],[1e5,'लाख'],[1000,'हज़ार'],[100,'सौ']]) {
    if(n>=scale) return number(String(Math.floor(n/scale)))+' '+label+(n%scale?' '+number(String(n%scale)):'')
  }
}

export function pronounce(input,lang='hi') {
  if(lang!=='hi') return input.normalize('NFC')
    .replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g,c=>String((c.charCodeAt(0)&15)-6))
    .replace(/[।॥]/g,'.').replace(/[–—]/g,',')
    .replace(/[^\u0900-\u0d7fa-zA-Z0-9'.,!?;:…\s]/gu,' ').replace(/\s+/g,' ').trim()
  return input.normalize('NFC')
    .replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966))
    .replace(/[।॥]/g,'.').replace(/[–—]/g,',')
    .replace(/(\d),(?=\d)/g,'$1')
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?:\s*बजे)?/g,(_,h,m)=>{
      const hour=number(String(+h))
      if(+m===0) return hour+' बजे'
      if(+m===30) return (+h===1?'डेढ़':+h===2?'ढाई':'साढ़े '+hour)+' बजे'
      return hour+' बजकर '+number(String(+m))+' मिनट'
    })
    .replace(/₹\s*(\d+)(?:\.(\d\d?))?/g,(_,r,p)=>number(r)+' रुपये'+(+p?' '+number(String(+p.padEnd(2,'0')))+' पैसे':''))
    .replace(/(\d+)\.(\d+)/g,(_,a,b)=>number(a)+' दशमलव '+digits(b))
    .replace(/\d+/g,number).replaceAll('%',' प्रतिशत ')
    .replace(/[^\u0900-\u097fa-zA-Z.,!?;:…\s]/gu,' ')
    .replace(/\s+/g,' ').replace(/ +([.,!?;:…])/g,'$1').trim()
}

// Unigram segmentation for the Indic word encoder. The dictionary contains
// model-ready IDs so no protobuf reader or Python runtime is needed here.
function segment(word,lexicon) {
  const s='▁'+word.normalize('NFKD').replace(/[\u093c\u094d\u0951-\u0954\u09bc\u09cd\u0a3c\u0a4d\u0abc\u0acd\u0b3c\u0b4d\u0bcd\u0c4d\u0ccd\u0d4d]/g,'').toLowerCase()
  const best=new Float32Array(s.length+1).fill(-Infinity)
  const prev=[],ids=[]
  best[0]=0
  for(let i=0;i<s.length;i++) {
    for(let end=i+1;end<=Math.min(i+lexicon.longest,s.length);end++) {
      const entry=lexicon.lookup.get(s.slice(i,end))
      if(!entry && end!==i+1) continue
      const score=Math.fround(best[i]+(entry?.[2]??-30))
      if(score>best[end]) {
        best[end]=score
        prev[end]=i
        ids[end]=entry?.[1]??1
      }
    }
  }
  const out=[]
  for(let i=s.length;i>0;i=prev[i]) if(ids[i]!==1 || out.at(-1)!==1) out.push(ids[i])
  return out.reverse()
}

export function frontend({phones,words},speaker) {
  const lexicon={lookup:new Map(words.map(w=>[w[0],w])),longest:words.reduce((n,w)=>Math.max(n,w[0].length),1)}
  function piece(text,lang) {
    const ids=[0],tok_word=[-1],bert_ids=[2],owner=[-1]
    const tokens=text.split(' ').filter(Boolean)
    for(const [index,token] of tokens.entries()) {
      const parts=token.match(/[a-zA-Z']+|[\u0900-\u0d7f]+|\d+|[.,!?;:…]/gu) || []
      const sounds=parts.map(part=>{
        if(/^[a-z]/i.test(part)) return speaker.g2p(part,'en-us')
        if(!/[\u0900-\u0d7f0-9]/u.test(part)) return part
        if(lang!=='hi') return speaker.g2p(part,lang==='en'?'en-us':lang)
        return speaker.g2p(part,'hi').replaceAll('r.','ɽ').replaceAll('.','')
      }).join('').replaceAll('ɭ','l').replaceAll('ʉ','u').trim()
      if(index) {ids.push(phones[' ']);tok_word.push(-1)}
      for(const sound of sounds) {
        if(Object.hasOwn(phones,sound)) {ids.push(phones[sound]);tok_word.push(index)}
      }
      for(const id of segment(token,lexicon)) {bert_ids.push(id);owner.push(index)}
    }
    ids.push(0)
    tok_word.push(-1)
    bert_ids.push(3)
    owner.push(-1)
    return {ids,words:tokens,n_groups:tokens.length,tok_word,bert_ids,owner}
  }
  function split(sentence,lang) {
    const p=piece(sentence,lang)
    if(p.ids.length<=180 && p.bert_ids.length<=240) return [p]
    const middle=Math.floor(sentence.length/2)
    let cut=sentence.lastIndexOf(' ',middle)
    if(cut<middle/2) cut=sentence.indexOf(' ',middle)
    if(cut<=0 || cut>middle*1.6) cut=middle
    if(!cut) throw Error('Word is too long')
    return [...split(sentence.slice(0,cut).trim(),lang),...split(sentence.slice(cut).trim(),lang)]
  }
  return (text,lang='hi')=>pronounce(text,lang).split(/(?<=[.!?…])\s+/u)
    .filter(s=>/[\u0900-\u0d7fa-z0-9]/iu.test(s)).flatMap(s=>split(s,lang))
}
