import {button,trash} from '../shared/document-tool.js'
import {position} from './forms.js'
import {signing} from './signature.js'

export const panel=`<h2>Fill & sign</h2>
  <small>Type in the blue fields or add a mark and drag it into place. Resize from the bottom corner.</small>
  <label>Text<input data-local="text" maxlength="180" placeholder="Name, address or note" autocomplete="off"></label>
  <div class="row">${button('add','Add text')}${button('date','Date')}${button('tick','✓')}${button('cross','✕')}</div>
  <div class="row">${button('sign','Signature or initials',true)}</div>
  <div data-local="selection" hidden>
    <label>Edit text<input data-local="edit" maxlength="180" autocomplete="off"></label>
    <div class="row">${button('left','Left')}${button('center','Center')}${button('right','Right')}</div>
    <div class="row">${button('smaller','−')}${button('larger','+')}${button('duplicate','Duplicate')}
      <button data-local="delete" aria-label="Delete mark" title="Delete mark">${trash}</button>
    </div>
    <div class="row"><label>Pages<input data-local="repeatPages" placeholder="1, 3-5"></label>${button('repeat','Repeat')}</div>
  </div>
  <div class="row">${button('undo','Undo')}${button('redo','Redo')}</div>
  <label>Export<select data-local="format"><option value="form">Editable fields</option><option value="flat">Flattened PDF</option></select></label>
  <small>Signatures, symbols and added text outside basic English become part of the page. Save a draft to move or edit them later.</small>
  ${button('save','Download PDF',true)}${signing}`
const clamp=(v,max)=>Math.min(max,Math.max(0,v))
export function fit(mark,factor=1) {
  const scale=Math.min(1/mark.w,1/mark.h,Math.max(factor,.016/Math.min(mark.w,mark.h)))
  const w=mark.w*scale,h=mark.h*scale
  return {...mark,w,h,x:clamp(mark.x,1-w),y:clamp(mark.y,1-h)}
}

export function markSize(mark,view) {
  const ratio=view.width/view.height
  if(mark.image) return {w:.24,h:.24*ratio/mark.ratio}
  const ctx=document.createElement('canvas').getContext('2d')
  ctx.font='100px Arial'
  return {w:(ctx.measureText(mark.text).width+60)*.00026,h:.036*ratio}
}

export function paintMarks(container,marks,number,active,select,move) {
  container.replaceChildren()
  for(const item of marks) {
    if(item.page!==number) continue
    const el=document.createElement('div')
    el.className='fill-mark'
    el.tabIndex=0
    el.setAttribute('aria-label',item.image?'Signature':item.text)
    if(item.image) {
      const image=new Image()
      image.src=item.image
      image.draggable=false
      image.alt='Signature'
      el.append(image)
    } else el.textContent=item.text
    const handle=document.createElement('span')
    el.append(handle)
    function draw(mark) {
      position(el,mark)
      el.style.fontSize=mark.h*container.parentElement.offsetHeight/container.parentElement.offsetWidth*72+'cqw'
    }
    container.append(el)
    draw(item)
    el.classList.toggle('chosen',item===active)
    el.onfocus=()=>select(item,el)
    el.onkeydown=e=>{
      const dir={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key]
      if(!dir) return
      e.preventDefault()
      const index=[...container.children].indexOf(el)
      move(item,fit({...item,x:item.x+dir[0]*.003,y:item.y+dir[1]*.003}))
      container.children[index]?.focus()
    }
    el.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0) return
      e.preventDefault()
      const rect=container.parentElement.getBoundingClientRect()
      const resize=e.target===handle
      select(item,el)
      el.setPointerCapture(e.pointerId)
      let changed
      el.onpointermove=p=>{
        if(p.pointerId!==e.pointerId) return
        const dx=(p.clientX-e.clientX)/rect.width,dy=(p.clientY-e.clientY)/rect.height
        changed=resize?fit(item,1+dx/item.w):fit({...item,x:item.x+dx,y:item.y+dy})
        draw(changed)
      }
      el.onlostpointercapture=el.onpointercancel=()=>{el.onpointermove=el.onpointerup=null;draw(item)}
      el.onpointerup=()=>{if(changed) move(item,changed)}
    }
  }
}
