import {photoTool,canvas,paint,dimensionsText} from '../shared/photo-tool.js'
import {button,slider,withWorker} from '../shared/local.js'
import {ort} from '../shared/ort-files.mjs'
import {dimensions,tiles} from './model.mjs'

export const files=[...ort,['model',4866420,'7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266',
  'https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231/onnx/model.onnx']]

async function enlarge(source,target,assets,signal,report) {
  const base=canvas(source.width,source.height)
  const read=paint(base,source,true)
  const output=canvas(target.width,target.height),ctx=output.getContext('2d')
  ctx.imageSmoothingQuality='high'
  const work=tiles(base.width,base.height),piece=canvas(1,1)
  const dx=x=>Math.round(x*target.width/base.width)
  const dy=y=>Math.round(y*target.height/base.height)
  await withWorker(new URL('./worker.js',import.meta.url),signal,async send=>{
    await send({assets},Object.values(assets))
    for(const [i,t] of work.entries()) {
      const {left,top,right,bottom,x,y}=t
      const width=t.width+left+right,height=t.height+top+bottom
      const rgba=read.getImageData(x-left,y-top,width,height).data
      report('Enhancing tile '+(i+1)+' of '+work.length,i/work.length)
      const {pixels}=await send({rgba,width,height},[rgba.buffer])
      piece.width=width*4
      piece.height=height*4
      piece.getContext('2d').putImageData(new ImageData(pixels,piece.width,piece.height),0,0)
      ctx.drawImage(piece,left*4,top*4,t.width*4,t.height*4,dx(x),dy(y),dx(x+t.width)-dx(x),dy(y+t.height)-dy(y))
    }
  })
  return output
}

export function upscaler(root,editImage) {
  const tool=photoTool(root,{key:'upscale',files,model:'Real-ESRGAN',prompt:'Choose a photo to enhance',
    suffix:'enhanced',clear,open,body:`
    <div class="local-panel">
      <div class="photo-scroll"><div class="up-picture">
        <canvas data-local="before"></canvas><canvas data-local="after" hidden></canvas><i hidden></i>
      </div></div>
      <div class="row spread"><p class="hint" data-local="view">Original</p>${button('zoom','Actual size')}</div>
      <div data-local="comparison" hidden>${slider('split','Before / After',50)}</div>
    </div>
    <div class="local-panel">
      <div class="row up-scale">${button('one','Enhance only')}${button('two','2×')}${button('four','4×')}</div>
      <p data-local="size"></p>
      <p class="hint">Large photos can take several minutes. Inspect faces and lettering for changes.</p>
      <div class="row">${button('apply','Enhance photo',true)}</div>
      <div data-local="fine" hidden>
        ${slider('strength','AI detail',85)}
        <label><input type="checkbox" data-local="contrast"> Boost contrast and color</label>
      </div>
    </div>`},editImage)
  const {get,report,output}=tool
  const before=get('before'),after=get('after'),box=before.parentElement,divider=box.querySelector('i')
  let scale=2,ai,target,zoom=false,animation
  function size() {
    const width=ai?target.width:before.width
    box.style.width=zoom?width+'px':'min(100%, '+width+'px)'
    get('zoom').textContent=zoom?'Fit image':'Actual size'
    get('view').textContent=ai?'Original on left · Enhanced on right':'Original'
  }
  function compare() {
    const pos=get('split').value+'%'
    after.style.clipPath='inset(0 0 0 '+pos+')'
    divider.style.left=pos
  }
  function clear() {
    cancelAnimationFrame(animation)
    ai=null
    zoom=false
    before.width=before.height=after.width=after.height=1
    after.hidden=divider.hidden=get('comparison').hidden=get('fine').hidden=true
  }
  function open(image) {
    before.width=image.width
    before.height=image.height
    paint(before,image)
    let previous=image
    for(const [id,n] of [['two',2],['four',4]]) {
      const limit=dimensions(image.width,image.height,n)
      const ratio=Math.min(limit.width/image.width,limit.height/image.height)
      get(id).hidden=limit.width===previous.width && limit.height===previous.height
      get(id).textContent=ratio<n?ratio.toFixed(2)+'× max':n+'×'
      previous=limit
    }
    choose(get('two').hidden?1:2)
  }
  function choose(n) {
    cancelAnimationFrame(animation)
    scale=n
    ai=null
    output(null)
    after.hidden=divider.hidden=get('comparison').hidden=get('fine').hidden=true
    after.width=after.height=1
    for(const [key,value] of [['one',1],['two',2],['four',4]]) get(key).setAttribute('aria-pressed',String(n===value))
    target=dimensions(before.width,before.height,n)
    const cap=target.width<before.width*n || target.height<before.height*n
    const note=get('two').hidden?' · At the canvas limit. Enhancement keeps this size.':cap?' · Fitted to the canvas limit':''
    get('size').textContent='Output · '+dimensionsText(target)+note
    report('')
    size()
  }
  function render() {
    if(!ai) return
    const ctx=after.getContext('2d')
    ctx.save()
    if(get('contrast').checked) ctx.filter='contrast(108%) saturate(112%)'
    paint(after,before,true)
    ctx.globalAlpha=+get('strength').value/100
    ctx.drawImage(ai,0,0)
    ctx.restore()
    ctx.globalCompositeOperation='destination-in'
    ctx.drawImage(before,0,0,after.width,after.height)
    ctx.globalCompositeOperation='source-over'
    output(after)
  }
  get('zoom').onclick=()=>{zoom=!zoom;size()}
  get('split').oninput=compare
  get('contrast').parentElement.hidden=!('filter' in after.getContext('2d'))
  for(const key of ['contrast','strength']) get(key).oninput=()=>{
    cancelAnimationFrame(animation)
    animation=requestAnimationFrame(render)
  }
  for(const [id,n] of [['one',1],['two',2],['four',4]]) get(id).onclick=()=>{if(scale!==n) choose(n)}
  get('apply').onclick=()=>tool.run(async signal=>{
    const assets=await tool.load(signal)
    report('Preparing the upscaler…')
    ai=await enlarge(tool.source(),target,assets,signal,report)
    after.width=target.width
    after.height=target.height
    after.hidden=divider.hidden=get('comparison').hidden=get('fine').hidden=false
    render()
    compare()
    size()
    box.scrollIntoView({block:'nearest'})
    return 'Enhanced photo ready. Compare the details before saving.'
  })
  return tool
}
