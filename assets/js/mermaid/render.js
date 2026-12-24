// Run in a sandbox with an opaque origin. Only an inert, standalone image
// leaves this frame. The editor displays it via <img>, never as page markup.
const properties=['color','fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','stroke-opacity','opacity','font-family','font-size','font-style','font-weight','text-anchor','dominant-baseline','paint-order','visibility','display','marker-start','marker-mid','marker-end']
function image(source){
  const fragment=DOMPurify.sanitize(source,{
    RETURN_DOM_FRAGMENT:true,USE_PROFILES:{svg:true,svgFilters:true},
    FORBID_TAGS:['script','foreignObject','image','use','animate','set','animateTransform','animateMotion'],
    FORBID_ATTR:['href','xlink:href','src','xml:base']
  })
  const svg=fragment.querySelector('svg')
  if(!svg) throw Error('Could not draw this diagram.')
  document.body.replaceChildren(svg)
  const box=svg.viewBox.baseVal
  const w=Math.ceil(box.width||svg.getBoundingClientRect().width)
  const h=Math.ceil(box.height||svg.getBoundingClientRect().height)
  if(!w||!h) throw Error('Diagram has no visible elements.')
  const nodes=[svg,...svg.querySelectorAll('*')]
  if(nodes.length>12000) throw Error('Use a smaller diagram.')
  // Resolve the renderer's stylesheet into presentation attributes, keeping
  // only local paint and marker references in the exported file.
  const values=nodes.map(el=>{
    const style=getComputedStyle(el)
    return properties.map(key=>style.getPropertyValue(key))
  })
  const baseline=values[0]
  nodes.forEach((el,i)=>{
    el.removeAttribute('style')
    for(const attr of [...el.attributes]){
      if(/url\s*\(|\\|@import/i.test(attr.value)) el.removeAttribute(attr.name)
    }
    properties.forEach((name,k)=>{
      let value=values[i][k]
      if(!value) return
      if(/url\(/i.test(value)){
        const ref=/^url\(["']?(?:[^#]*?)#([\w.:-]+)["']?\)$/.exec(value)
        if(!ref) return
        value='url(#'+ref[1]+')'
      }
      if(!i||value!==baseline[k]||el.hasAttribute(name)||['fill','stroke','font-size','color','text-anchor'].includes(name)) el.setAttribute(name,value)
    })
  })
  svg.querySelectorAll('style').forEach(el=>el.remove())
  svg.setAttribute('width',w)
  svg.setAttribute('height',h)
  const data=new XMLSerializer().serializeToString(svg)
  svg.remove()
  return data
}

window.onmessage=async e=>{
  if(e.source!==parent||typeof e.data?.source!=='string') return
  const {id,source}=e.data
  try{
    mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral',htmlLabels:false,
      flowchart:{htmlLabels:false},maxTextSize:50000,maxEdges:500,suppressErrorRendering:true})
    const {svg}=await mermaid.render('drawing',source)
    parent.postMessage({id,svg:image(svg)},'*')
  }catch(error){
    document.body.replaceChildren()
    parent.postMessage({id,error:String(error.message||error).slice(0,450)},'*')
  }
}
