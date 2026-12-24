import MarkdownIt from '../../vendor/markdown-it-15.2.1/markdown-it.esm.min.mjs'
import {studio} from '../shared/studio.js'

const sample=`# A weekend by the lake

Pack **light** and leave time for a walk.

## Checklist

- [x] Book the cabin
- [ ] Pack a field guide

| Day | Plan |
| --- | --- |
| Saturday | Follow the shore |
| Sunday | Kayak at sunrise |

> Leave the shore as you found it.
`
const tools=[
  ['Heading','H2','## ','','Section title'],['Bold','B','**','**','bold'],
  ['Italic','I','*','*','italic'],['Strikethrough','S','~~','~~','removed'],
  ['Link','Link','[','](https://)','link text'],['Quote','Quote','> ','','Quote'],
  ['Bullet list','List','- ','','Item'],['Numbered list','1.','1. ','','Item'],
  ['Checklist','Tasks','- [ ] ','','Task'],['Inline code','Code','`','`','code'],
  ['Code block','Block','\u0060\u0060\u0060\n','\n\u0060\u0060\u0060','code'],
  ['Table','Table','','','| Name | Value |\n| --- | --- |\n| Item | 1 |']
]
const renderer=new MarkdownIt({html:false})
renderer.renderer.rules.image=(tokens,i)=>'<em>[Image · '+renderer.utils.escapeHtml(tokens[i].content)+']</em>'
renderer.renderer.rules.link_open=(tokens,i)=>{
  const href=tokens[i].attrGet('href')||''
  return /^(https?:|mailto:)/i.test(href)?
    '<a target="_blank" rel="noopener noreferrer" href="'+renderer.utils.escapeHtml(href)+'">':'<a>'
}
const styles=`body{max-width:48rem;margin:3rem auto;padding:0 1rem;font:17px/1.6 system-ui;color:#29271f;overflow-wrap:anywhere}
table{border-collapse:collapse}th,td{border:1px solid #c4b79c;padding:.4rem .7rem}
blockquote{border-left:4px solid #205448;padding-left:1em;margin-left:0}pre,code{background:#f3f1eb}pre{padding:1em;white-space:pre-wrap}a{color:#205448}`

export function markdownEditor(root){
  const {get,say,open,save}=studio(root,'markdown',`
    <link rel="stylesheet" href="/assets/css/markdown.css">
    <div class="row spread">
      <div class="row"><button data-browse>Open file</button><button data-sample>Try sample</button><button data-clear>Clear</button></div>
      <div class="modes">${['Write','Split','Preview'].map(mode=>`<button data-mode="${mode}">${mode}</button>`).join('')}</div>
    </div>
    <div class="row md-tools">${tools.map(([name,label],i)=>`<button data-format="${i}" aria-label="${name}" title="${name}">${label}</button>`).join('')}</div>
    <div class="work">
      <div class="md-source"><label class="caption" for="md-text">Markdown source</label>
        <textarea id="md-text" spellcheck="false" placeholder="# Start writing…" dir="auto"></textarea></div>
      <div class="md-output"><span class="caption">Live preview</span><article class="md-paper" dir="auto"></article></div>
    </div>
    <div class="row spread"><small data-count></small><button data-copy>Copy Markdown</button></div>
    <div class="row"><button class="primary" data-md>Download MD</button><button data-html>Download HTML</button><button data-print>Print / PDF</button></div>`)
  const input=get('textarea'),paper=get('.md-paper')
  let filename='document',timer
  function mode(value){
    root.dataset.mode=value
    root.querySelectorAll('button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===value))
  }
  function render(){
    clearTimeout(timer)
    const text=input.value
    let html=''
    if(text.length<=500000){
      try{html=renderer.render(text)}catch{say('This document is too complex to preview. Save the source or simplify it.','error')}
    }else say('Preview supports up to 500,000 characters. You can still save the source.','warning')
    paper.innerHTML=html
    const count=(paper.textContent||text).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu)?.length||0
    get('[data-count]').textContent=count.toLocaleString()+' words · '+text.length.toLocaleString()+' characters'
    for(const li of paper.querySelectorAll('li')){
      const node=li.firstChild
      if(node?.nodeType===3) node.data=node.data.replace(/^\[([ xX])\] /,(_,mark)=>mark===' '?'☐ ':'☑ ')
    }
    get('[data-print]').disabled=get('[data-html]').disabled=!html
    get('[data-copy]').disabled=get('[data-md]').disabled=!text
  }
  function change(){
    say()
    clearTimeout(timer)
    timer=setTimeout(render,90)
  }
  function replace(text,name='document'){
    if(input.value&&!confirm('Replace your current Markdown? Download it first to keep a copy.')) return
    filename=name
    input.value=text
    mode('Split')
    say()
    render()
    paper.scrollTop=0
  }
  function format(index){
    let [,,prefix,suffix,placeholder]=tools[index]
    const start=input.selectionStart,end=input.selectionEnd
    let value=input.value.slice(start,end)||placeholder
    if(!suffix&&prefix&&value.includes('\n')) value=value.replace(/\n/g,'\n'+prefix)
    if((!suffix||index===10)&&start&&input.value[start-1]!=='\n') prefix='\n'+prefix
    input.focus()
    const insert=prefix+value+suffix
    if(!document.execCommand('insertText',false,insert)) input.setRangeText(insert,start,end)
    input.setSelectionRange(start+prefix.length,start+prefix.length+value.length)
    render()
  }
  for(const button of root.querySelectorAll('[data-format]')){
    button.onmousedown=e=>e.preventDefault()
    button.onclick=()=>format(+button.dataset.format)
  }
  for(const button of root.querySelectorAll('button[data-mode]')) button.onclick=()=>mode(button.dataset.mode)
  input.oninput=change
  input.onkeydown=e=>{
    const index={b:1,i:2,k:4}[e.key.toLowerCase()]
    if(index&&(e.ctrlKey||e.metaKey)){e.preventDefault();format(index)}
  }
  input.onscroll=()=>{
    const span=input.scrollHeight-input.clientHeight
    if(span>0) paper.scrollTop=input.scrollTop/span*(paper.scrollHeight-paper.clientHeight)
  }
  open('.md,.mdown,.markdown,.txt,text/markdown,text/plain',2,replace)
  get('[data-sample]').onclick=()=>replace(sample,'weekend')
  get('[data-clear]').onclick=()=>replace('')
  get('[data-md]').onclick=()=>save(filename+'.md',input.value,'text/markdown;charset=utf-8')
  get('[data-html]').onclick=()=>{
    render()
    if(!paper.innerHTML) return
    const title=renderer.utils.escapeHtml(paper.querySelector('h1')?.textContent||filename)
    save(filename+'.html',`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${styles}</style></head><body dir="auto">${paper.innerHTML}</body></html>`,'text/html;charset=utf-8')
  }
  get('[data-print]').onclick=()=>{render();if(paper.innerHTML) window.print()}
  get('[data-copy]').onclick=async()=>{
    try{await navigator.clipboard.writeText(input.value);say('Markdown copied.','success')}
    catch{mode('Write');input.select();say('Copy the selected text using your keyboard or device menu.')}
  }
  mode('Split')
  render()
  return {refresh:render,cancel:()=>clearTimeout(timer)}
}
