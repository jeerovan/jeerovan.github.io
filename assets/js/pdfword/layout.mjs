// Coordinates are in the upright page preview, including any PDF rotation.
function rows(words) {
  const lines=[]
  for(const word of words.slice().sort((a,b)=>a.y-b.y||a.x-b.x)) {
    if(!word.text.trim() || word.h<=0) continue
    let row=lines.at(-1)
    if(!row||Math.abs(word.y+word.h-row.bottom)>Math.max(word.h,row.h)*.48) {
      row={y:word.y,h:word.h,bottom:word.y+word.h,words:[]}
      lines.push(row)
    }
    row.words.push(word)
  }
  for(const row of lines) {
    row.words.sort((a,b)=>a.x-b.x)
    row.cells=[]
    let end
    for(const word of row.words) {
      const gap=word.x-end
      const separator=gap>row.h*.09?' ':''
      if(!row.cells.length||gap>row.h*1.65) row.cells.push({x:word.x,text:word.text.trim()})
      else if(word.rtl) row.cells.at(-1).text=word.text.trim()+separator+row.cells.at(-1).text
      else row.cells.at(-1).text+=separator+word.text.trim()
      end=word.x+word.w
    }
    row.x=row.cells[0].x
    row.text=row.cells.map(cell=>cell.text).join('    ')
  }
  return lines
}

function aligned(a,b) {
  return a.cells.length>1 && a.cells.length<=12 && a.cells.length===b.cells.length &&
    a.cells.every((cell,i)=>Math.abs(cell.x-b.cells[i].x)<a.h*1.8)
}

export function structure(words,pictures=[],tables=true) {
  const lines=rows(words)
  const sizes=lines.map(l=>l.h).sort((a,b)=>a-b)
  const typical=sizes[Math.floor(sizes.length*.4)]||1
  const blocks=[]
  for(let i=0;i<lines.length;i++) {
    const line=lines[i],next=lines[i+1]
    if(tables && next && aligned(line,next)) {
      const grid=[line.cells.map(c=>c.text)]
      while(i+1<lines.length && aligned(line,lines[i+1]) && lines[i+1].y-lines[i].y<line.h*4) {
        grid.push(lines[++i].cells.map(c=>c.text))
      }
      if(grid.length>1) {
        blocks.push({kind:'table',y:line.y,grid})
        continue
      }
    }
    const previous=lines[i-1],last=blocks.at(-1)
    const heading=line.h>typical*1.28 && line.text.length<160
    const bullet=/^(?:[•●▪◦]|[-*]|\d+[.)])\s/.test(line.text)
    if(!heading && !bullet && last?.kind==='paragraph' && line.y-previous.bottom<typical*.64 &&
        Math.abs(line.x-previous.x)<typical*1.4 && previous.cells.length===1 && line.cells.length===1) {
      last.text+=' '+line.text
    } else blocks.push({kind:heading?'heading':'paragraph',y:line.y,text:line.text})
  }
  return blocks.concat(pictures).sort((a,b)=>a.y-b.y)
}
