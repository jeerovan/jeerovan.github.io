import {PDFDocument,rgb} from '../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'

export async function tablePDF({header,rows}) {
  const pdf=await PDFDocument.create()
  const regular=await pdf.embedFont('Helvetica'),bold=await pdf.embedFont('Helvetica-Bold')
  const ink=rgb(.1,.20,.19),green=rgb(.13,.33,.28),paper=rgb(.94,.96,.95),white=rgb(1,1,1)
  const ctx=new OffscreenCanvas(1,1).getContext('2d')
  const groups=[]
  for(let j=0;j<header.length;j+=7) groups.push(header.map((_,i)=>i).slice(j,j+7))
  const width=header.length>4?842:595,height=width===842?595:842
  let page,y,count=0
  function wrap(value,w) {
    ctx.font='bold 10px Arial'
    const lines=[]
    for(const paragraph of value.replaceAll('\r','').split('\n')) {
      let line='',length=0
      for(const ch of paragraph) {
        const size=ctx.measureText(ch).width
        if(line && length+size>w-14) {lines.push(line);line='';length=0}
        line+=ch;length+=size
      }
      lines.push(line)
      if(lines.length>55) break
    }
    return lines
  }
  async function print(str,x,top,head) {
    if(!str) return
    const font=head?bold:regular,color=head?white:ink
    try {font.encodeText(str)}
    catch {
      const tile=new OffscreenCanvas(Math.ceil(ctx.measureText(str).width*3)+8,48)
      const c=tile.getContext('2d')
      c.font=(head?'bold ':'')+'29px Arial'
      c.fillStyle=head?'white':'#19332f'
      c.fillText(str,0,34)
      const image=await pdf.embedPng(await (await tile.convertToBlob()).arrayBuffer())
      page.drawImage(image,{x,y:top-16,width:tile.width/3,height:16})
      return
    }
    page.drawText(str,{x,y:top-11,size:9.5,font,color})
  }
  for(const group of groups) {
    const w=(width-56)/group.length
    function measure(row) {
      const columns=group.map(j=>wrap(row[j].replaceAll('\t','    '),w))
      return {columns,h:Math.max(...columns.map(col=>col.length))*14+9}
    }
    async function draw({columns,h},head,striped) {
      if(head||striped) page.drawRectangle({x:28,y:y-h,width:width-56,height:h,color:head?green:paper})
      for(const [i,lines] of columns.entries()) {
        for(const [line,text] of lines.entries()) await print(text,34+i*w,y-4-14*line,head)
      }
      y-=h
    }
    const title=measure(header)
    page=null
    for(const [i,row] of rows.entries()) {
      const entry=measure(row)
      if(entry.h+title.h>height-92) throw Error('A row is too tall for one page. Shorten it or choose Excel.')
      if(!page||y-entry.h<36) {
        if(++count>500) throw Error('This table exceeds 500 PDF pages. Filter the rows or export as Excel.')
        page=pdf.addPage([width,height]);y=height-50
        page.drawText('Table   /   Columns '+(group[0]+1)+' - '+(group.at(-1)+1)+'   /   Starting row '+(i+1),{x:28,y:height-33,font:bold,size:11,color:green})
        page.drawText('Page '+count,{x:28,y:18,size:9,font:regular,color:ink})
        await draw(title,true)
      }
      await draw(entry,false,i%2===0)
    }
  }
  return new Blob([await pdf.save()],{type:'application/pdf'})
}
