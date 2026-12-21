// Classic worker for the unmodified browser build of sql.js.
const quote=value=>'"'+value.replaceAll('"','""')+'"'
const numeric=value=>/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)&&value.replace(/\D/g,'').length<=15

async function database({rows,header,dbName,numbers}) {
  const base='../../vendor/sql.js-1.17.0/sql-wasm-browser'
  importScripts(base+'.js')
  const wasm=await fetch(base+'.wasm')
  if(!wasm.ok) throw Error('Could not load the local SQLite engine.')
  const SQL=await initSqlJs({wasmBinary:await wasm.arrayBuffer()})
  if(!dbName || dbName.includes('\0') || /^sqlite_/i.test(dbName)) throw Error('Choose another table name.')
  const table=quote(dbName)
  const db=new SQL.Database()
  try {
    const columns=header.map((name,i)=>{
      const asNumber=numbers && rows.some(r=>r[i]!=='') && rows.every(r=>!r[i]||numeric(r[i]))
      return {definition:quote(name)+(asNumber?' NUMERIC':' TEXT'),asNumber}
    })
    db.run('CREATE TABLE '+table+' ('+columns.map(c=>c.definition).join(',')+')')
    db.run('BEGIN')
    const insert=db.prepare('INSERT INTO '+table+' VALUES ('+header.map(()=>'?').join(',')+')')
    try {
      for(const row of rows) insert.run(row.map((v,i)=>columns[i].asNumber&&v!==''?Number(v):v))
    } finally {insert.free()}
    db.run('COMMIT')
    return new Blob([db.export()],{type:'application/vnd.sqlite3'})
  } finally {db.close()}
}

function column(i) {
  let name=''
  for(i++;i;i=Math.floor((i-1)/26)) name=String.fromCharCode(65+(i-1)%26)+name
  return name
}

async function workbook({rows,header,useHeader,numbers}) {
  const {zip}=await import('../favicon/zip.js')
  const {escape}=await import('../shared/docx.js')
  const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships'
  const main=ns+'spreadsheetml/2006/main'
  const link=(kind,target)=>`<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="r1" Type="${rel}/${kind}" Target="${target}"/></Relationships>`
  const letters=header.map((_,i)=>column(i))
  const records=useHeader?[header,...rows]:rows
  const widths=header.map((_,j)=>Math.max(12,Math.min(55,...records.slice(0,150).map(row=>row[j].length+3))))
  const lines=[]
  for(let i=0;i<records.length;i++) {
    const cells=records[i].map((value,j)=>{
      if(value.length>32767) throw Error('A cell exceeds the Excel limit of 32,767 characters. Shorten it or choose CSV.')
      const ref=letters[j]+(i+1)
      if(numbers && (!useHeader||i) && numeric(value)) return '<c r="'+ref+'"><v>'+value+'</v></c>'
      const text=escape(value.replace(/_x[0-9a-f]{4}_/gi,s=>'_x005F_'+s.slice(1)))
      return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+text+'</t></is></c>'
    })
    lines.push('<row r="'+(i+1)+'">'+cells.join('')+'</row>')
  }
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml'
  const archive=zip({
    '[Content_Types].xml':`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/></Types>`,
    '_rels/.rels':link('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Table" sheetId="1" r:id="r1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${main}">
      ${useHeader?'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':''}
      <cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>
      <sheetData>${lines.join('')}</sheetData>
      ${useHeader?'<autoFilter ref="A1:'+letters.at(-1)+records.length+'"/>':''}</worksheet>`
  })
  return new Blob([archive],{type:mime+'.sheet'})
}

self.onmessage=async({data})=>{
  try {
    const {format}=data
    const result=format==='sqlite'?await database(data):format==='xlsx'?await workbook(data):
      await (await import('./pdf.js')).tablePDF(data)
    postMessage({result})
  } catch(e) {postMessage({error:e.message})}
}
