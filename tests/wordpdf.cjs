const {test}=require('./local-tools.cjs')
const assert=require('node:assert/strict')
const zip=require('jszip')

async function sample(page) {
  const doc=new zip()
  const ns='http://schemas.openxmlformats.org/'
  const rel=ns+'officeDocument/2006/relationships'
  const word=ns+'wordprocessingml/2006/main'
  const mime='application/vnd.openxmlformats-officedocument.wordprocessingml'
  const p=text=>'<w:p><w:r><w:t>'+text+'</w:t></w:r></w:p>'
  const pic=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=160;c.height=90
    const ctx=c.getContext('2d')
    ctx.fillStyle='#216451';ctx.fillRect(0,0,160,90)
    ctx.fillStyle='white';ctx.font='bold 26px Arial';ctx.fillText('SPRING',18,52)
    return c.toDataURL()
  })
  doc.file('word/media/logo.png',pic.split(',')[1],{base64:true})
  doc.file('[Content_Types].xml',`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>
    <Override PartName="/word/document.xml" ContentType="${mime}.document.main+xml"/>
    <Override PartName="/word/header1.xml" ContentType="${mime}.header+xml"/>
    <Override PartName="/word/footer1.xml" ContentType="${mime}.footer+xml"/></Types>`)
  const links=entries=>`<Relationships xmlns="${ns}package/2006/relationships">${entries.map(([id,type,path])=>`<Relationship Id="${id}" Type="${rel}/${type}" Target="${path}"/>`).join('')}</Relationships>`
  doc.file('_rels/.rels',links([['doc','officeDocument','word/document.xml']]))
  doc.file('word/_rels/document.xml.rels',links([['head','header','header1.xml'],['foot','footer','footer1.xml'],['pic','image','media/logo.png']]))
  doc.file('word/header1.xml',`<w:hdr xmlns:w="${word}">${p('Workshop report')}</w:hdr>`)
  doc.file('word/footer1.xml',`<w:ftr xmlns:w="${word}">${p('Review copy')}</w:ftr>`)
  const table=[['Item','Units'],['Brushes','400']].map(row=>'<w:tr>'+row.map(c=>'<w:tc>'+p(c)+'</w:tc>').join('')+'</w:tr>').join('')
  doc.file('word/document.xml',`<w:document xmlns:w="${word}" xmlns:r="${rel}"><w:body>
    <w:p><w:r><w:rPr><w:b/><w:sz w:val="38"/></w:rPr><w:t>Quarterly results</w:t></w:r></w:p>
    ${p('Prepared by Elena Martin')}
    <w:p><w:r><w:drawing xmlns:wp="${ns}drawingml/2006/wordprocessingDrawing" xmlns:a="${ns}drawingml/2006/main" xmlns:pic="${ns}drawingml/2006/picture"><wp:inline><wp:extent cx="1524000" cy="857250"/><wp:docPr id="7" name="Logo"/><a:graphic><a:graphicData uri="${ns}drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="pic"/></pic:blipFill><pic:spPr><a:xfrm><a:ext cx="1524000" cy="857250"/></a:xfrm></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
    <w:tbl><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>${table}</w:tbl>
    <w:p><w:r><w:br w:type="page"/></w:r></w:p>${p('Second quarter')}
    <w:sectPr><w:headerReference w:type="default" r:id="head"/><w:footerReference w:type="default" r:id="foot"/>
    <w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440" w:header="600" w:footer="600"/></w:sectPr></w:body></w:document>`)
  return {name:'report.docx',mimeType:mime+'.document',buffer:await doc.generateAsync({type:'nodebuffer',compression:'DEFLATE'})}
}

test('wordpdf','/word-to-pdf/',new Map(),async({page,get,layout,click,idle,save})=>{
  const source=await sample(page)
  await get('input').setInputFiles(source)
  await idle()
  await click('process');await idle()
  const mp=await import(require('node:url').pathToFileURL(require.resolve('mupdf')).href)
  const doc=mp.Document.openDocument(await save('save','word.pdf'),'application/pdf')
  assert.equal(doc.countPages(),2)
  const first=doc.loadPage(0),text=first.toStructuredText().asText()
  for(const str of ['Workshop report','Quarterly results','Brushes','400','Review copy']) assert(text.includes(str),text)
  const pics=[]
  first.toStructuredText('preserve-images').walk({onImageBlock:b=>pics.push(b)})
  assert(pics.length>0)
  assert.equal(Math.round(first.getBounds()[2]),612)
  assert.match(doc.loadPage(1).toStructuredText().asText(),/Second quarter/)
  await click('next');await idle()
  await layout(1160);await layout(390);await layout(320)
  console.log('Text, headers, footers, page breaks, table, picture, Letter paper and preview passed')
  await get('orientation').selectOption('landscape')
  await click('process');await idle()
  const landscape=mp.Document.openDocument(await save('save','letter-landscape.pdf'),'application/pdf')
  assert.equal(Math.round(landscape.loadPage(0).getBounds()[2]),792,'Keep Letter when only the orientation changes')
  await get('paper').selectOption('a4')
  await get('orientation').selectOption('landscape')
  await get('margin').selectOption('36')
  await get('numbers').check()
  await get('limit').fill('200')
  assert(await get('save').isDisabled())
  await click('process');await idle()
  const custom=mp.Document.openDocument(await save('save','landscape.pdf'),'application/pdf')
  assert.equal(Math.round(custom.loadPage(0).getBounds()[2]),842)
  assert.match(custom.loadPage(0).toStructuredText().asText(),/1 \/ 2/)
  await get('input').setInputFiles([source,source,{name:'bad.docx',mimeType:source.mimeType,buffer:Buffer.from('broken')}])
  await idle()
  await click('process');await idle()
  assert.match(await get('files').innerText(),/unrecognized|invalid|unable|could not/i)
  const bundle=await zip.loadAsync(await save('zip','word.zip'))
  assert.equal(Object.keys(bundle.files).length,2)
  console.log('A4 landscape, numbering, optional compression, error isolation and batch ZIP passed')
}).catch(e=>{console.error(e);process.exitCode=1})
