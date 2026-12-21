import {drawPad,drawName,bounds,renderResult} from '../signature/ink.js'
import {fonts} from '../signature/view.js'
import {decodeArtwork,imageAccept} from '../image/codec.js'
import {button} from '../shared/document-tool.js'

export const signing=`<dialog data-local="dialog" class="doc-panel">
  <h2>Add signature or initials</h2>
  <label>Method<select data-local="method">
    <option value="draw">Draw</option><option value="type">Type</option>
    <option value="photo">Import an image</option><option value="current">From Signature Maker</option>
  </select></label>
  <div data-local="draw">
    <canvas width="1400" height="480" aria-label="Draw your signature"></canvas>
    <div class="row">${button('back','Undo stroke')}${button('wipe','Clear pad')}</div>
  </div>
  <div data-local="type" hidden>
    <label>Name or initials<input data-local="typed" maxlength="80" autocomplete="off"></label>
    <label>Style<select data-local="font">${fonts.map(f=>'<option>'+f+'</option>').join('')}</select></label>
  </div>
  <label data-local="photo" hidden>Choose a signature<input data-local="photoFile" type="file" accept="${imageAccept}"></label>
  <canvas data-local="sample" hidden width="1400" height="480"></canvas>
  <small data-local="notice" role="alert"></small>
  <div class="row">${button('place','Place signature',true)}${button('dismiss','Cancel')}</div>
</dialog>`

export function signaturePicker(get,current,place) {
  const dialog=get('dialog'),pad=get('draw').querySelector('canvas')
  const sample=get('sample'),method=get('method'),notice=get('notice')
  const pen=drawPad(pad,()=>{})
  function refresh() {pen.render('#14294b',6)}
  refresh()
  get('back').onclick=()=>{pen.undo();refresh()}
  get('wipe').onclick=()=>{pen.clear();refresh()}
  let pending,ready
  async function preview() {
    pending?.abort()
    pending=new AbortController()
    const {signal}=pending
    const mode=method.value
    for(const key of ['draw','type','photo']) get(key).hidden=key!==mode
    sample.hidden=true
    notice.textContent=''
    ready=null
    get('place').disabled=true
    try {
      if(mode==='draw') ready=pad
      else if(mode==='type') {
        const font=get('font').value
        const loaded=await document.fonts.load('80px "'+font+'"')
        signal.throwIfAborted()
        if(!loaded.length) throw Error('Choose another handwriting style.')
        drawName(sample,get('typed').value.trim(),font,'#14294b')
        ready=sample
      } else {
        const file=get('photoFile').files[0]
        if(mode==='photo'&&!file) return
        const image=mode==='photo'?await decodeArtwork(file,signal):current()
        if(!image) throw Error('Create a signature in Signature Maker first or choose another method.')
        try {
          signal.throwIfAborted()
          const ctx=sample.getContext('2d'),scale=Math.min(sample.width/image.width,sample.height/image.height)
          ctx.clearRect(0,0,sample.width,sample.height)
          ctx.drawImage(image,(sample.width-image.width*scale)/2,0,image.width*scale,image.height*scale)
          const data=ctx.getImageData(0,0,sample.width,sample.height)
          for(let i=0;i<data.data.length;i+=4) {
            const light=Math.min(data.data[i],data.data[i+1],data.data[i+2])
            if(light>200) data.data[i+3]*=Math.max(0,(245-light)/45)
          }
          ctx.putImageData(data,0,0)
          ready=sample
        } finally {image.close?.()}
      }
      sample.hidden=ready!==sample
      get('place').disabled=false
    } catch(e) {if(!signal.aborted) notice.textContent=e.message}
  }
  method.onchange=get('font').onchange=get('typed').oninput=get('photoFile').onchange=preview
  get('sign').onclick=()=>{dialog.showModal();preview()}
  get('dismiss').onclick=()=>dialog.close()
  get('place').onclick=()=>{
    const box=ready && bounds(ready)
    if(!box) {notice.textContent='Add a visible signature or initials first.';return}
    const result=document.createElement('canvas')
    renderResult(result,ready,box,1000,false)
    place({image:result.toDataURL(),ratio:result.width/result.height})
    dialog.close()
  }
  function clear() {
    pending?.abort()
    pen.clear();refresh()
    sample.width=sample.width
    get('typed').value=get('photoFile').value=''
    method.value='draw'
    dialog.close()
  }
  dialog.onclose=()=>{pending?.abort();pen.cancel()}
  return clear
}
