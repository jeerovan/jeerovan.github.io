import {localTool,button,slider} from './local.js'
import {bytes,downloadFile,picker} from './controls.js'
import {decode,detect,encode,imageAccept,initialSize} from '../image/codec.js'

export const dimensionsText=({width,height})=>width+' × '+height
export function canvas(width,height) {
  const item=document.createElement('canvas')
  item.width=width
  item.height=height
  return item
}
export function paint(surface,image,opaque=false) {
  const ctx=surface.getContext('2d')
  if(opaque) {
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,surface.width,surface.height)
  } else ctx.clearRect(0,0,surface.width,surface.height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(image,0,0,surface.width,surface.height)
  return ctx
}

export function photoTool(root,config,editImage) {
  const tool=localTool(root,{...config,hosts:'Hugging Face and jsDelivr',
    formats:'Drop a JPEG, PNG, WebP or HEIC image here',
    body:config.body+`<div class="local-panel" data-local="export" hidden>
      <h2>Save image</h2>
      <div class="local-controls">
        <label>Format<select data-local="format"><option value="png">PNG</option><option value="jpg">JPEG</option><option value="webp">WebP</option></select></label>
        <div data-local="quality-box" hidden>${slider('quality','Quality',92,40)}</div>
      </div>
      <p class="hint" data-local="details"></p>
      <div class="row">${button('save','Save image',true)}${button('edit','Open in Image Editor')}</div>
    </div>`})
  const {get,report,run,status}=tool
  let source,result,file
  function output(item) {
    result=item
    get('export').hidden=!item
    if(item) get('details').textContent=dimensionsText(item)+(get('format').value==='jpg'?' · White background':'')
  }
  function clear() {
    config.clear()
    output(null)
    source=file=null
    get('body').hidden=true
    get('empty').hidden=false
    report('')
  }
  picker(root,imageAccept,input=>run(async signal=>{
    const type=await detect(input)
    const image=await decode(input,signal)
    try {
      signal.throwIfAborted()
      const {width,height}=initialSize(image)
      const next=canvas(width,height)
      paint(next,image)
      clear()
      source=next
      file=input
      get('format').value=type==='image/jpeg'?'jpg':'png'
      get('quality-box').hidden=type!=='image/jpeg'
      get('name').textContent=input.name
      const smaller=image.width!==width || image.height!==height
      get('meta').textContent=dimensionsText(image)+' · '+bytes(input.size)+(smaller?' · Working size '+dimensionsText(next):'')
      get('empty').hidden=true
      get('body').hidden=false
      config.open(source)
      return ''
    } finally {image.close?.()}
  }))
  get('clear').onclick=clear
  get('format').onchange=()=>{
    get('quality-box').hidden=get('format').value==='png'
    output(result)
  }
  for(const id of ['save','edit']) get(id).onclick=()=>run(async signal=>{
    const ext=id==='edit'?'png':get('format').value
    let surface=result
    if(ext==='jpg') {
      surface=canvas(result.width,result.height)
      paint(surface,result,true)
    }
    const type=ext==='jpg'?'image/jpeg':'image/'+ext
    const blob=await encode(surface,type,+get('quality').value/100)
    signal.throwIfAborted()
    const name=file.name.replace(/\.[^.]+$/,'')+'-'+config.suffix+'.'+ext
    if(id==='edit') {
      await editImage(new File([blob],name,{type}),signal)
      return ''
    }
    get('details').textContent=dimensionsText(result)+' · '+bytes(blob.size)
    downloadFile({name,blob},status)
  })
  return {...tool,output,source:()=>source}
}
