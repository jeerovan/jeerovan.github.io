import {zip} from '../favicon/zip.js'

const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
export const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const main='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
export const escape=s=>s.toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const relationships=content=>xml+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${content}</Relationships>`

export function wordArchive(body,media,links,styles='') {
  if(styles) {
    media['word/styles.xml']=xml+`<w:styles xmlns:w="${main}">${styles}</w:styles>`
    links.push(`<Relationship Id="styles" Type="${rel}/styles" Target="styles.xml"/>`)
  }
  const archive=zip({
    ...media,
    '[Content_Types].xml':xml+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${mime}.main+xml"/>${styles?'<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>':''}</Types>`,
    '_rels/.rels':relationships(`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/>`),
    'word/document.xml':xml+`<w:document xmlns:w="${main}" xmlns:r="${rel}"><w:body>${body}</w:body></w:document>`,
    'word/_rels/document.xml.rels':relationships(links.join(''))
  })
  return new Blob([archive],{type:mime})
}
