import {button,documentTool,trash} from '../shared/document-tool.js'
import {imageAccept,encode} from '../image/codec.js'
import {perspectiveDialog} from '../image/perspective-dialog.js'
import {original} from '../ocr/pages.js'
import {importScans,scanImage,cardSheet} from './images.js'
import {camera} from './camera.js'
import {bindLanguagePicker,languagePicker} from '../ocr/picker.js'
import {bytes} from '../shared/controls.js'
import {scanPDF} from './export.js'

export function documentScanner(root) {
  const {get,say,show,choose,run,cancel,download}=documentTool(root,'scanner',{
    multiple:true,accept:imageAccept,prompt:'Scan a page or ID card',
    extra:button('camera','Take photo')+'<input hidden type="file" accept="image/*" capture="environment" data-local="native">',
    body:`<div class="doc-grid">
      <div>
        <div class="row spread doc-bar">
          <div class="row">${button('prev','←')}<select data-local="pages" aria-label="Page"></select>${button('next','→')}</div>
          <div class="row">${button('undoTurn','↶ Rotate')}${button('rotate','Rotate ↷')}</div>
        </div>
        <div class="doc-sheet"><canvas data-local="preview"></canvas></div>
        <small data-local="meta"></small>
      </div>
      <div class="doc-panel">
        <h2>Review scan</h2>
        <div class="row">${button('corners','Adjust corners')}${button('auto','Auto crop')}</div>
        <label>Appearance<select data-local="filter"><option value="paper">Clean paper</option><option value="ink">Black & white</option><option value="color">Original color</option></select></label>
        <div class="row">${button('all','Apply to all')}${button('jpg','Save JPEG')}</div>
        <div class="row">${button('earlier','Move up')}${button('later','Move down')}
          <button data-local="remove" aria-label="Delete page" title="Delete page">${trash}</button>
        </div>
        <hr>
        <h2>Export</h2>
        <label>Layout<select data-local="layout"><option value="pages">One scan per page</option><option value="id">ID card · front and back on A4</option></select></label>
        <div data-local="id" hidden><small>Use two photos, front first. The print size may differ from your card.</small>${button('viewCard','Preview sheet')}</div>
        <label class="check"><input type="checkbox" data-local="search">Searchable text (OCR)</label>
        <div data-local="language" hidden>${languagePicker('scan-language',false)}<small>Check the orientation first. Text recognition may make mistakes.</small></div>
        <div class="row"><label>Size limit<input type="number" data-local="limit" min="1" inputmode="decimal" placeholder="Optional"></label>
          <label>Unit<select data-local="unit"><option value="1000">KB</option><option value="1000000">MB</option></select></label></div>
        <small>Meeting a limit may reduce resolution. Review the saved file for legibility.</small>
        ${button('save','Download PDF',true)}
        <small data-local="result"></small>
      </div>
    </div>
    <dialog class="doc-panel" data-local="cardDialog"><h2>Front and back</h2>
      <canvas></canvas>${button('closeCard','Close')}</dialog>`
  })
  get('change').insertAdjacentHTML('beforebegin',button('again','Take photo'))
  const stop=camera(root,get,say,add)
  const language=root.querySelector('#scan-language')
  bindLanguagePicker(language,root.querySelector('[role=status]'))
  get('search').onchange=e=>get('language').hidden=!e.target.checked
  get('layout').onchange=e=>get('id').hidden=e.target.value!=='id'
  const cardDialog=get('cardDialog')
  get('viewCard').onclick=()=>run('Preparing sheet…',async signal=>{
    const canvas=await cardSheet(pages,signal)
    signal.throwIfAborted()
    cardDialog.querySelector('canvas').replaceWith(canvas)
    cardDialog.showModal()
  })
  get('closeCard').onclick=()=>cardDialog.close()
  cardDialog.onclose=()=>{cardDialog.querySelector('canvas').width=0}
  let pages=[],index=0,closeCorners
  const current=()=>pages[index]
  function list() {
    get('result').textContent=''
    show('Document · '+pages.length+(pages.length===1?' page':' pages'))
    get('pages').replaceChildren(...pages.map((p,i)=>new Option('Page '+(i+1)+' of '+pages.length,i)))
    get('pages').value=index
    get('earlier').disabled=get('prev').disabled=!index
    get('later').disabled=get('next').disabled=index===pages.length-1
  }
  async function display(next,i,signal) {
    const page=next[i]
    const canvas=await scanImage(page,signal)
    signal.throwIfAborted()
    canvas.dataset.local='preview'
    get('preview').width=0
    get('preview').replaceWith(canvas)
    pages=next;index=i
    list()
    const source=page.correction?(page.correction===page.auto?'Detected edges':'Adjusted corners'):'Full photo'
    get('meta').textContent=source+' · '+canvas.width+' × '+canvas.height+' · '+page.name
    get('filter').value=page.filter
    get('auto').disabled=!page.auto
    say(page.correction?'':'No crop applied. Check the corners if the photo includes a border.')
  }
  function update(patch,signal) {
    const next=pages.slice()
    next[index]={...current(),...patch}
    return display(next,index,signal)
  }
  function add(files) {
    return run('Reading photos…',async (signal,progress)=>{
      const extra=await importScans(files,pages.length,signal,progress)
      const next=pages.concat(extra)
      await display(next,next.length-1,signal)
    })
  }
  choose(add)
  function go(i) {
    get('pages').value=index
    run('Loading page…',signal=>display(pages,i,signal))
  }
  get('pages').onchange=e=>go(+e.target.value)
  get('prev').onclick=()=>go(index-1)
  get('next').onclick=()=>go(index+1)
  function move(step) {
    pages.splice(index+step,0,...pages.splice(index,1))
    index+=step
    list()
  }
  get('earlier').onclick=()=>move(-1)
  get('later').onclick=()=>move(1)
  function clear() {
    pages=[];index=0
    get('limit').value=''
    get('layout').value='pages'
    get('search').checked=false
    get('language').hidden=get('id').hidden=true
    get('preview').width=0
    get('meta').textContent=''
    show(null);say('')
  }
  get('clear').onclick=()=>{if(confirm('Clear all scanned pages?')) clear()}
  get('remove').onclick=()=>{
    if(!confirm('Remove this page?')) return
    if(pages.length===1) return clear()
    const next=pages.filter((_,i)=>i!==index)
    run('Removing page…',signal=>display(next,Math.min(index,next.length-1),signal))
  }
  for(const [key,step] of [['rotate',1],['undoTurn',3]]) {
    get(key).onclick=()=>run('Rotating…',signal=>update({turns:(current().turns+step)%4},signal))
  }
  get('filter').onchange=e=>{
    const filter=e.target.value
    e.target.value=current().filter
    run('Cleaning up…',signal=>update({filter},signal))
  }
  get('all').onclick=()=>{
    for(const page of pages) page.filter=current().filter
    say('Applied this appearance to every page.')
  }
  get('auto').onclick=()=>run('Applying detected edges…',signal=>update({correction:current().auto},signal))
  get('corners').onclick=()=>run('Opening original…',async signal=>{
    const page=current(),canvas=await original(page,signal,1600)
    signal.throwIfAborted()
    closeCorners=perspectiveDialog({canvas,turns:page.turns,correction:page.correction,
      note:'Drag each corner to the edge of the paper.',apply:(correction,controller)=>update({correction},controller)})
  })
  get('jpg').onclick=()=>run('Encoding page…',async signal=>{
    const blob=await encode(get('preview'),'image/jpeg',.94)
    signal.throwIfAborted()
    download(blob,'scan-'+(index+1)+'.jpg')
  })
  get('save').onclick=()=>run('Preparing PDF…',async (signal,progress)=>{
    const input=get('limit')
    const limit=Number(input.value)*Number(get('unit').value)
    if(input.validity.badInput || (input.value && limit<=0)) throw Error('Enter a positive size or leave it empty.')
    const {blob,scale,blank}=await scanPDF(pages,{card:get('layout').value==='id',
      language:get('search').checked?language.value:null,limit},signal,progress)
    signal.throwIfAborted()
    download(blob,'scan.pdf')
    get('result').textContent='Last export · '+bytes(blob.size)+' · '+Math.round(scale*100)+'% resolution'+
      (blank?' · No text recognized on '+blank+' page(s).':'')
  })
  return {cancel(){cancel();closeCorners?.();stop();cardDialog.close()},refresh(){}}
}
