import {templates,makeLayer,renderLayers} from './art.js'

export function layerView(panel,menu,add) {
  menu.innerHTML='<summary>Templates</summary><div class="gif-presets"></div>'
  for (const [title,kind,properties] of templates) {
    const button=document.createElement('button')
    const canvas=document.createElement('canvas')
    canvas.width=216
    canvas.height=120
    const layer=makeLayer(kind,properties)
    if (kind==='text') layer.size*=1.35
    else if (kind!=='confetti') layer.size*=1.45
    const preview=t=>{
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
      renderLayers(canvas,[layer],null,[{start:0,delay:100},{start:t,delay:100},{start:1000,delay:100}],1)
    }
    preview(960)
    let timer
    button.onpointerenter=e=>{
      if (e.pointerType!=='mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      let t=0
      clearInterval(timer)
      timer=setInterval(()=>{
        if (!button.matches(':hover') || !menu.open || !button.getClientRects().length) {
          clearInterval(timer)
          preview(960)
        } else preview(t=(t+80)%1000)
      },80)
    }
    button.append(canvas,title)
    button.onclick=()=>{ menu.open=false; add(makeLayer(kind,{name:title,...properties})) }
    menu.lastChild.append(button)
  }
  panel.innerHTML=`<summary>Layers and timing</summary>
    <div class="gif-timeline"></div>
    <div class="row gif-edit">
      <button data-up>Move up</button><button data-down>Move down</button>
      <button data-copy>Duplicate</button><button data-delete>Remove</button>
      <button data-hide>Hide</button><button data-lock>Lock</button>
    </div>
    <p class="gif-layer-state"></p>
    <div class="gif-properties">
      <div class="text-styling"></div>
      <div class="graphic fields">
        <label>Size (%)<input type="number" min="1" max="300" data-prop="size"></label>
        <label>Rotation (°)<input type="number" min="-180" max="180" data-prop="angle"></label>
        <label>Opacity (%)<input type="number" min="0" max="100" data-prop="opacity"></label>
        <label>Color<input type="color" data-prop="color"></label>
        <label>Height (%)<input type="number" min="5" max="400" data-prop="aspect"></label>
        <label>Stroke<input type="range" min="1" max="20" data-prop="thickness"></label>
        <label>Crop edges (%)<input type="number" min="0" max="45" data-prop="crop"></label>
        <label class="check"><input type="checkbox" data-prop="gray">Grayscale</label>
        <label class="check"><input type="checkbox" data-prop="shadow">Shadow</label>
      </div>
      <details class="gif-motion"><summary>Animation and keyframes</summary>
        <div class="fields">
          <label>Effect<select data-prop="effect">
            <option value="none">None</option><option value="bounce">Bounce</option><option value="pop">Pulse</option>
            <option value="glow">Neon glow</option><option value="type">Typewriter</option><option value="party">Celebration</option>
          </select></label>
          <label>Speed<select data-prop="speed"><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="3">3×</option></select></label>
          <label>Intensity<input type="range" min="1" max="100" data-prop="amount"></label>
          <label>Accent<input type="color" data-prop="accent"></label>
          <label>Fade in/out (frames)<input type="number" min="0" max="120" data-prop="fade"></label>
          <label>Movement<select data-prop="ease"><option value="smooth">Smooth</option><option value="linear">Linear</option></select></label>
        </div>
        <p>Set a keyframe, move to another frame and drag or resize the layer. Changes to position, size, rotation and opacity create new keyframes.</p>
        <div class="row"><button data-key>Set keyframe</button><select aria-label="Jump to keyframe" data-jump></select><button data-unkey>Remove keyframe</button></div>
      </details>
    </div>`
}
