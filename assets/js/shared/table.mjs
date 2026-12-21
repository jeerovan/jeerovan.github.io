export function csv(text,delimiter=',',maxRows=Infinity,{maxLength=512000,keepBlank=false,maxCells=Infinity,allowBareQuotes=false}={}) {
  if(text.length>maxLength) throw new Error('Use a smaller list ('+maxLength/1000+' KB maximum).')
  const data=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  const rows=[]
  let row=[],field='',quoted=false,closed=false,cells=0
  for (let i=0;i<=data.length;i++) {
    const c=data[i] ?? '\n'
    if(quoted) {
      if (c!=='"') field+=c
      else if(data[i+1]==='"') {field+='"';i++}
      else {quoted=false;closed=true}
    } else if (c===delimiter || c==='\n') {
      if(row.length>=256) throw new Error('Use up to 256 columns.')
      if(++cells>maxCells) throw new Error('Use a smaller table with up to '+maxCells.toLocaleString()+' cells.')
      row.push(field)
      field=''
      closed=false
      if(c==='\n') {
        if(row.some(v=>v.trim()) || (keepBlank && (i<data.length || !data.endsWith('\n')))) rows.push(row)
        if(rows.length>maxRows) throw new Error('Use up to '+maxRows+' rows.')
        row=[]
      }
    } else if(!field && !closed && c==='"') quoted=true
    else if(closed || (c==='"'&&!allowBareQuotes)) throw new Error('Check quotes on row '+(rows.length+1)+'.')
    else field+=c
  }
  if (quoted) throw new Error('A quoted field is missing its closing quote.')
  return rows
}
