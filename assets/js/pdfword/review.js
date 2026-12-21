import {trash} from '../shared/document-tool.js'

export function review(container,changed) {
  let urls=[]
  function clear() {
    urls.forEach(url=>URL.revokeObjectURL(url))
    urls=[]
    container.replaceChildren()
  }
  function show(page) {
    clear()
    const {blocks}=page
    for(const [i,block] of blocks.entries()) {
      const group=document.createElement('div')
      group.className='word-block'
      group.innerHTML=`<div class="row spread">
        <select aria-label="Style ${i+1}"><option value="paragraph">Paragraph</option><option value="heading">Heading</option></select>
        <div class="row">
          <button aria-label="Move up">↑</button><button aria-label="Move down">↓</button>
          <button aria-label="Delete block">${trash}</button>
        </div></div>`
      const [up,down,remove]=group.querySelectorAll('button')
      const select=group.querySelector('select')
      function move(to) {
        blocks.splice(i,1)
        if(to!==null) blocks.splice(to,0,block)
        changed()
        show(page)
      }
      up.disabled=!i;down.disabled=i===blocks.length-1
      up.onclick=()=>move(i-1)
      down.onclick=()=>move(i+1)
      remove.onclick=()=>{if(confirm('Remove this block from the Word document?')) move(null)}
      if(block.kind==='image') {
        const image=new Image()
        image.alt='Extracted picture '+(i+1)
        image.src=URL.createObjectURL(block.jpg)
        urls.push(image.src)
        group.append(image)
        select.replaceWith('Picture')
      } else if(block.kind==='table') {
        const wrap=document.createElement('div')
        wrap.className='word-table'
        const table=document.createElement('table')
        for(const [r,values] of block.grid.entries()) {
          const row=table.insertRow()
          for(const [c,value] of values.entries()) {
            const cell=document.createElement('input')
            cell.setAttribute('aria-label','Row '+(r+1)+' column '+(c+1))
            cell.value=value
            cell.oninput=()=>{values[c]=cell.value;changed()}
            row.insertCell().append(cell)
          }
        }
        select.replaceWith('Table')
        wrap.append(table)
        group.append(wrap)
      } else {
        select.value=block.kind
        const area=document.createElement('textarea')
        area.rows=Math.max(1,Math.min(9,Math.ceil(block.text.length/45)))
        area.value=block.text
        const label=()=>{
          area.setAttribute('aria-label',(block.kind==='heading'?'Heading ':'Paragraph ')+(i+1))
          area.classList.toggle('word-heading',block.kind==='heading')
        }
        select.onchange=()=>{block.kind=select.value;label();changed()}
        area.oninput=()=>{block.text=area.value;changed()}
        label()
        group.append(area)
      }
      container.append(group)
    }
  }
  return {clear,show}
}
