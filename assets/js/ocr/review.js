// Keep untouched review ranges valid as users edit earlier words.
export function revise(result,text) {
  const old=result.text
  let start=0,end=old.length
  const delta=text.length-old.length
  while(start<old.length && old[start]===text[start]) start++
  while(end>start && end+delta>start && old[end-1]===text[end+delta-1]) end--
  result.flags=result.flags?.filter(word=>{
    if(word.start+word.value.length<=start) return true
    if(word.start<end) return false
    word.start+=delta
    return true
  })
  result.text=text
  result.edited=true
}

export function review(get) {
  const marks=get('marks'),check=get('check'),field=get('text')
  let current=-1
  function select(word,i) {
    marks.children[current]?.classList.remove('current')
    current=i
    const box=marks.children[i]
    box.classList.add('current')
    box.scrollIntoView({block:'nearest',inline:'nearest'})
    field.focus()
    field.setSelectionRange(word.start,word.start+word.value.length)
    check.textContent=`Check ${i+1} of ${marks.childElementCount} →`
  }
  return function show(result) {
    const flags=result?.flags || []
    marks.replaceChildren()
    current=-1
    check.hidden=!flags.length
    check.textContent=`Review ${flags.length} uncertain word${flags.length===1?'':'s'}`
    check.onclick=()=>marks.children[(current+1)%flags.length]?.click()
    const canvas=get('sheet').querySelector('canvas')
    for(const [i,word] of flags.entries()) {
      const box=document.createElement('button')
      box.setAttribute('aria-label','Review '+word.value)
      box.title=word.value
      box.tabIndex=-1
      box.style.left=word.x/canvas.width*100+'%'
      box.style.width=word.w/canvas.width*100+'%'
      box.style.top=word.y/canvas.height*100+'%'
      box.style.height=word.h/canvas.height*100+'%'
      box.onclick=()=>select(word,i)
      marks.append(box)
    }
  }
}
