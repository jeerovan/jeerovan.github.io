import {languages,voiceOptions} from '../translator/languages.mjs'
import {parse} from '../subtitles/model.mjs'

export const supported=languages.filter(lang=>voiceOptions(lang,false).length)
export const speeds=[.75,.85,1,1.1,1.25,1.5]
export const pauses=[0,.25,.5,.75,1,1.5,2,3,4,5]
export const maxParts=100
export const newPart=()=>({text:'',lang:'en',voice:voiceOptions('en',false)[0][0],speed:1,pause:.5})

// Saved scripts need space for escaped text and voice settings.
export const fileLimit=name=>(/\.json$/i.test(name)?8:4)*1024*1024

export function save(parts) {
  return JSON.stringify({type:'jeerovan-speech',version:1,parts},null,2)
}
export function read(name,content) {
  if(/\.json$/i.test(name)) {
    let data
    const invalid=()=>Error('Choose a valid script saved by Text-to-Speech Studio.')
    try {data=JSON.parse(content)} catch {throw invalid()}
    if(data?.type!=='jeerovan-speech' || data.version!==1 || !Array.isArray(data.parts) ||
      !data.parts.length || data.parts.length>maxParts) throw invalid()
    return data.parts.map(part=>{
      if(!part || typeof part.text!=='string' || !supported.includes(part.lang) ||
        !voiceOptions(part.lang,false).some(([id])=>id===part.voice) ||
        !speeds.includes(part.speed) || !pauses.includes(part.pause)) throw invalid()
      const {text,lang,voice,speed,pause}=part
      return {text,lang,voice,speed,pause}
    })
  }
  const text=/\.(srt|vtt)$/i.test(name)?parse(content).map(row=>row.text).join('\n'):content.trim()
  if(!text || text.includes('\0')) throw Error('Choose a UTF-8 text file, subtitles or a saved script.')
  return [{...newPart(),text}]
}

// Keep individual worker requests short, including languages without spaces.
// Prefer a word boundary. In unbroken text, keep combining marks with their base.
const graphemes=Intl.Segmenter && new Intl.Segmenter(undefined,{granularity:'grapheme'})
export function* phrases({text,lang}) {
  const segmenter=typeof Intl.Segmenter==='function' && new Intl.Segmenter(lang,{granularity:'sentence'})
  for(const line of text.split(/[\r\n]+/)) {
    const sentences=segmenter?segmenter.segment(line):[{segment:line}]
    for(const {segment} of sentences) {
      const sentence=segment.trim()
      const pieces=/.{1,140}(?:\s+|$)|.{1,140}/gu
      const clusters=sentence.length>140 && graphemes?.segment(sentence)
      let match
      while((match=pieces.exec(sentence))) {
        if(clusters && pieces.lastIndex<sentence.length) {
          const boundary=clusters.containing(pieces.lastIndex).index
          if(boundary>match.index) pieces.lastIndex=boundary
        }
        const piece=sentence.slice(match.index,pieces.lastIndex).trim()
        if(/[\p{L}\p{N}]/u.test(piece)) yield piece
      }
    }
  }
}
