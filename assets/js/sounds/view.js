import {types,scenes} from './mix.js'

export const template=`
<link rel="stylesheet" href="/assets/css/sounds.css">
<div class="sound-mixer">
  <div class="data-row"><h2>Ambient mixer</h2><button class="mix-reset">Clear</button></div>
  <div class="row presets">${Object.keys(scenes).map(s=>'<button>'+s+'</button>').join('')}</div>
  <div class="mix-layers"></div>
  <div class="mix-actions">
    <button class="primary mix-play">Play mix</button>
    <label>Sleep timer<select class="mix-timer"><option value="0">Off</option>${[5,15,30,60,90].map(n=>'<option value="'+n+'">'+n+' min</option>').join('')}</select></label>
  </div>
  <div class="row"><button class="mix-save">Save settings</button><button class="mix-restore">Restore saved</button></div>
  <p class="mix-state" role="status"></p>
</div>
<h2>Built-in sounds</h2>
<div class="sound-bank">${types.map(name=>'<button>'+name+'</button>').join('')}</div>
<p><small>Tap to add or remove a loop. Combine up to six layers. Built-in sounds are synthesized locally.</small></p>
<button class="pick-sound">Add audio file</button>
<input type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" hidden>
<details class="mix-export" open>
  <summary>Export mix</summary>
  <div class="row"><label>Length<select class="mix-length">${[10,30,60,120].map(n=>'<option value="'+n+'" '+(n===30?'selected':'')+'>'+n+' seconds</option>').join('')}</select></label>
    <button class="primary" data-out="wav">Download WAV</button></div>
  <div class="row"><button data-out="audio">Open in Audio Cutter</button><button data-out="video">Use in Video Maker</button></div>
  <p class="mix-result" role="status"></p>
</details>
<h2>Free sound effects</h2>
<form class="row sound-search"><input class="sound-query" aria-label="Find sound effects" placeholder="Rain, city, footsteps…" required maxlength="90" type="search"><button class="primary">Search</button></form>
<audio controls hidden></audio>
<p class="sound-state" role="status"></p>
<div class="sound-results"></div>
<small>Search by <a href="https://openverse.org/" target="_blank" rel="noreferrer">Openverse</a>.
MP3 previews from <a href="https://freesound.org/" target="_blank" rel="noreferrer">Freesound</a> may differ from the original recordings.</small>`

export function layerRow(item,level,remove) {
  const row=document.createElement('div')
  row.className='sound-layer'
  row.innerHTML='<label><span></span><output></output><input type="range" min="0" max="100"></label><button>Remove</button>'
  const slider=row.querySelector('input'),output=row.querySelector('output')
  row.querySelector('span').textContent=item.name
  slider.setAttribute('aria-label',item.name+' volume')
  slider.value=item.volume
  output.textContent=item.volume+'%'
  slider.oninput=()=>{
    item.volume=+slider.value
    output.textContent=item.volume+'%'
    level(item)
  }
  row.querySelector('button').onclick=()=>remove(item)
  return row
}
