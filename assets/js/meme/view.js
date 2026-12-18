import {pages} from '../shared/pages.mjs'
import {imageAccept} from '../image/codec.js'
import {palettes} from './catalog.js'
import {filters} from './render.js'

const btn=(name,title,style='')=>`<button data-do="${name}" class="${style}">${title}</button>`
const options=values=>Object.entries(Array.isArray(values)?Object.fromEntries(values.map(v=>[v,v])):values)
  .map(([k,v])=>`<option value="${k}">${v}</option>`).join('')
const input=(name,title,type='text',props='')=>`<label>${title}<input id="mm-${name}" type="${type}" ${props}></label>`
const num=(k,label,min,max,step=1,value=min)=>input(k,label,'number',`min="${min}" max="${max}" step="${step}" value="${value}"`)
const range=(k,label,min,max,step=1)=>input(k,label,'range',`min="${min}" max="${max}" step="${step}"`)
const select=(k,label,values)=>`<label>${label}<select id="mm-${k}">${options(values)}</select></label>`
const check=(k,title)=>`<label class="check"><input type="checkbox" id="mm-${k}">${title}</label>`
const row=(...parts)=>`<div class="row">${parts.join('')}</div>`
const pair=(...parts)=>`<div class="mm-pair">${parts.join('')}</div>`
const section=(id,title,body)=>`<details id="mm-${id}"><summary>${title}</summary>${body}</details>`
const file=(id,accept='',attrs='')=>`<input hidden type="file" id="mm-${id}" accept="${accept}" ${attrs}>`
const formats={png:'PNG',jpeg:'JPEG',webp:'WebP',gif:'GIF',webm:'WebM',mp4:'MP4'}
const graphics={image:'Picture or sticker',arrow:'Arrow',circle:'Circle',box:'Rectangle',mask:'Solid cover',blur:'Blur',pixelate:'Pixelate',star:'Star',sparkles:'Sparkles',heart:'Heart',confetti:'Confetti'}
const inputs=file('media','','multiple')+file('snap',imageAccept,'capture="environment"')+file('overlay')+
  file('load','')+file('sound','audio/*')+file('subtitles','.vtt,.srt')+file('csv','.csv,.txt')+file('batch-images',imageAccept,'multiple')

function canvasTools() {
  return `<div class="row spread mm-title"><h2 id="mm-title"></h2><div class="row">${btn('undo','Undo')}${btn('redo','Redo')}</div></div>
    <div class="mm-stage"><div class="mm-board"><canvas tabindex="0" aria-label="Meme preview. Drag a layer to move it or use arrow keys."></canvas>
      <div class="mm-guide" hidden></div><div class="mm-selection" hidden><span></span></div></div></div>
    <div id="mm-player" hidden>
      ${row(btn('play','Play'),btn('prev','−1'),btn('next','+1'),'<output></output>')}
      <div class="mm-scroll"><input aria-label="Preview frame" type="range" id="mm-frame" min="1" value="1"></div>
    </div>
    <div class="row spread mm-info"><span id="mm-info"></span>${row(btn('less','−'),btn('zoom','Fit'),btn('more','+'))}</div>
    <p id="mm-warning" data-kind="warning"></p>
    <div class="row mm-save">${btn('download','Download PNG','primary')}${btn('copy','Copy PNG')}${btn('share','Share')}${btn('full','Full size')}</div>
    <div class="row spread">${select('format','Format',formats)}${btn('export','Export settings')}${btn('animate','Animate')}</div>
    <p id="mm-output-info"></p><p id="mm-size"></p>`
}
function layers() {
  return `<div class="mm-section"><h2>Captions</h2><div id="mm-captions"></div>
    <div class="row mm-add">${btn('caption','+ Text')}${btn('bubble','+ Bubble')}${btn('sticker','+ Image')}${btn('blank','Clear text')}</div>
    <div id="mm-style-picks" class="row">${Object.keys(palettes).map(p=>btn('style-'+p,p)).join('')}</div>
    ${section('style','Text style & fit',`<div class="mm-type"></div>
      ${pair(check('upper','Uppercase'),check('fit','Auto fit'),range('width','Box width',5,100),range('height','Box height',5,100),
        range('tracking','Letter spacing',-5,25),range('leading','Line spacing',95,200))}
      ${row(btn('preset','Save style'),btn('apply-style','Apply saved style'))}`)}
    </div>
    ${section('layers','Layers, stickers & markup',`
      ${select('layer','Selected layer',[])}
      <div id="mm-layer-tools">
        ${row(btn('up','Forward'),btn('down','Back'),btn('copy-layer','Duplicate'),btn('delete','Delete'))}
        ${row(btn('hide','Hide'),btn('lock','Lock'),btn('center','Center'),btn('reset-position','Reset position'))}
        <div id="mm-graphic">
        ${pair(range('scale','Size',1,300),range('angle','Rotate',-180,180),range('opacity','Opacity',0,100),input('ink','Color','color'),
          range('aspect','Height ratio',.05,4,.05),range('thickness','Thickness',1,20),range('crop','Crop',0,45),range('strength','Strength',0,100))}
        ${row(check('gray','Grayscale'),check('shadow','Shadow'),btn('cutout','Erase / restore'))}</div>
      </div>
      ${pair(select('graphic-kind','Overlay',graphics),btn('graphic','Add overlay'))}
      ${row(btn('draw','Draw'),btn('sample','Pick color'),btn('emoji','Add emoji'),input('emoji-text','Emoji','text','value="😎" maxlength="24"'))}
      <p>Drag on the canvas to move a layer. Use its corner to resize. For privacy, share a flattened image with a solid cover.</p>`)}
    ${section('panels','Panels, crop & layout',`
      ${row(btn('add-panel','Add panel'),btn('replace','Replace'),btn('remove-panel','Remove'),btn('swap','Swap next'))}
      ${pair(select('panel','Selected panel',[]),select('mode','Framing',['Fit','Fill']))}
      ${row(btn('pan','Pan picture'),btn('rotate','Rotate 90°'),btn('flip','Flip'),btn('uncrop','Reset crop'))}
      ${pair(range('scale-panel','Picture zoom',10,500),select('filter','Filter',Object.keys(filters)),range('pan-x','Horizontal',-100,100),range('pan-y','Vertical',-100,100),
        num('cols','Columns',1,12),range('split','Two-way split',10,90),range('gap','Gap',0,60),range('margin','Border',0,22))}
      <p>Caption space (% of canvas)</p>
      ${pair(...['Top','Bottom','Left','Right'].map(k=>num(k.toLowerCase(),k,0,80)))}
      ${pair(input('background','Canvas color','color'),check('transparent','Transparent'))}
    `)}`
}
function motion() {
  return section('motion','Animation & subtitles',`
    ${check('animated','Animate meme')}
    <div id="mm-time">
    ${pair(num('duration','Seconds',.1,30,.01),num('fps','Frames / sec',1,30),select('repeat','Playback',{0:'Loop','-1':'Once'}),range('detail','Timeline zoom',1,6))}
    <div id="mm-panel-motion">
      <p>Selected animated panel</p>
      ${pair(num('from','Trim start (s)',0,65535,.01),num('to','End (0 = full)',0,65535,.01),num('offset','Offset (s)',0,30,.01),
        num('speed','Panel speed',.1,5,.1),check('loop','Loop panel'))}
      ${pair(select('direction','Direction',['Forward','Reverse','Boomerang']),select('transition','Transition',['Cut','Dissolve']))}
      ${row(btn('freeze','Freeze frame'),btn('sync','Sync panels'))}
    </div>
    <div id="mm-layer-time">
      ${select('timed','Selected layer',[])}
      <div class="mm-range"><div></div><input type="range" aria-label="Drag first frame" id="mm-in"><input type="range" aria-label="Drag last frame" id="mm-out"></div>
      ${pair(num('first','First frame',1,240),num('last','Last frame',1,240),select('effect','Effect',{none:'None',bounce:'Bounce',pop:'Pop',type:'Typewriter',glow:'Neon glow',party:'Party'}),num('fade','Fade frames',0,240))}
      ${row(btn('split-layer','Split here'),btn('key','Set keyframe'),btn('unkey','Remove keyframe'))}
      <p id="mm-keys"></p>
    </div>
    ${row(btn('import-cues','Import SRT / VTT'),btn('export-cues','Save VTT'),btn('frames','Frames ZIP'))}
    ${select('audio','Video sound',{mute:'Mute',original:'Selected video audio',file:'Local sound file'})}
    ${row(btn('audio-file','Choose sound'),range('volume','Volume',0,100))}
    <p>GIFs and previews are silent. Video recording runs in real time. Reload audio after reopening a project.</p>
    </div>`)
}
function output() {
  return section('output','Canvas size & export',`
    ${select('ratio','Canvas size',{custom:'Custom',source:'Original image','1080x1080':'Square · 1:1','1080x1350':'Portrait · 4:5','1080x1920':'Story · 9:16','1920x1080':'Landscape · 16:9','1200x900':'Classic · 4:3'})}
    ${pair(num('w','Width (px)',1,16384),num('h','Height (px)',1,16384),check('ratio-lock','Lock ratio'),check('guides','Safe area'))}
    ${pair(input('limit','Max file size','number','min="0.01" step="any" placeholder="Optional"'),select('unit','Unit',['KB','MB']),
      range('quality','Quality',20,100),input('matte','Matte','color','value="#ffffff"'))}
    ${check('shrink','Allow smaller dimensions to fit')}
    ${row(btn('pdf','Send to PDF'),btn('copy-text','Copy captions'))}
    <p>Still exports use the selected frame. GIFs fit within 32 MB. Reduce dimensions if a video cannot meet the limit.</p>`)+
    section('project','Projects & templates',`
    ${row(btn('save','Save project'),btn('load','Open project'),btn('save-template','Save template'),btn('bare','Blank PNG'))}
    <p>Projects include working images and frames, even under masks. Templates omit your pictures and caption text. Reload local fonts separately.</p>
    ${check('keep','Remember my work on this device')}
    ${row(btn('recover','Restore draft'),btn('pin','Keep as favorite'),btn('pin-layer','Save selected layer'),btn('erase','Clear saved data'))}
    <p id="mm-storage"></p><div id="mm-pins"></div>
    <p>Optional local storage includes your draft, favorites and recent layouts. Save a file before clearing browser data.</p>`)+
    section('batch','Batch memes',`
      <p>One row per version. Each CSV column fills an unlocked caption in order. Lock a caption to keep it on every version. Quote captions containing commas. The first row is a meme.</p>
      <label>Caption rows<textarea id="mm-rows" rows="4" placeholder="Monday,Need coffee&#10;Friday,Still need coffee"></textarea></label>
      ${row(btn('csv','Open CSV'),btn('batch-images','Choose photos'),btn('clear-batch','Reset batch'))}
      <p id="mm-batch-count">Optional photos replace the first panel. Use one per row or leave the text empty to keep your captions.</p>
      ${row(num('row','Preview row',1,240),btn('preview-row','Preview'),btn('zip','Download ZIP'))}
    `)
}
export function view(){
  return `<h1>Meme Generator</h1><p>${pages.meme.description}</p>${inputs}
    <div class="row mm-start">${btn('choose','Use photo or video','primary')}${btn('camera','Camera')}${btn('paste','Paste')}${btn('import','Import template')}${btn('reset','Start over')}</div>
    <div class="row spread mm-search">${input('search','','search','aria-label="Search templates" placeholder="Search templates, e.g. two choices"')}
      ${select('group','',{all:'All templates',one:'Single',more:'Multi-panel',motion:'Animated',fav:'Favorites',recent:'Recent'})}
      ${btn('star','☆ Favorite')}</div>
    <div class="mm-gallery"></div>
    <div class="mm-grid"><div class="mm-monitor">${canvasTools()}</div>
      <div class="mm-controls">${layers()}${motion()}${output()}</div>
    </div>
    <div class="mm-notice"><span role="status"></span>${btn('stop','Cancel')}${btn('dismiss','Dismiss')}</div>
    <dialog><h2></h2><p></p><div class="mm-preview"><canvas></canvas></div><div class="mm-dialog-fields"></div>
    ${row(btn('apply','Apply','primary'),btn('close','Cancel'))}</dialog>`
}
