export function targets(text,count,max=count) {
  const pages=new Set()
  for(const part of text.split(',')) {
    const match=part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    const first=Number(match?.[1]),last=Number(match?.[2]||first)
    if(!match||first<1||last>count||last<first) throw Error('Enter pages from 1 to '+count+', such as 1, 3-5.')
    for(let i=first;i<=last;i++) {
      pages.add(i)
      if(pages.size>max) throw Error('Select up to '+max+' pages at a time.')
    }
  }
  return pages
}
