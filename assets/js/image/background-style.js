import {draw,geometry,imageAccept,detect,decode} from './codec.js'

export const options=`
  <label>Background style
    <select data-bg="style">
      <option value="transparent">Transparent</option>
      <option value="color">Solid color</option>
      <option value="gradient">Gradient</option>
      <option value="photo">Another photo</option>
      <option value="blur">Blur original</option>
    </select>
  </label>
  <div data-bg="colors" class="fields" hidden>
    <label>Color<input data-bg="color" type="color" value="#ffffff"></label>
    <label data-bg="gradient">End color<input data-bg="end" type="color" value="#94c7c3"></label>
  </div>
  <label data-bg="softness" hidden>Background blur<input type="range" min="3" max="40" value="16" data-bg="blur"></label>
  <div data-bg="photo" hidden>
    <button data-bg="choose">Choose background photo</button>
    <input hidden data-bg="file" type="file" accept="${imageAccept}">
    <p data-bg="filename"></p>
  </div>
  <p class="bg-caption">ID photo colors</p>
  <div class="row bg-swatches">
    <button data-color="#ffffff">White</button>
    <button data-color="#438edb">Blue</button>
    <button data-color="#d83342">Red</button>
  </div>
  <label class="check"><input data-bg="shadow" type="checkbox">Drop shadow</label>`

export function backgroundStyle(field,saved,turns,signal,change,status) {
  let file=saved?.file,picture=saved?.picture,loading=false,revision=0
  let orientation=saved?.turns ?? turns
  const type=field('style'),input=field('file')
  if(saved) {
    type.value=saved.type
    for(const key of ['color','end','blur']) field(key).value=saved[key]
    field('shadow').checked=saved.shadow
    field('filename').textContent=file?.name || ''
  }
  function sync() {
    field('colors').hidden=!['color','gradient'].includes(type.value)
    field('gradient').hidden=type.value!=='gradient'
    field('softness').hidden=type.value!=='blur'
    field('photo').hidden=type.value!=='photo'
    field('apply').disabled=type.value==='photo' && (!picture || loading)
  }
  function update() {
    sync()
    change()
  }
  field('choose').onclick=()=>input.click()
  input.onchange=async()=>{
    const selected=input.files[0]
    if(!selected) return
    input.value=''
    const key=++revision
    loading=true
    sync()
    status('Reading background photo…')
    let image
    try {
      await detect(selected)
      signal.throwIfAborted()
      image=await decode(selected,signal)
      if(signal.aborted || key!==revision) return
      const preview=document.createElement('canvas')
      draw(preview,image,geometry(image,{edge:1400,turns:0}))
      file=selected
      orientation=turns
      picture=preview
      field('filename').textContent=file.name
      status('')
    } catch(e) {status(e.message,'error')}
    finally {
      image?.close?.()
      if(!signal.aborted && key===revision) {loading=false;update()}
    }
  }
  for(const button of field('edit').querySelectorAll('[data-color]')) {
    button.style.setProperty('--swatch',button.dataset.color)
    button.onclick=()=>{
      type.value='color'
      field('color').value=button.dataset.color
      update()
    }
  }
  for(const key of ['style','color','end','blur','shadow']) field(key).oninput=()=>{
    if(key==='style') orientation=turns
    update()
  }
  sync()
  return ()=>({
    type:type.value,color:field('color').value,end:field('end').value,turns:orientation,
    blur:Number(field('blur').value),shadow:field('shadow').checked,
    file:type.value==='photo'?file:null,picture:type.value==='photo'?picture:null
  })
}
