import {zip} from '../favicon/zip.js'
import {fonts} from './model.mjs'
import {jpegBytes} from './photo.js'

const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const main='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const relationships=content=>xml+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${content}</Relationships>`

function drawing({side,size}) {
  const extent=Math.round(size*12700)
  const ns='http://schemas.openxmlformats.org/drawingml/2006'
  return `<w:r><w:drawing xmlns:wp="${ns}/wordprocessingDrawing" xmlns:a="${ns}/main" xmlns:pic="${ns}/picture">
    <wp:anchor distT="0" distB="76200" distL="152400" distR="152400" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0">
      <wp:simplePos x="0" y="0"/>
      <wp:positionH relativeFrom="margin"><wp:align>${side}</wp:align></wp:positionH>
      <wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>
      <wp:extent cx="${extent}" cy="${extent}"/><wp:wrapSquare wrapText="bothSides"/>
      <wp:docPr id="1" name="Portrait" descr="Profile photo"/>
      <a:graphic><a:graphicData uri="${ns}/picture"><pic:pic>
        <pic:nvPicPr><pic:cNvPr id="0" name="portrait.jpg"/><pic:cNvPicPr/></pic:nvPicPr>
        <pic:blipFill><a:blip r:embed="portrait"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
        <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${extent}" cy="${extent}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic>
    </wp:anchor></w:drawing></w:r>`
}

// Word receives editable paragraphs. Its own layout engine decides line breaks.
export function docx(book,style) {
  const links=[]
  const media={}
  if(book.photo) {
    media['word/media/portrait.jpg']=jpegBytes(book.assets.portrait)
    links.push(`<Relationship Id="portrait" Type="${rel}/image" Target="media/portrait.jpg"/>`)
  }
  const font=fonts[style.font],margin=style.margin*20
  const paragraphs=book.paragraphs.map((p,i)=>{
    const isHeading=p.kind==='section',bullet=p.kind==='bullet'
    const keep=isHeading || ['name','title','role'].includes(p.kind)
    const center=style.template==='Classic' && ['name','role','contact'].includes(p.kind)
    const before=Math.round((p.gap || 0)*20*(style.template==='Compact'?.62:1))
    const properties=[
      keep?'<w:keepNext/>':'',
      p.breakBefore?'<w:pageBreakBefore/>':'',
      `<w:spacing w:before="${before}" w:after="0" w:line="${Math.round(style.leading*240)}" w:lineRule="auto"/>`,
      bullet?'<w:ind w:left="260" w:hanging="260"/>':'',
      center?'<w:jc w:val="center"/>':'',
      isHeading?'<w:outlineLvl w:val="0"/>':''
    ].join('')
    function run(value,url='') {
      const color=url?'204F76':(p.color || '#20252c').slice(1)
      const size=Math.round((p.size || style.size)*2)
      const r=`<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${p.bold?'<w:b/>':''}<w:color w:val="${color}"/><w:sz w:val="${size}"/>${url?'<w:u w:val="single"/>':''}</w:rPr><w:t xml:space="preserve">${escape(value)}</w:t></w:r>`
      if(!url) return r
      const id='rId'+(links.length+1)
      links.push(`<Relationship Id="${id}" Type="${rel}/hyperlink" Target="${escape(url)}" TargetMode="External"/>`)
      return `<w:hyperlink r:id="${id}">${r}</w:hyperlink>`
    }
    const content=p.links?p.links.map(({text,url})=>run(text,url)).join(run('  |  ')):run((bullet?'•  ':'')+p.value,p.url)
    return `<w:p><w:pPr>${properties}</w:pPr>${!i && book.photo?drawing(book.photo):''}${content}</w:p>`
  })
  const page=`<w:sectPr><w:pgSz w:w="${Math.round(book.w*20)}" w:h="${Math.round(book.h*20)}"/><w:pgMar w:top="${margin}" w:bottom="${margin}" w:left="${margin}" w:right="${margin}" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>`
  const archive=zip({
    ...media,
    '[Content_Types].xml':xml+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${mime}.main+xml"/></Types>`,
    '_rels/.rels':relationships(`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/>`),
    'word/document.xml':xml+`<w:document xmlns:w="${main}" xmlns:r="${rel}"><w:body>${paragraphs.join('')}${page}</w:body></w:document>`,
    'word/_rels/document.xml.rels':relationships(links.join(''))
  })
  return new Blob([archive],{type:mime})
}
