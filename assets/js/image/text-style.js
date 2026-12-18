const fonts = {
  'System': 'system-ui, sans-serif',
  'Arial':'Arial, sans-serif',
  'Georgia':'Georgia, serif',
  'Verdana':'Verdana, sans-serif',
  'Impact':'Impact, fantasy',
  'Trebuchet':'"Trebuchet MS", sans-serif',
  'Palatino':'"Palatino Linotype", Palatino, serif',
  'Courier':'"Courier New", monospace',
  'Lucida Console':'"Lucida Console", monospace',
  'Handwriting':'"Segoe Print", "Bradley Hand", cursive'
}
export const textDefaults = {
  text:'Your text',font:fonts.System,weight:700,italic:false,align:'center',
  color:'#ffffff',colorGradient:false,colorEnd:'#ffd34b',colorAngle:90,
  background:false,bg:'#163e35',bgGradient:false,bgEnd:'#354576',bgAngle:0,
  padding:20,radius:14,bgOpacity:90,
  outline:false,outlineColor:'#17231b',outlineWidth:4,
  shadow:true,shadowColor:'#111111',blur:10,shadowX:3,shadowY:5,
  x:50,y:50,angle:0,opacity:100,curve:'straight',arcRadius:0
}
const check = (key,label)=>`<label class="check"><input type="checkbox" data-text="${key}">${label}</label>`
const color = (key,label)=>`<label>${label}<input type="color" data-text="${key}"></label>`
const slider = (key,label,min,max,suffix='%')=>`<label>${label} <output></output><input type="range" data-text="${key}" min="${min}" max="${max}" data-unit="${suffix}"></label>`
const colors = (prefix,label)=>`
  <div class="text-pair">${color(prefix,label)}${check(prefix+'Gradient','Gradient')}</div>
  <div class="text-pair" data-show="${prefix}Gradient">
    ${color(prefix+'End','End color')}${slider(prefix+'Angle','Direction',0,360,'°')}
  </div>`

function controls() {
  const tabs = ['Font','Shape','Colors','Effects']
  return `<label>Text<textarea rows="2" data-text="text" dir="auto" maxlength="2000" placeholder="Type a caption"></textarea></label>
    <p>Drag the text or use the arrow keys on the canvas to move it.</p>
    <div class="row text-tabs" role="group" aria-label="Text controls">
      ${tabs.map(name=>`<button data-panel="${name}">${name}</button>`).join('')}
    </div>
    <div data-section="Font">
      <div class="text-pair">
        <label>Font family<select data-text="font"></select></label>
        <label>Size (px)<input type="number" data-text="size" inputmode="numeric" min="1" max="32768"></label>
        <label>Weight<select data-text="weight">
          ${['Thin','Extra light','Light','Regular','Medium','Semibold','Bold','Extra bold','Black'].map((name,i)=>`<option value="${(i+1)*100}">${name}</option>`).join('')}
        </select></label>
        ${check('italic','Italic')}
        <label>Alignment<select data-text="align"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
        <button data-font>Load font</button>
      </div>
      <p data-font-note>Use a local TTF, OTF, WOFF or WOFF2. Available weights depend on the font.</p>
    </div>
    <div data-section="Shape">
      <div class="text-pair">
        <label>Text shape<select data-text="curve">
          <option value="straight">Straight</option><option value="up">Arc up</option><option value="down">Arc down</option>
        </select></label>
        <label>Text radius (px)<input type="number" data-text="arcRadius" min="1" max="1000000" inputmode="numeric" placeholder="Auto"></label>
      </div>
      <p data-arc-hint></p>
      ${slider('angle','Rotation',-180,180,'°')}
      <div class="row"><button data-center>Center text</button><button data-front>Bring to front</button></div>
    </div>
    <div data-section="Colors">
      ${colors('color','Text color')}
      ${check('background','Background')}
      <div data-show="background">
        ${colors('bg','Background color')}
        <div class="text-pair">${slider('padding','Padding',0,100)}${slider('radius','Corners',0,100)}</div>
        ${slider('bgOpacity','Background opacity',0,100)}
      </div>
    </div>
    <div data-section="Effects">
      ${slider('opacity','Layer opacity',0,100)}
      ${check('shadow','Text shadow')}
      <div data-show="shadow" class="text-pair">
        ${color('shadowColor','Shadow color')}${slider('blur','Blur',0,60)}
        ${slider('shadowX','Across',-60,60)}${slider('shadowY','Down',-60,60)}
      </div>
      ${check('outline','Text outline')}
      <div data-show="outline" class="text-pair">${color('outlineColor','Outline color')}${slider('outlineWidth','Thickness',1,15)}</div>
      <p>Shadow and outline sizes scale with the font.</p>
    </div>`
}

export function styleControls(panel,{active,size,edit,extraFonts={}}) {
  panel.classList.add('type-controls')
  panel.innerHTML = controls()
  const $ = selector=>panel.querySelector(selector)
  const fields = [...panel.querySelectorAll('[data-text]')]
  const field = key=>$('[data-text="'+key+'"]')
  const font = field('font')
  const note = $('[data-font-note]'), hint = note.textContent
  for (const [name,family] of Object.entries({...fonts,...extraFonts})) font.add(new Option(name,family))
  const builtInCount=font.options.length
  const custom = []
  let arc
  function tab(name) {
    for (const el of panel.querySelectorAll('[data-section]')) el.hidden = el.dataset.section!==name
    for (const el of panel.querySelectorAll('[data-panel]')) el.setAttribute('aria-pressed',el.dataset.panel===name)
  }
  for (const button of panel.querySelectorAll('[data-panel]')) button.onclick = ()=>tab(button.dataset.panel)
  tab('Font')
  function sync() {
    const layer = active()
    if (!layer || layer.source) return
    for (const input of fields) {
      const key = input.dataset.text
      let value = key==='size' ? size() : layer[key]
      if (key==='arcRadius') value = value ? Math.max(1,Math.round(value*size())) : ''
      if (input.type==='checkbox') input.checked = value
      else if (input.value!==String(value)) input.value = value
    }
    field('arcRadius').disabled = layer.curve==='straight'
    showRadius(arc)
    for (const el of panel.querySelectorAll('[data-show]')) el.hidden = !layer[el.dataset.show]
    for (const range of panel.querySelectorAll('[type=range]')) {
      range.previousElementSibling.value = range.value+range.dataset.unit
    }
  }
  function showRadius(layout) {
    arc = layout
    const input = field('arcRadius')
    const hint = $('[data-arc-hint]')
    const layer = active()
    input.placeholder = 'Auto'
    if (!arc || !layer || layer.curve==='straight') {
      hint.textContent = 'Choose Arc up or Arc down to bend the text.'
      return
    }
    input.placeholder = 'Auto ('+Math.round(arc.auto*size()/100)+')'
    const min = Math.ceil(arc.minimum*size()/100)
    hint.textContent = layer.arcRadius && layer.arcRadius*100<arc.minimum
      ? 'Using the minimum radius of '+min+' px to keep the text within a semicircle.'
      : 'Smaller values tighten the arc. Clear the radius for Auto.'
  }
  panel.oninput = ({target})=>{
    const key = target.dataset.text
    if (!key || !active()) return
    if (key==='arcRadius' && !target.value) {
      edit(key,0)
      return
    }
    if (target.type==='number' && (!target.value || !target.validity.valid)) return
    const value = target.type==='checkbox' ? target.checked :
      ['number','range'].includes(target.type) ? target.valueAsNumber : target.value
    // Keep the radius proportional to the font as the output is resized.
    edit(key,key==='arcRadius' ? value/size() : value)
    sync()
  }
  field('size').onblur = field('arcRadius').onblur = sync

  // Register local fonts only for this editing session. Keep user filenames
  // out of CSS and never send font data to a remote provider.
  $('[data-font]').onclick = ()=>{
    const picker = document.createElement('input')
    picker.type = 'file'
    picker.accept = '.ttf,.otf,.woff,.woff2'
    const layer = active()
    picker.onchange = async ()=>{
      const file = picker.files[0]
      if (!file || active()!==layer) return
      note.textContent = 'Loading font…'
      const family = 'Local'+crypto.randomUUID()
      try {
        const face = await new FontFace(family,await file.arrayBuffer(),{weight:'100 900'}).load()
        if (active()!==layer) return
        document.fonts.add(face)
        custom.push(face)
        font.add(new Option(file.name,family))
        edit('font',family)
        sync()
        note.textContent = hint
      } catch {
        if (active()===layer) note.textContent = 'Unable to load this font. Try a different font file.'
      }
    }
    picker.click()
  }

  return {
    sync,tab,showRadius,
    focus() {
      field('text').focus({preventScroll:true})
      field('text').select()
    },
    reset() {
      field('text').value = ''
      for (const face of custom) document.fonts.delete(face)
      custom.length = 0
      font.options.length = builtInCount
      note.textContent = hint
      tab('Font')
    }
  }
}
