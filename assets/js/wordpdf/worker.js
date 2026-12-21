const progress=text=>postMessage({progress:text})
const local='../../vendor/'
async function face(name) {
  const response=await fetch(local+'pdfjs-6.5.438/standard_fonts/LiberationSans-'+name+'.ttf')
  if(!response.ok) throw Error('Could not load local fonts. Reload and retry.')
  return new Uint8Array(await response.arrayBuffer())
}

function layout(flow,{paper,orientation,margin}) {
  const options={layoutProfile:'word',commentAnnotations:false}
  const original=flow.section?.pageSize||flow.sections[0]?.properties.pageSize
  const requested={a4:[595.28,841.89],letter:[612,792],legal:[612,1008]}[paper]
  if(requested||orientation) {
    const w=original?.width||595.28,h=original?.height||841.89
    const [width,height]=requested||[Math.min(w,h),Math.max(w,h)]
    const landscape=orientation?orientation==='landscape':w>h
    options.pageWidth=landscape?height:width
    options.pageHeight=landscape?width:height
  }
  if(margin) options.marginTop=options.marginRight=options.marginLeft=options.marginBottom=margin
  return options
}

async function convert(file,config) {
  const {docxReader,docReader,flowAsTypeset,flowRenderOptions,FontRegistry,renderStyledPdf}=
    await import('../../vendor/word-1.38.0/word.min.js')
  const input=new Uint8Array(await file.arrayBuffer())
  const reader=[docxReader,docReader].find(r=>r.sniff(input))
  if(!reader) throw Error('Unrecognized Word document. Choose an unprotected DOCX or DOC file.')
  const {doc,losses:readLosses}=reader.read(input)
  const losses=[...readLosses]
  progress('Laying out paragraphs and tables…')
  const [regular,bold,italic,boldItalic]=await Promise.all(['Regular','Bold','Italic','BoldItalic'].map(face))
  const flow=flowAsTypeset(doc,'word')
  const registry=FontRegistry.fromBytes({regular,bold,italic,boldItalic})
  const output=renderStyledPdf(flow.body,{registry,...flowRenderOptions(flow),...layout(flow,config),losses})
  progress('Checking PDF pages…')
  const {PDFDocument,rgb}=await import('../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
  const pdf=await PDFDocument.load(output,{updateMetadata:false})
  const pages=pdf.getPages()
  if(!pages.length) throw Error('Could not render any pages. Try saving as a new DOCX.')
  if(config.numbers) {
    const font=await pdf.embedFont('Helvetica')
    for(const [i,page] of pages.entries()) {
      const label=(i+1)+' / '+pages.length
      page.drawText(label,{font,size:9,x:page.getWidth()-font.widthOfTextAtSize(label,9)-24,y:16,color:rgb(.22,.28,.3)})
    }
  }
  const blob=new Blob([config.numbers?await pdf.save():output],{type:'application/pdf'})
  const issues=losses.filter(l=>l.severity!=='substituted')
  const count=pages.length+(pages.length===1?' page.':' pages.')
  const warning=issues.length?' Some content was simplified or omitted. Check the preview.':''
  return {blob,note:count+(reader.id==='doc'?' Legacy Word file. Check formatting.':'')+warning}
}

self.onmessage=async({data})=>{
  try {postMessage({result:await convert(data.file,data.config)})}
  catch(e) {postMessage({error:'Could not convert this file. '+e.message})}
}
