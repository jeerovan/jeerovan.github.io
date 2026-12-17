import {imageAccept} from '../image/codec.js'
import {pages} from '../shared/pages.mjs'

export const fonts=['Great Vibes','Dancing Script','Caveat','Sacramento']
const inks=[['Black','#191b20'],['Blue','#143da3'],['Navy','#14294b'],['Green','#165442']]
export function view() {
  return `<h1>Signature Maker</h1>
  <p>${pages.signature.description}</p>
  <div class="sign-modes" role="group" aria-label="Signature method">
    <button data-mode="draw">Draw</button>
    <button data-mode="type">Type</button>
    <button data-mode="photo">Photo</button>
  </div>
  <div id="sign-controls">
    <div data-panel="draw">
      <div class="sign-sheet">
        <span aria-hidden="true">Sign here</span>
        <canvas width="1800" height="720" id="sign-pad" aria-label="Signature pad. Draw with a mouse, finger or pen. You can also use Type."></canvas>
      </div>
      <div class="row spread sign-draw-tools">
        <div class="row">
          <button id="sign-undo" disabled>Undo</button>
          <button id="sign-redo" disabled>Redo</button>
          <button id="sign-clear" disabled>Clear</button>
        </div>
        <label class="row">Stroke width <input type="range" id="sign-weight" min="2" max="24" value="8"></label>
      </div>
    </div>
    <div data-panel="type" hidden>
      <label>Your name <input id="sign-name" type="text" dir="auto" autocomplete="off" spellcheck="false" maxlength="100" placeholder="Type your signature"></label>
      <div class="sign-fonts" role="group" aria-label="Handwriting style">
        ${fonts.map((f,i)=>`<button data-font="${i}" aria-label="${f}" style="font-family:'${f}', cursive">${f}</button>`).join('')}
      </div>
    </div>
    <div data-panel="photo" hidden>
      <p>Choose a close-up of dark ink on light paper.</p>
      <input id="sign-file" type="file" accept="${imageAccept}" hidden>
      <div class="row">
        <button id="sign-choose">Choose photo</button>
        <button id="sign-remove" hidden>Remove photo</button>
      </div>
      <div id="sign-clean" hidden>
        <p>Drag a box around the signature to crop.</p>
        <div class="sign-paper">
          <canvas id="sign-paper" aria-label="Original photo. Drag to select a crop."></canvas>
          <div class="sign-selection" hidden></div>
        </div>
        <div class="row spread">
          <div class="row"><button id="sign-rotate">Rotate 90°</button><button id="sign-uncrop">Reset crop</button></div>
          <label class="row">Remove paper <input type="range" min="0" max="210" value="55" id="sign-level"></label>
        </div>
      </div>
    </div>
    <div id="sign-output" hidden>
      <div class="row spread"><h2>Preview</h2><span id="sign-info"></span></div>
      <div class="sign-preview"><canvas aria-label="Trimmed signature preview"></canvas></div>
    </div>
    <div class="sign-options">
      <div>
        <span>Ink color</span>
        <div class="sign-swatches" role="group" aria-label="Ink color">
          ${inks.map(([name,hex])=>`<button aria-label="${name}" title="${name}" data-ink="${hex}" style="--ink-color:${hex}"></button>`).join('')}
          <input id="sign-ink" type="color" value="${inks[0][1]}" aria-label="Custom ink color" title="Custom ink color">
        </div>
      </div>
      <label>Format<select id="sign-format">
        <option value="png">Transparent PNG</option>
        <option value="jpg">White JPEG</option>
        <option value="svg">Vector SVG</option>
      </select></label>
      <label>Longest side<select id="sign-size">
        <option value="0">Original</option><option>400</option><option>800</option><option>1200</option><option>2000</option>
      </select></label>
    </div>
    <div class="row sign-actions">
      <button class="primary" id="sign-save">Download PNG</button>
      <button id="sign-copy">Copy image</button>
      <button id="sign-edit">Resize in Image</button>
    </div>
  </div>
  <p role="status"></p>`
}
