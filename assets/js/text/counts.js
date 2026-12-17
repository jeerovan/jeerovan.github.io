// Segment user-visible characters and words off the main thread, including
// scripts without spaces and emoji made of several Unicode code points.
const units = {}
for (const granularity of ['word','grapheme','sentence']) {
  if (Intl.Segmenter) units[granularity] = new Intl.Segmenter(undefined,{granularity})
}

self.onmessage = ({data:{text,id}}) => {
  const lines = text ? text.split('\n') : []
  let words=0, characters=0, compact=0, sentences=0, paragraphs=0
  let inParagraph=false
  for (const line of lines) {
    const content = !!line.trim()
    if (content && !inParagraph) paragraphs++
    inParagraph = content
    if (/^[\x00-\x7f]*$/.test(line)) {
      characters += line.length
      compact += line.replace(/\s/g,'').length
    } else {
      const parts = units.grapheme ? units.grapheme.segment(line) : line
      for (const part of parts) {
        characters++
        if (!/^\s+$/u.test(part.segment ?? part)) compact++
      }
    }
    if (!content) continue
    if (units.word) {
      for (const part of units.word.segment(line)) if (part.isWordLike) words++
      for (const part of units.sentence.segment(line)) if (part.segment.trim()) sentences++
    } else {
      words += line.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length || 0
      sentences += line.split(/[.!?。！？]+/u).filter(value=>value.trim()).length
    }
  }
  characters += Math.max(0,lines.length-1)
  self.postMessage({id,words,characters,compact,sentences,paragraphs,lines:lines.length})
}
