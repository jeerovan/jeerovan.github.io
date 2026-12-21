import {checkSize,maxLength,rectangle} from './table.mjs'

// Template contents are inert. Never attach the copied nodes to the page.
export function webTables(html) {
  if(html.length>maxLength) throw Error('Try copying fewer rows at a time.')
  const source=document.createElement('template')
  source.innerHTML=html
  const content=source.content
  for(const el of content.querySelectorAll('script,style,iframe,object,embed,template,noscript,[hidden]')) el.remove()
  for(const br of content.querySelectorAll('br')) br.replaceWith('\n')
  let tables=[...content.querySelectorAll('table')].filter(el=>!el.parentElement?.closest('table'))
  // Web selections sometimes contain only a fragment of a row.
  if(!tables.length && content.querySelector('td,th')) {
    source.innerHTML='<table>'+source.innerHTML+'</table>'
    tables=[content.querySelector('table')]
  }
  return tables.filter(table=>table.rows.length).map((table,i)=>{
    const grid=[]
    const count=table.rows.length
    for(let r=0;r<count;r++) {
      const row=grid[r]??=[]
      let j=0
      for(const cell of table.rows[r].cells) {
        while(row[j]!==undefined) j++
        const height=Math.min(cell.rowSpan||count,count-r),width=cell.colSpan
        checkSize(count,j+width)
        const value=cell.textContent.replaceAll('\u00a0',' ').trim()
        for(let y=r;y<r+height;y++) {
          const target=grid[y]??=[]
          for(let x=0;x<width;x++) target[j+x]=x?'':value
        }
        j+=width
      }
    }
    return {rows:rectangle(grid),title:table.caption?.textContent.trim()||'Web table '+(i+1)}
  })
}
