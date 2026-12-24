const palettes={
  Lake:['#20685b','#c56d31','#526ca3','#b54258','#968130','#734f8e','#649f9d','#9b4c31'],
  Ocean:['#22568a','#409fc2','#22484a','#6189cb','#45b89b','#574478','#197589','#a35d8a'],
  Sunset:['#993f50','#eb9258','#4c4d85','#db607d','#81512b','#a69334','#982b69','#b36031'],
  Contrast:['#0072b2','#d55e00','#009e73','#cc79a7','#815708','#56b4e9','#735093','#383838']
}
export const schemes=Object.keys(palettes)

export function options({headers,rows},settings,width){
  const {kind,title,scheme,labels,legend,stack}=settings
  const narrow=width<500,horizontal=kind==='horizontal',scatter=kind==='scatter'
  const pie=kind==='pie'||kind==='doughnut'
  const bar=kind==='bar'||horizontal
  const categories=rows.map(row=>row[0])
  const top=(title?52:14)+(legend?36:0)
  const result={
    animation:false,backgroundColor:'#fff',color:palettes[scheme],textStyle:{fontFamily:'Arial, sans-serif',color:'#373933'},
    title:{show:!!title,text:title,left:'center',top:12,textStyle:{fontSize:narrow?16:20,width:Math.max(120,width-42),overflow:'truncate'}},
    tooltip:{trigger:pie||scatter?'item':'axis',renderMode:'richText',confine:true,axisPointer:{type:bar?'shadow':'line'}},
    legend:{show:legend,type:'scroll',left:14,right:14,top:title?44:10,selectedMode:false},
    aria:{enabled:true}
  }
  if(pie){
    result.series=[{
      name:headers[1],type:'pie',top,bottom:10,radius:[kind==='pie'?0:'39%',narrow?'70%':'71%'],
      label:{show:labels,formatter:'{b} {d}%',position:narrow?'inside':'outside',overflow:'truncate',width:narrow?70:100},
      labelLayout:{hideOverlap:true},itemStyle:{borderColor:'#fff',borderWidth:1.5},
      data:rows.filter(row=>row[1]!==null).map(row=>({name:row[0],value:row[1]}))
    }]
    return result
  }
  const category={type:'category',data:categories,inverse:horizontal,boundaryGap:bar,
    axisLabel:{width:horizontal?Math.min(120,width*.26):85,overflow:'truncate',hideOverlap:true,rotate:!horizontal&&rows.length>5?35:0}}
  const value={type:'value',splitLine:{lineStyle:{color:'#e5e8e5'}},axisLabel:{hideOverlap:true}}
  result.grid={left:16,right:labels?42:22,top,bottom:scatter?42:20,containLabel:true}
  result.xAxis=scatter?{...value,name:headers[0],nameLocation:'middle',nameGap:26,scale:true}:horizontal?value:category
  result.yAxis=horizontal?category:{...value,scale:scatter}
  result.series=headers.slice(1).map((name,i)=>({
    name,type:scatter?'scatter':bar?'bar':'line',barMaxWidth:64,
    stack:stack?'group':undefined,areaStyle:kind==='area'?{opacity:.23}:undefined,
    symbolSize:scatter?10:7,showSymbol:rows.length<=60,
    label:{show:labels,position:stack?'inside':horizontal?'right':'top'},
    labelLayout:{hideOverlap:true},
    data:scatter?rows.filter(row=>row[i+1]!==null).map(row=>[row[0],row[i+1]]):rows.map(row=>row[i+1])
  }))
  return result
}
