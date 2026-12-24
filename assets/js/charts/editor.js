import {init} from '../../vendor/echarts-6.1.0/echarts.esm.min.js'
import {studio,saveImage} from '../shared/studio.js'
import {webTables} from '../csv/html.js'
import {writeCSV} from '../csv/table.mjs'
import {dataset,plot,circular} from './model.mjs'
import {options,schemes} from './options.mjs'

const sample=`Month,Online,In store
Jan,86,48
Feb,54,62
Mar,103,79
Apr,95,65
May,125,83
Jun,148,94`
const types={
  Bar:'M4 21V11H8V21ZM11 21V4H15V21ZM18 21V8H22V21Z',
  Horizontal:'M3 3H20V7H3ZM3 10H12V14H3ZM3 17H17V21H3Z',
  Line:'M2 19L9 9L14 15L22 4',
  Area:'M2 21V16L8 7L14 13L22 3V21Z',
  Pie:'M10 3A9 9 0 1 0 21 14H10ZM14 2V10H22A9 9 0 0 0 14 2Z',
  Doughnut:'M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2ZM12 8A4 4 0 1 0 12 16A4 4 0 1 0 12 8Z',
  Scatter:'M4 18h2v2H4ZM8 10h2v2H8ZM13 14h2v2H13ZM15 4h2v2H15ZM20 8h2v2H20Z'
}
export function chartMaker(root){
  const {get,say,open,save,error}=studio(root,'charts',`
    <link rel="stylesheet" href="/assets/css/charts.css">
    <div class="row spread">
      <div class="row"><button data-browse>Open file</button><button data-sample>Try sample</button><button data-clear>Clear</button></div>
      <small data-info></small>
    </div>
    <div class="chart-types">${Object.entries(types).map(([name,path])=>`<button data-kind-name="${name.toLowerCase()}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${path}" fill-rule="evenodd"/></svg>${name}</button>`).join('')}</div>
    <div class="chart-grid">
      <div class="stack chart-source">
        <label>Chart data<textarea rows="7" spellcheck="false" placeholder="Paste your table, CSV or JSON here"></textarea></label>
        <label class="check"><input type="checkbox" data-head checked>First row has headings</label>
        <label>Labels / X axis<select data-x></select></label>
        <fieldset><legend>Values / Y axis</legend><div data-series></div></fieldset>
      </div>
      <div class="stack chart-result">
        <label>Chart title<input data-title maxlength="120" placeholder="Add a title"></label>
        <div class="chart-frame">
          <div class="chart-preview"></div>
          <p data-warning hidden></p>
        </div>
        <div class="row">
          <button data-png class="primary">Download PNG</button><button data-svg>Download SVG</button><button data-csv>Download CSV</button>
        </div>
      </div>
    </div>
    <div class="stack sheet">
      <div class="fields">
        <label>Colors<select data-scheme>${schemes.map(key=>`<option>${key}</option>`).join('')}</select></label>
        <label>Group categories<select data-group><option value="none">Keep rows</option><option value="sum">Sum</option><option value="average">Average</option></select></label>
        <label>Sort by first value<select data-sort><option value="original">Original order</option><option value="desc">High to low</option><option value="asc">Low to high</option></select></label>
        <label>Rows to show<select data-limit><option value="0">All rows</option><option>5</option><option>10</option><option>20</option><option>50</option><option>100</option></select></label>
      </div>
      <div class="row">
        <label class="check"><input type="checkbox" data-labels>Data labels</label>
        <label class="check"><input type="checkbox" data-legend checked>Legend</label>
        <label class="check"><input type="checkbox" data-stack>Stack series</label>
      </div>
    </div>
    <details data-table hidden><summary>Plotted values</summary><div class="scroll"><table></table></div><small>Showing up to 100 rows. Download CSV for the full chart data.</small></details>`)
  const field=name=>get('[data-'+name+']')
  const input=get('textarea'),axis=field('x'),series=field('series'),preview=get('.chart-preview')
  const downloads=['png','svg','csv'].map(field)
  let kind='bar',data,values,chart,timer,filename='chart',example=false
  // A pie has one series and a scatter plot needs a numeric X axis. Keep
  // those choices independent from the category charts for this table.
  const selections=new Map()
  const family=()=>circular(kind)?'pie':kind==='scatter'?'scatter':'category'
  const selected=()=>Array.from(series.querySelectorAll(':checked'),el=>+el.value)
  function invalidate(message=''){
    downloads.forEach(b=>b.disabled=true)
    values=null
    chart?.clear()
    field('table').hidden=true
    field('info').textContent=''
    field('warning').hidden=!message
    field('warning').textContent=message
    field('warning').dataset.kind=message?'error':''
    preview.hidden=!!message
  }
  function columns(keep=selected()){
    series.replaceChildren()
    if(!data) return
    const xs=data.series.filter(i=>i!==+axis.value)
    let chosen=keep.filter(i=>xs.includes(i))
    if(!chosen.length) chosen=xs.slice(0,4)
    if(circular(kind)) chosen=chosen.slice(0,1)
    for(const i of xs){
      const el=document.createElement('input'),label=document.createElement('label')
      el.type=circular(kind)?'radio':'checkbox'
      el.name='chart-series'
      el.value=i
      el.checked=chosen.includes(i)
      label.className='check'
      label.append(el,data.headers[i])
      series.append(label)
    }
  }
  function table(){
    if(!values||!field('table').open) return
    const target=get('table')
    target.replaceChildren()
    for(const [i,row] of [values.headers,...values.rows.slice(0,100)].entries()){
      const tr=target.insertRow()
      for(const cell of row){
        const el=document.createElement(i?'td':'th')
        el.textContent=cell??'—'
        tr.append(el)
      }
    }
  }
  function draw(){
    say()
    if(!data) return
    const ys=selected()
    field('group').disabled=kind==='scatter'
    field('stack').disabled=ys.length<2||!['bar','horizontal','area'].includes(kind)
    try{
      values=plot(data,{x:+axis.value,ys,kind,group:field('group').value,sort:field('sort').value,limit:+field('limit').value})
      field('warning').hidden=true
      field('warning').dataset.kind=''
      preview.hidden=false
      chart??=init(preview,null,{renderer:'svg'})
      if(chart.getWidth()!==preview.clientWidth) chart.resize()
      const settings={kind,title:field('title').value.trim(),scheme:field('scheme').value,labels:field('labels').checked,
        legend:field('legend').checked,stack:!field('stack').disabled&&field('stack').checked}
      chart.setOption(options(values,settings,preview.clientWidth),true)
      const counts=[example?'Sample data':'',values.rows.length.toLocaleString()+' rows',ys.length+' series',
        values.missing?values.missing+' missing or nonnumeric values':'',values.skipped?values.skipped+' invalid X values skipped':'']
      field('info').textContent=counts.filter(Boolean).join(' · ')
      downloads.forEach(b=>b.disabled=false)
      field('table').hidden=false
      table()
    }catch(e){invalidate(e.message)}
  }
  function parse(){
    clearTimeout(timer)
    const old=data?.headers,keep=selected(),x=axis.value
    say()
    try{
      data=dataset(input.value,field('head').checked)
      const same=old&&old.length===data.headers.length&&old.every((s,i)=>s===data.headers[i])
      if(!same) selections.clear()
      axis.replaceChildren(...data.headers.map((s,i)=>new Option(s,i)))
      if(same) axis.value=x
      else if(kind==='scatter') axis.value=data.series[0]
      else axis.value=Math.max(0,data.headers.findIndex((_,i)=>!data.series.includes(i)))
      columns(same?keep:[])
      draw()
    }catch(e){
      data=null
      axis.replaceChildren()
      columns()
      invalidate(input.value.trim()?e.message:'Paste a table or open a data file to draw a chart.')
    }
  }
  function replace(text,name='chart',demo=false){
    example=demo
    input.value=text
    filename=name
    data=null
    field('head').checked=true
    field('group').value='none'
    field('sort').value='original'
    field('limit').value='0'
    parse()
  }
  input.onfocus=()=>{if(example) input.select()}
  input.oninput=()=>{
    example=false
    clearTimeout(timer)
    downloads.forEach(b=>b.disabled=true)
    timer=setTimeout(parse,180)
  }
  input.onpaste=e=>{
    try{
      const html=e.clipboardData.getData('text/html')
      const grid=html&&webTables(html)[0]
      if(grid){
        e.preventDefault()
        replace(writeCSV(grid.rows,'\t',false))
      }else if(example){
        e.preventDefault()
        replace(e.clipboardData.getData('text/plain'))
      }
    }catch(err){e.preventDefault();error(err)}
  }
  for(const button of root.querySelectorAll('[data-kind-name]')){
    button.setAttribute('aria-pressed',button.dataset.kindName===kind)
    button.onclick=()=>{
      if(data) selections.set(family(),{x:axis.value,ys:selected()})
      kind=button.dataset.kindName
      root.querySelectorAll('[data-kind-name]').forEach(b=>b.setAttribute('aria-pressed',b===button))
      const saved=selections.get(family())
      if(data&&saved) axis.value=saved.x
      if(kind==='scatter'&&data&&!data.series.includes(+axis.value)) axis.value=data.series[0]
      columns(saved?.ys)
      draw()
    }
  }
  axis.onchange=()=>{columns();draw()}
  series.onchange=draw
  field('head').onchange=parse
  field('title').oninput=draw
  field('table').ontoggle=table
  for(const name of ['scheme','group','sort','limit','labels','legend','stack']) field(name).onchange=draw
  field('clear').onclick=()=>{field('title').value='';replace('');input.focus()}
  field('sample').onclick=()=>replace(sample,'chart',true)
  open('.csv,.tsv,.txt,.json',16,replace)
  for(const format of ['png','svg']) field(format).onclick=()=>{
    const svg=chart.renderToSVGString({useViewBox:true})
    saveImage(save,filename,format,svg).catch(error)
  }
  field('csv').onclick=()=>{
    const rows=[values.headers,...values.rows.map(row=>row.map(n=>String(n??'')))]
    save(filename+'.csv','\uFEFF'+writeCSV(rows,',',true),'text/csv;charset=utf-8')
  }
  new ResizeObserver(()=>{
    if(!root.hidden&&chart&&values&&preview.clientWidth&&chart.getWidth()!==preview.clientWidth) draw()
  }).observe(preview)
  replace(sample,'chart',true)
  return {refresh:parse,cancel(){clearTimeout(timer);chart?.dispose();chart=null}}
}
