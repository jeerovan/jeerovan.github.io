import {artworkAccept} from '../image/codec.js'
import {pages} from '../shared/pages.mjs'
import {maxSide} from './media.js'

export function view(icon) {
  return `<h1>${pages.gif.heading}</h1>
    <p>${pages.gif.description}</p>
    <input id="gif-images" type="file" accept="${artworkAccept}" multiple hidden>
    <input id="gif-video" type="file" accept="video/*" hidden>
    <input id="gif-file" type="file" accept="image/gif,.gif" hidden>
    <input id="gif-project" type="file" accept=".jeerogif" hidden>
    <input id="gif-template-file" type="file" hidden>
    <dialog id="gif-template-preview" aria-labelledby="gif-import-title">
      <h2 id="gif-import-title">Import template</h2>
      <canvas hidden aria-label="Imported template preview"></canvas>
      <button id="gif-import-play" hidden>Play</button>
      <p role="status"></p>
      <div class="import-fields"></div>
      <div class="row">
        <button class="primary" id="gif-import-apply">Import layers</button>
        <button id="gif-import-refresh" hidden>Update preview</button>
        <button id="gif-import-cancel">Cancel</button>
      </div>
    </dialog>
    <div class="gif-ui">
      <div class="empty">
        ${icon}
        <div class="row">
          <button class="primary" data-photos>Choose images</button>
          <button id="gif-clip">Choose video</button>
        </div>
        <div class="row"><button id="gif-open">Edit a GIF</button><button id="gif-open-project">Open project</button></div>
        <div class="row"><button id="gif-blank">Built-in templates</button><button data-import-template>Import template</button></div>
        <p>Drop photos, an animated GIF or one video here.</p>
      </div>
      <div class="gif-work" hidden>
        <div class="row spread">
          <strong class="gif-name"></strong>
          <div class="row"><button data-photos>Add images</button><button id="gif-reset">Start over</button></div>
        </div>
        <div class="gif-adjust">
          <div class="gif-monitor">
            <div class="preview"><canvas tabindex="0" aria-label="Animation preview"></canvas></div>
            <div class="gif-player">
              <button id="gif-play">Play</button>
              <input id="gif-position" type="range" min="0" step="1" value="0" aria-label="Preview frame">
              <output id="gif-number"></output>
            </div>
          </div>
          <p id="gif-summary"></p>
          <div class="row gif-add">
            <button id="gif-add-text">Add text</button>
            <button id="gif-add-image">Add image layer</button>
            <button data-import-template>Import template</button>
            <input type="file" hidden id="gif-overlay" accept="${artworkAccept}">
            <div class="row"><button id="gif-undo" disabled>Undo</button><button id="gif-redo" disabled>Redo</button></div>
          </div>
          <details id="gif-templates"></details>
          <details id="gif-annotations"><summary>Shapes and annotations</summary>
            <div class="row"></div>
            <p id="gif-draw-note">Draw directly on the preview or place a shape. Use a solid mask to cover sensitive content.</p>
          </details>
          <details id="gif-text" hidden></details>
          <div class="row gif-share" hidden>
            <button id="gif-save-layer">Save layer as template</button>
            <button id="gif-save-layers">Save all layers as template</button>
          </div>
        </div>
        <div class="gif-photos">
          <div class="gif-strip" aria-label="Images in source order"></div>
          <div class="row gif-order">
            <button id="gif-earlier" aria-label="Move image earlier">←</button>
            <button id="gif-later" aria-label="Move image later">→</button>
            <button id="gif-remove">Remove</button>
            <button id="gif-duplicate">Duplicate frame</button>
          </div>
          <label class="gif-still" hidden>Animate this photo (seconds)<input id="gif-still" type="number" min="0" max="30" step="any" value="0"></label>
          <div class="row gif-timing">
            <label>Frame duration (ms)<input id="gif-delay" type="number" min="20" max="10000" step="10" required></label>
            <button id="gif-apply">Apply to all</button>
          </div>
          <label>Transition<select id="gif-transition"><option value="none">None</option><option value="hold">Smooth overlays</option><option value="fade">Crossfade</option><option value="slide">Slide</option><option value="zoom">Zoom</option></select></label>
        </div>
        <div class="gif-trim" hidden>
          <div class="row">
            <span id="gif-time"></span>
            <button id="gif-skip">Skip frame</button>
            <button id="gif-restore" hidden>Restore frames</button>
          </div>
          <p id="gif-duration"></p>
          <div class="fields">
            <label>Start (s)<input id="gif-start" type="number" step="any" min="0" required></label>
            <label>End (s)<input id="gif-end" type="number" step="any" min="0" required></label>
            <label>Frames per second<input id="gif-fps" type="number" min="1" max="25" value="10" required></label>
          </div>
        </div>
        <div class="gif-settings">
          <div class="fields">
            <label>Playback<select id="gif-direction"><option value="forward">Forward</option><option value="reverse">Reverse</option><option value="bounce">Boomerang</option></select></label>
            <label>Speed<select id="gif-speed"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
            <label>Loop<select id="gif-repeat"><option value="0">Forever</option><option value="-1">Play once</option></select></label>
          </div>
          <details>
            <summary>Size and quality</summary>
            <div class="fields">
              <label>Longest side (px)<input id="gif-side" type="number" min="1" max="${maxSide}" required></label>
              <label>Colors per frame<select id="gif-colors"><option>256</option><option>128</option><option>64</option><option>32</option></select></label>
              <label class="gif-fit">Fit photos<select id="gif-crop"><option value="fit">Show all</option><option value="crop">Crop to fill</option></select></label>
              <label>Background<input id="gif-background" type="color" value="#ffffff"></label>
            </div>
            <div class="fields">
              <label>Maximum file size<input id="gif-limit" type="number" min="0" step="any" placeholder="Optional"></label>
              <label>Unit<select id="gif-unit"><option>MB</option><option>KB</option></select></label>
            </div>
            <label class="check"><input id="gif-transparent" type="checkbox">Transparent background</label>
            <p>Choose up to ${maxSide} px. To meet a size limit, the maker can reduce dimensions while keeping frame timing. Maximum output is 32 MB.</p>
          </details>
        </div>
        <button class="primary actions" id="gif-create">Create GIF</button>
        <div class="row"><button id="gif-save">Save project</button><button id="gif-png">Save current PNG</button><button id="gif-zip">All frames (ZIP)</button></div>
        <p class="gif-project-note">Projects include the original video or working photos, overlays and edits. Reload custom fonts after reopening.</p>
      </div>
    </div>
    <p id="gif-status" role="status"></p>
    <div class="row" id="gif-progress" hidden><progress aria-label="GIF progress"></progress><button id="gif-cancel">Cancel</button></div>
    <div id="gif-result" hidden>
      <h2>Finished GIF</h2>
      <div class="preview"><img alt="Finished GIF preview"></div>
      <p></p>
      <div class="row"><button class="primary" id="gif-download">Download GIF</button><button id="gif-hide">Hide preview</button></div>
    </div>`
}
