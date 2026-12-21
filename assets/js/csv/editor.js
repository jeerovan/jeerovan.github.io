import {documentTool,button} from '../shared/document-tool.js'
import {fileWorker} from '../shared/file-worker.js'
import {bindLanguagePicker} from '../ocr/picker.js'
import {intro,body,renderGrid} from './view.js'
import {webTables} from './html.js'
import {checkSize,readText,writeCSV,clean,view,uniqueNames,summary} from './table.mjs'

const separator=value=>value==='tab'?'\t':value
const same=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i])
const headings=n=>Array.from({length:n},(_,i)=>'Column '+(i+1))
function sheet({rows,title,notice},header) {
  return {title,notice,header:header?rows[0]:headings(rows[0].length),useHeader:header,rows:header?rows.slice(1):rows}
}

export function csvEditor(root) {
  const {get,say,choose,run,cancel,download,show}=documentTool(root,'csv',{
    prompt:'Paste a table or open a file',intro,body,accept:'.csv,.tsv,.txt,.html,.htm,.pdf,image/*',
    pick:'Choose file',change:'Change file',hint:'CSV, TSV, HTML, PDF or an image',
    extra:button('read','Read pasted text')+button('new','Blank table')
  })
  const language=root.querySelector('#csv-language')
  bindLanguagePicker(language,root.querySelector('[role=status]'))
  const past=[],future=[]
  let tables=[],data,indices=[],page=0,step,dirty=false,timer
  const column=()=>+get('column').value
  const filter=()=>({column:column(),term:get('filter').value,match:get('match').value})
  const current=()=>+get('table').value
  const discard=()=>!dirty||confirm('Discard unsaved table changes?')
  function controls() {
    get('undo').disabled=!past.length
    get('redo').disabled=!future.length
    const j=column()
    for(const key of ['ascending','descending','left','right','drop','split']) get(key).disabled=j<0
    get('left').disabled=j<=0
    get('right').disabled=j<0||j===data.header.length-1
    get('drop').disabled=j<0||data.header.length===1
  }
  function remember() {
    dirty=true
    past.push(data)
    const max=Math.min(35,Math.max(2,Math.floor(4000000/(data.rows.length*data.header.length))))
    if(past.length>max) past.shift()
    future.length=0
    controls()
  }
  function assign(next) {
    tables[current()]=data=next
  }
  function edit(i,j,value) {
    const row=(i<0?data.header:data.rows[i]).slice()
    if(value===row[j]) return
    remember()
    row[j]=value
    if(i<0) {
      assign({...data,header:row,useHeader:true})
      columns(j)
    } else {
      const rows=data.rows.slice()
      rows[i]=row
      assign({...data,rows})
      if(get('filter').value||get('match').value==='empty') {
        clearTimeout(timer);timer=setTimeout(refresh,180)
      } else get('stats').textContent=summary(rows,indices,column())
    }
  }
  function columns(j=column()) {
    get('column').replaceChildren(new Option('All columns','-1'),...uniqueNames(data.header).map((h,i)=>new Option(h,i)))
    get('column').value=j>=data.header.length?-1:j
    controls()
  }
  function refresh(reset=false) {
    clearTimeout(timer)
    if(!data) return
    if(reset) {
      get('filter').value=''
      get('match').value='contains'
      page=0
    }
    get('filter').disabled=get('match').value==='empty'
    indices=view(data.rows,filter())
    get('stats').textContent=summary(data.rows,indices,column())
    step=Math.min(50,Math.floor(1800/data.header.length))
    const count=Math.max(1,Math.ceil(indices.length/step))
    page=Math.max(0,Math.min(count-1,page))
    get('page').max=count;get('page').value=page+1
    get('prev').disabled=!page;get('next').disabled=page===count-1
    get('total').textContent='of '+count.toLocaleString()
    get('count').textContent=indices.length.toLocaleString()+' of '+data.rows.length.toLocaleString()+' rows · '+data.header.length+' columns'
    get('notice').textContent=[data.notice,data.useHeader?'':'Generated headings are excluded from CSV and Excel.',
      indices.length<data.rows.length?'Only matching rows will be exported.':''].filter(Boolean).join(' ')
    renderGrid(root,data,indices,page,step,edit,i=>modify({...data,rows:data.rows.filter((_,index)=>index!==i)}))
    get('scroll').scrollTop=0
    controls()
  }
  function modify(next,reset=false,j=column()) {
    checkSize(next.rows.length+1,next.header.length)
    remember()
    assign(next);columns(j);refresh(reset)
  }
  function action(id,fn) {
    get(id).onclick=()=>{say('');try{fn()}catch(e){say(e.message,'error')}}
  }
  function focusTable() {
    past.length=future.length=0
    data=tables[current()]
    columns(-1);refresh(true)
  }
  function display(result,name) {
    if(!result.length) throw Error('No tables found. Try copying the cells as plain text.')
    tables=result.map(table=>sheet(table,get('headers').checked))
    dirty=false
    get('choices').hidden=tables.length<2
    get('table').replaceChildren(...tables.map((t,i)=>new Option((t.title||'Table '+(i+1))+' · '+t.rows.length+' rows',i)))
    get('paste').value=''
    formatOptions()
    show(name)
    focusTable()
  }
  function parse(text,html) {
    if(html) {
      const result=webTables(html)
      if(result.length) return result
    }
    if(/^\s*<(?:!doctype html|html|table|tr)[\s>]/i.test(text)) return webTables(text)
    const {rows,sep,uneven}=readText(text,separator(get('separator').value))
    get('delimiter').value=sep==='\t'?'tab':sep
    return [{rows,notice:uneven?'Rows had different lengths. Short rows were padded with empty cells.':''}]
  }
  function addRows(rows,skipHeader=data.useHeader) {
    if(skipHeader && rows.length && same(rows[0],data.header)) rows=rows.slice(1)
    if(rows.some(r=>r.length!==data.header.length)) throw Error('Column count differs from this table.')
    modify({...data,rows:data.rows.concat(rows.map(row=>row.slice()))},true)
    say('Added '+rows.length+' rows.')
  }
  function pasted(el,append) {
    el.onpaste=e=>{
      const html=e.clipboardData?.getData('text/html'),text=e.clipboardData?.getData('text/plain')
      if(!html&&!text) return
      e.preventDefault()
      if(append) get('appendBox').close()
      run('Reading clipboard…',async()=>{
        const result=parse(text,html)
        if(!append) display(result,'Pasted table')
        else if(result.length===1) addRows(result[0].rows)
        else throw Error('Append one table at a time.')
      })
    }
  }
  pasted(get('paste'),false);pasted(get('more'),true)
  document.addEventListener('paste',e=>{
    if(root.hidden||get('work').inert||get('empty').hidden||e.defaultPrevented||e.target.closest('input,textarea,[contenteditable]')) return
    get('paste').onpaste(e)
  })
  action('read',()=>display(parse(get('paste').value),'Pasted table'))
  action('new',()=>display([{rows:[...(get('headers').checked?[headings(4)]:[]),...Array.from({length:5},()=>Array(4).fill(''))]}],'Untitled table'))
  action('append',()=>{get('more').value='';get('appendBox').showModal()})
  action('dismiss',()=>get('appendBox').close())
  action('join',()=>{get('appendBox').close();const result=parse(get('more').value);if(result.length!==1) throw Error('Append one table at a time.');addRows(result[0].rows)})
  choose(file=>{
    if(!discard()) return
    run('Reading file…',async (signal,progress)=>{
      let result
      if(/\.(?:csv|txt|tsv|html?)$/i.test(file.name)) {
        if(file.size>32000000) throw Error('Choose a file up to 32 MB.')
        const bytes=await file.arrayBuffer()
        signal.throwIfAborted()
        const encoding=new Uint8Array(bytes)[0]===255?'utf-16le':'utf-8'
        result=parse(new TextDecoder(encoding,{fatal:true}).decode(bytes))
      } else {
        const {readTables}=await import('./documents.js')
        result=await readTables(file,{language:language.value,range:get('range').value,force:get('force').checked},signal,progress)
      }
      signal.throwIfAborted()
      display(result,file.name)
      say('')
    })
  })
  get('table').onchange=focusTable
  action('clear',()=>{
    if(!discard()) return
    clearTimeout(timer)
    dirty=false;data=null;tables=[];indices=[]
    past.length=future.length=0
    for(const id of ['table','column']) get(id).replaceChildren()
    for(const id of ['paste','more','find','replacement','filter','range']) get(id).value=''
    for(const el of root.querySelectorAll('thead,tbody')) el.replaceChildren()
    show(null)
  })
  action('merge',()=>{
    const matches=tables.filter(t=>t!==data&&same(t.header,data.header))
    if(!matches.length) throw Error('No other tables have matching headings.')
    addRows(matches.flatMap(t=>t.rows),false)
  })
  function restore(from,to) {
    to.push(data);assign(from.pop());columns();refresh(true)
  }
  action('undo',()=>restore(past,future));action('redo',()=>restore(future,past))
  get('column').onchange=get('match').onchange=()=>{page=0;refresh()}
  get('filter').oninput=()=>{clearTimeout(timer);page=0;timer=setTimeout(refresh,130)}
  action('resetFilter',()=>refresh(true))
  action('next',()=>{page++;refresh()})
  action('prev',()=>{page--;refresh()})
  get('page').onchange=e=>{page=Math.floor(+e.target.value)-1;refresh()}
  for(const [key,direction] of [['ascending',1],['descending',-1]]) action(key,()=>{
    modify({...data,rows:view(data.rows,{sort:column(),direction}).map(i=>data.rows[i])})
  })
  for(const key of ['trim','blank','unique','replace']) action(key,()=>{
    const find=get('find').value
    if(key==='replace'&&!find) throw Error('Enter text to replace.')
    const selected=new Set(view(data.rows,filter()))
    const rows=data.rows.filter((_,i)=>selected.has(i))
    const result=clean(rows,key,column(),find,get('replacement').value)
    const keep=new Set(result)
    let n=0
    const updated=key==='trim'||key==='replace'?data.rows.map((r,i)=>selected.has(i)?result[n++]:r)
      :data.rows.filter((r,i)=>!selected.has(i)||keep.has(r))
    modify({...data,rows:updated})
    if(key==='blank'||key==='unique') say('Removed '+(rows.length-result.length)+' rows.')
  })
  action('row',()=>{
    modify({...data,rows:data.rows.concat([data.header.map(()=>'')])},true)
    page=Math.floor((data.rows.length-1)/step);refresh()
    root.querySelector('tbody tr:last-child textarea')?.focus()
  })
  action('heading',()=>{
    if(!data.useHeader&&!data.rows.length) throw Error('Add a row first.')
    modify(data.useHeader?{...data,rows:[data.header,...data.rows],header:headings(data.header.length),useHeader:false}
      :{...data,header:data.rows[0],rows:data.rows.slice(1),useHeader:true},true)
  })
  for(const key of ['left','right','drop','col','split']) action(key,()=>{
    const j=column(),sep=get('splitOn').value,offset=key==='left'?-1:key==='right'?1:0
    if(key==='drop'&&!confirm('Delete this column and all its values?')) return
    let width=1
    if(key==='split') {
      if(!sep) throw Error('Enter the separator for this column.')
      width=data.rows.reduce((n,r)=>Math.max(n,r[j].split(sep,257).length),1)
      if(width===1) throw Error('This column has no matching separator.')
    }
    checkSize(data.rows.length+1,data.header.length+width-1+(key==='col'?1:0))
    function change(row,header=false) {
      const copy=row.slice()
      if(offset) [copy[j],copy[j+offset]]=[copy[j+offset],copy[j]]
      if(key==='col') copy.push(header?'Column '+(row.length+1):'')
      if(key==='drop') copy.splice(j,1)
      if(key==='split') {
        const values=row[j].split(sep)
        copy.splice(j,1,...Array.from({length:width},(_,i)=>header?row[j]+' '+(i+1):values[i]||''))
      }
      return copy
    }
    modify({...data,header:change(data.header,true),rows:data.rows.map(row=>change(row))},true,key==='col'?data.header.length:j+offset)
  })
  function visible() {
    const rows=view(data.rows,filter()).map(i=>data.rows[i])
    if(!rows.length) throw Error('No visible rows to export.')
    return rows
  }
  const withHead=rows=>data.useHeader?[data.header,...rows]:rows
  action('copy',()=>{
    const text=writeCSV(withHead(visible()),'\t',true)
    navigator.clipboard.writeText(text).then(()=>say('Copied as tab-separated text.'),()=>say('Clipboard blocked. Download a TSV file instead.','error'))
  })
  function formatOptions() {
    const f=get('format').value
    get('delimiterLabel').hidden=get('safeLabel').hidden=f!=='csv'
    get('numbersLabel').hidden=f!=='xlsx'&&f!=='sqlite'
    get('dbLabel').hidden=f!=='sqlite'
    get('tip').textContent=({
      csv:'Protection prefixes formula-like values with an apostrophe. Choose Excel to preserve text exactly.',
      sqlite:'Creates a new database with one table. Duplicate or missing column names are made unique.',
      xlsx:'Text keeps leading zeros. Numeric conversion skips long identifiers and values with leading zeros.',
      pdf:'Wide tables continue in groups of seven columns. Up to 500 pages.'
    })[f]
    const name={csv:get('delimiter').value==='tab'?'TSV':'CSV',xlsx:'Excel',pdf:'PDF',sqlite:'SQLite'}
    get('save').textContent='Download '+name[f]
  }
  get('format').onchange=get('delimiter').onchange=formatOptions
  formatOptions()
  get('save').onclick=()=>run('Preparing download…',async signal=>{
    const rows=visible(),format=get('format').value
    if(format==='csv') {
      const sep=separator(get('delimiter').value)
      const blob=new Blob(['\uFEFF',writeCSV(withHead(rows),sep,get('safe').checked)],{type:'text/csv;charset=utf-8'})
      download(blob,sep==='\t'?'table.tsv':'table.csv')
      return
    }
    const header=format==='sqlite'?uniqueNames(data.header):data.header
    const blob=await fileWorker(new URL('./export-worker.js',import.meta.url),{format,rows,header,useHeader:data.useHeader,
      dbName:get('dbName').value.trim(),numbers:get('numbers').checked},signal)
    signal.throwIfAborted()
    download(blob,'table.'+format)
  })
  return {cancel(){cancel();get('appendBox').close()},refresh(){}}
}
