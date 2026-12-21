import {wordArchive,rel,escape} from '../shared/docx.js'

const styles=`<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>
  <w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
  <w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>`

function paragraph(text,heading=false) {
  const value=escape(text).split('\n').map(line=>'<w:t xml:space="preserve">'+line+'</w:t>').join('<w:br/>')
  const rtl=/^[\s\d\W]*?[\u0590-\u08ff]/u.test(text)
  return `<w:p><w:pPr>${heading?'<w:pStyle w:val="Heading1"/>':''}${rtl?'<w:bidi/>':''}
    <w:spacing w:before="${heading?180:0}" w:after="110"/></w:pPr>
    <w:r><w:rPr><w:sz w:val="${heading?32:22}"/>${rtl?'<w:rtl/>':''}</w:rPr>${value}</w:r></w:p>`
}

function table(grid) {
  const borders=['top','left','bottom','right','insideH','insideV'].map(name=>
    '<w:'+name+' w:val="single" w:sz="4" w:color="999999"/>').join('')
  const width=Math.floor(9700/grid[0].length)
  const rows=grid.map(row=>'<w:tr>'+row.map(value=>
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${paragraph(value)}</w:tc>`
  ).join('')+'</w:tr>').join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="9700" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr>
    <w:tblGrid>${grid[0].map(()=>'<w:gridCol w:w="'+width+'"/>').join('')}</w:tblGrid>${rows}</w:tbl>`
}

function picture(block,id) {
  const ns='http://schemas.openxmlformats.org/drawingml/2006'
  const scale=12700*Math.min(480*block.fraction/block.width,670/block.height)
  const size=`cx="${Math.round(block.width*scale)}" cy="${Math.round(block.height*scale)}"`
  return `<w:p><w:r><w:drawing xmlns:wp="${ns}/wordprocessingDrawing" xmlns:a="${ns}/main" xmlns:pic="${ns}/picture">
    <wp:inline><wp:extent ${size}/><wp:docPr id="${id}" name="Picture ${id}"/>
      <a:graphic><a:graphicData uri="${ns}/picture"><pic:pic>
        <pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}"/><pic:cNvPicPr/></pic:nvPicPr>
        <pic:blipFill><a:blip r:embed="pic${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
        <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic>
    </wp:inline></w:drawing></w:r></w:p>`
}

export async function wordFile(pages,breaks,signal) {
  const output=[],media={},links=[]
  for(const [i,page] of pages.entries()) {
    if(i&&breaks) output.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
    for(const block of page.blocks) {
      signal.throwIfAborted()
      if(block.kind==='image') {
        const id=links.length+1,path='media/image'+id+'.jpg'
        media['word/'+path]=new Uint8Array(await block.jpg.arrayBuffer())
        links.push(`<Relationship Id="pic${id}" Type="${rel}/image" Target="${path}"/>`)
        output.push(picture(block,id))
      } else if(block.kind==='table') output.push(table(block.grid))
      else output.push(paragraph(block.text,block.kind==='heading'))
    }
  }
  const section='<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:bottom="1080" w:left="1080" w:right="1080" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>'
  return wordArchive(output.join('')+section,media,links,styles)
}
