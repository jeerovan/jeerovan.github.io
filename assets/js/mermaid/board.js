const glyph={
  process:'<rect x="-80" y="-32" width="160" height="64" rx="3"/>',
  rounded:'<rect x="-80" y="-32" width="160" height="64" rx="13"/>',
  terminal:'<rect x="-80" y="-32" width="160" height="64" rx="32"/>',
  circle:'<circle r="52"/>',
  decision:'<path d="M0 -56 91 0 0 56 -91 0Z"/>',
  database:'<path d="M-78 -30a78 12 0 1 1 156 0v60a78 12 0 0 1-156 0zM-78 -30a78 12 0 0 0 156 0"/>'
}
function escape(value){
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
function port(a,b){
  const dx=b.x-a.x,dy=b.y-a.y
  const w=Math.abs(dx),h=Math.abs(dy)
  const ratio=a.shape==='decision'?w/91+h/56:a.shape==='circle'?Math.hypot(w,h)/52:
    Math.max(w/80,h/(a.shape==='database'?42:32))
  return [a.x+dx/(ratio||1),a.y+dy/(ratio||1)]
}
function arrow(a,b,text,i){
  const start=port(a,b),end=port(b,a)
  const x=(start[0]+end[0])/2,y=(start[1]+end[1])/2
  const d='M'+start.join(' ')+' L'+end.join(' ')
  return `<g data-edge="${i}" stroke="#576c64">
    <path d="${d}" stroke-width="18" stroke="transparent"/>
    <path d="${d}" stroke-width="2" marker-end="url(#tip)"/>
    ${text?`<text x="${x}" y="${y-6}" font-size="14" stroke="#fffdf7" stroke-width="5" paint-order="stroke" fill="#205448">${escape(text)}</text>`:''}</g>`
}
function tile({id,shape,x,y,text}){
  const width=shape==='circle'?10:shape==='decision'?12:18
  const lines=[]
  let line=''
  for(const part of text.split(/(\s+)/)){
    if(line.length+part.length>width&&line.trim()){lines.push(line.trim());line=''}
    line+=part
  }
  if(line.trim()) lines.push(line.trim())
  const fill=shape==='decision'?'#f6dfac':shape==='terminal'?'#dce7d6':'#fffdf7'
  const label=lines.map((s,i)=>{
    const fit=s.length>width?` textLength="${width*7}" lengthAdjust="spacingAndGlyphs"`:''
    return `<tspan x="0" y="${(shape==='database'?11:5)+(i-(lines.length-1)/2)*16}"${fit}>${escape(s)}</tspan>`
  }).join('')
  return `<g data-node="${id}" transform="translate(${x},${y})">
    <title>${escape(text)}</title><g stroke="#205448" fill="${fill}" stroke-width="2">${glyph[shape]}</g>
    <text fill="#1d443c" transform="scale(1,${Math.min(1,3/lines.length)})">${label}</text>
  </g>`
}
export function boardSVG({nodes,edges},editingWidth=0){
  const map=new Map(nodes.map(n=>[n.id,n]))
  const w=Math.max(editingWidth||240,...nodes.map(n=>n.x+110))
  const h=Math.max(editingWidth?360:150,...nodes.map(n=>n.y+76))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial,sans-serif" font-size="15" text-anchor="middle">
    <defs><marker id="tip" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path fill="#576c64" d="M0 0 8 4 0 8Z"/></marker></defs>
    ${edges.map((e,i)=>arrow(map.get(e.from),map.get(e.to),e.text,i)).join('')}
    ${nodes.map(tile).join('')}
  </svg>`
}
