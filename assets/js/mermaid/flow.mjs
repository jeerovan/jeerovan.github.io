export const maxNodes=100,maxEdges=200
export const shapes={
  process:['[',']','Process'],terminal:['([','])','Start / end'],decision:['{','}','Decision'],
  circle:['((', '))','Circle'],database:['[(',')]','Database'],rounded:['(',')','Rounded']
}
const delimiters=Object.entries(shapes).sort((a,b)=>b[1][0].length-a[1][0].length)
const encode=text=>text.replace(/[#"<>&|;`]/g,c=>'#'+c.charCodeAt(0)+';')
const decode=text=>text.replace(/#(34|35|38|59|60|62|96|124);/g,(_,n)=>String.fromCharCode(+n))
export function serialize({dir,nodes,edges}){
  const rows=['flowchart '+dir]
  for(const {id,text,shape,x,y} of nodes){
    const [l,r]=shapes[shape]
    rows.push('  '+id+l+'"'+encode(text)+'"'+r,'  %% position '+id+' '+Math.round(x)+' '+Math.round(y))
  }
  for(const {from,to,text} of edges) rows.push('  '+from+' -->'+(text?'|"'+encode(text)+'"|':'')+' '+to)
  return rows.join('\n')
}

export function arrange({nodes,edges,dir}){
  const levels=new Map(),pending=new Set(nodes.map(n=>n.id))
  while(pending.size){
    let changed=false
    for(const id of pending){
      const incoming=edges.filter(e=>e.to===id).map(e=>levels.get(e.from))
      if(incoming.includes(undefined)) continue
      levels.set(id,incoming.length?Math.max(...incoming)+1:0)
      pending.delete(id)
      changed=true
    }
    if(!changed){
      const id=pending.values().next().value
      pending.delete(id)
      levels.set(id,0)
    }
  }
  const last=Math.max(0,...levels.values()),horizontal=['LR','RL'].includes(dir)
  const rows=Array.from({length:last+1},()=>[])
  for(const node of nodes) rows[levels.get(node.id)].push(node)
  const span=Math.max(1,...rows.map(r=>r.length))
  rows.forEach((row,i)=>row.forEach((node,j)=>{
    const layer=['RL','BT'].includes(dir)?last-i:i
    const lane=j+(span-row.length)/2
    node.x=110+230*(horizontal?layer:lane)
    node.y=76+160*(horizontal?lane:layer)
  }))
}

// Only round-trip the subset the board understands. Leave richer Mermaid
// syntax untouched in source mode, including styles and user comments.
export function parseFlow(text){
  if(text.length>40000) return null
  const rows=text.split(/\r?\n|;(?=\s*(?:[A-Za-z_]|$))(?<!#\d{1,6};)/).map(s=>s.trim()).filter(Boolean)
  const head=/^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)$/.exec(rows.shift())
  if(!head) return null
  const graph={dir:head[1],nodes:[],edges:[]},seen=new Map(),positions=new Map()
  let rest
  function label(end){
    const quoted=rest.startsWith('"')
    const stop=quoted?'"'+end:end
    const at=rest.indexOf(stop,quoted?1:0)
    if(at<0) return null
    const value=rest.slice(quoted?1:0,at)
    if(!value||value.length>300||/["`]/.test(value)||(!quoted&&/[[\]{}()<>|]/.test(value))) return null
    rest=rest.slice(at+stop.length).trimStart()
    return decode(value)
  }
  function node(){
    const id=/^[a-zA-Z_]\w*(?:-\w+)*/.exec(rest)?.[0]
    if(!id||/^(end|class|style|subgraph|click|direction|linkStyle|classDef)$/i.test(id)) return null
    rest=rest.slice(id.length).trimStart()
    const found=delimiters.find(([,pair])=>rest.startsWith(pair[0]))
    let item=seen.get(id)
    if(!item){
      item={id,text:id,shape:'process'}
      seen.set(id,item)
      graph.nodes.push(item)
    }
    if(found){
      const [shape,[left,right]]=found
      rest=rest.slice(left.length)
      const value=label(right)
      if(value===null) return null
      Object.assign(item,{shape,text:value})
    }
    return id
  }
  for(const row of rows){
    const point=/^%% position ([\w-]+) (\d{1,5}) (\d{1,5})$/.exec(row)
    if(point){
      positions.set(point[1],{x:+point[2],y:+point[3]})
      continue
    }
    rest=row
    let from=node()
    if(!from) return null
    while(rest){
      const link=/^--(?:\s+([^|<>\[\]{}"]+?)\s+--)?>(?:\s*)/.exec(rest)
      if(!link) return null
      rest=rest.slice(link[0].length)
      let text=link[1]||''
      if(!text&&rest.startsWith('|')){
        rest=rest.slice(1)
        text=label('|')
        if(text===null) return null
      }
      const to=node()
      if(!to||to===from||graph.edges.length>=maxEdges) return null
      graph.edges.push({from,to,text})
      from=to
    }
    if(graph.nodes.length>maxNodes) return null
  }
  arrange(graph)
  for(const [id,p] of positions){
    if(!seen.has(id)||p.x<95||p.x>24000||p.y<60||p.y>17000) return null
    Object.assign(seen.get(id),p)
  }
  return graph
}
