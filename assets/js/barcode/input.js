import {fields,parseTable,tableRows,sequence,validate,defaults,flags,measures,presets} from './model.mjs'

const examples={CODE128:['TEA-0042','TEA-0043'],EAN13:['4006381333931','5901234123457'],EAN8:['96385074','12345670'],UPC:['036000291452','012345678905']}
const separators={auto:'auto',tab:'\t',comma:',',semi:';'}
const keys=Object.keys(fields)
export function productForm(root,get,change) {
  let mode='single',table,columns,format='CODE128'
  const value=id=>get(id).value
  const tabs=root.querySelectorAll('button[data-mode]')
  function selectMode(key) {
    mode=key
    for(const tab of tabs) {
      const active=tab.dataset.mode===mode
      tab.setAttribute('aria-pressed',active)
      get(tab.dataset.mode).hidden=!active
    }
    get('format').disabled=mode==='series'
    get('format').value=mode==='series'?'CODE128':format
    change()
  }
  tabs.forEach(tab=>tab.onclick=()=>selectMode(tab.dataset.mode))
  function sample() {
    const [first,second]=examples[format]
    return `code,name,variant,price,sku,copies\r\n${first},Assam black tea,,249,,3\r\n${second},"Tea, Darjeeling",,295,,2`
  }
  function setList(data) {
    get('separator').value='auto'
    get('list').value=data
    table=columns=null
    change()
  }
  function reset(clear) {
    if(mode==='batch') return setList(clear?'':sample())
    const data=mode==='single'?{code:examples[format][0],name:'Assam black tea',variant:'',price:'₹249',sku:'',copies:1}:
      {prefix:'BIN-','start-code':'0001',step:1,count:12,each:1}
    for(const [key,v] of Object.entries(data)) get(key).value=clear && typeof v==='string'?'':v
    change()
  }
  get('example').onclick=()=>reset(false)
  get('clear').onclick=()=>reset(true)
  function batch() {
    if(!table) {
      get('map').hidden=true
      table=parseTable(value('list'),separators[value('separator')])
      // Corrections to data rows should preserve manual column assignments.
      if(columns && columns.width===table.width && columns.first===JSON.stringify(table.rows[0])) {
        table.mapping=columns.mapping
        table.header=columns.header
      }
      get('header').checked=table.header
      get('map').hidden=table.width===1
      if(table.width>1) for(const key of keys) {
        const select=get('map-'+key)
        const titles=Array.from({length:table.width},(_,i)=>new Option(
          (i+1)+' · '+((table.rows[0][i] || '').slice(0,45) || 'Column '+(i+1)),i))
        if(key!=='code') titles.unshift(new Option('Omit',-1))
        select.replaceChildren(...titles)
        select.value=table.mapping[key]
      }
    }
    table.header=get('header').checked
    return tableRows(table)
  }
  function rows() {
    if(mode==='batch') return batch()
    if(mode==='series') return sequence({prefix:value('prefix'),start:value('start-code'),count:+value('count'),step:+value('step'),copies:value('each')})
    return [{...Object.fromEntries(keys.map(k=>[k,value(k)])),line:1}]
  }
  function read() {
    const type=value('format')
    get('help').textContent=type==='CODE128'?'Use letters, numbers or symbols for internal stock codes.':
      'Enter an assigned retail number. Leave off the last digit to calculate it. This tool cannot issue product numbers.'
    get('show-digits').disabled=get('bar').disabled=type!=='CODE128'
    get('check').textContent=''
    const data=validate(rows(),type)
    if(mode==='single' && type!=='CODE128' && data.items.length) {
      const item=data.items[0]
      get('check').textContent=(item.added?'Check digit added':'Check digit verified')+' · '+item.value
    }
    return {...data,format:type,mode}
  }
  function edit(id) {
    if(id==='format') format=value('format')
    if(id==='separator' || !value('list').trim()) columns=null
    if(id==='separator' || id==='list') table=null
    if(table && (id==='header' || id.startsWith('map-'))) {
      if(id!=='header') table.mapping[id.slice(4)]=+value(id)
      columns={first:JSON.stringify(table.rows[0]),width:table.width,mapping:table.mapping,header:get('header').checked}
    }
  }
  function useFormat(type) {
    format=type
    selectMode(mode==='series' && type!=='CODE128'?'single':mode)
  }
  return {sample,setList,read,edit,useFormat}
}

export const dimension=(mm,unit)=>+(mm/(unit==='in'?25.4:1)).toFixed(5)

export function labelForm(get) {
  const cfg={...defaults}
  function sync() {
    for(const key of ['paper','preset','dpi','unit','font','bar','start']) get(key).value=cfg[key]
    for(const key of measures) {
      get(key).value=Number.isFinite(cfg[key])?dimension(cfg[key],cfg.unit):''
    }
    for(const key of flags) get('show-'+key).checked=cfg[key]
    get('start-box').hidden=get('spacing').hidden=cfg.paper==='Roll'
  }
  function edit(id) {
    const input=get(id)
    if(id==='preset') {
      cfg.preset=input.value
      if(cfg.preset==='custom') get('dimensions').open=true
      else Object.assign(cfg,presets[cfg.preset],{start:1,dx:0,dy:0})
      sync()
    } else if(id==='unit' || id==='paper') {
      cfg[id]=input.value
      if(id==='paper') Object.assign(cfg,{preset:'custom',start:1})
      sync()
    } else if(measures.includes(id)) {
      cfg[id]=input.valueAsNumber*(cfg.unit==='in'?25.4:1)
      if(!['dx','dy'].includes(id)) cfg.preset=get('preset').value='custom'
    } else if(id.startsWith('show-') && flags.includes(id.slice(5))) cfg[id.slice(5)]=input.checked
    else if(['dpi','start','font','bar'].includes(id)) cfg[id]=input.value===''?NaN:+input.value
  }
  sync()
  return {cfg,edit,load(settings){Object.assign(cfg,settings);sync()}}
}
