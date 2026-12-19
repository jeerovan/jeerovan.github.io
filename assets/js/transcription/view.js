import {pages,icons} from '../shared/pages.mjs'
import {languages,clock} from './model.mjs'

export function view(root) {
  root.className='transcription'
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/transcription.css">
    <p>${pages.transcription.description}</p>
    <input hidden type="file">
    <div class="empty" data-t="empty">
      ${icons.transcription}
      <h2>Start with a recording</h2>
      <p>Drop an audio or video file here, or record your voice.</p>
      <div class="row">
        <button class="primary" data-pick>Choose file</button>
        <button data-t="record">Record audio</button>
      </div>
      <p>MP3, WAV, M4A, MP4, WebM and other supported formats.</p>
    </div>
    <div class="tx-card" data-t="recording" hidden>
      <div class="row spread">
        <strong data-t="elapsed">Waiting for microphone…</strong>
        <button class="primary" data-t="stop" disabled>Stop recording</button>
      </div>
      <div class="row spread"><button data-t="discard">Discard</button><span>Stops at 128 MB</span></div>
    </div>
    <div data-t="source" class="tx-card" hidden>
      <div class="row spread">
        <div><strong data-t="name"></strong><p data-t="details"></p></div>
        <div class="row">
          <button data-t="replace">Replace</button>
          <button data-t="clear">Clear</button>
        </div>
      </div>
      <div data-t="player"></div>
      <div class="row spread">
        <button data-t="rewind">Back 5 s</button>
        <label class="row">Speed
          <select data-t="speed">
            <option value=".5">0.5×</option><option value=".75">0.75×</option>
            <option value="1" selected>1×</option><option value="1.25">1.25×</option>
            <option value="1.5">1.5×</option><option value="2">2×</option>
          </select>
        </label>
      </div>
      <div class="tx-start">
        <label>Spoken language<select data-t="language"><option value="">Detect automatically</option></select></label>
        <button class="primary" data-t="start" disabled>Transcribe</button>
      </div>
    </div>
    <div class="tx-model">
      <p data-t="model"></p>
      <button data-t="forget" hidden>Remove model</button>
    </div>
    <div class="row tx-progress" data-t="progress" hidden>
      <progress max="1" aria-label="Transcription progress"></progress>
      <button data-t="cancel">Cancel</button>
    </div>
    <p role="status" data-t="status"></p>
    <div data-t="result" hidden>
      <div class="row spread"><h2>Transcript</h2><span data-t="count"></span></div>
      <p>Play from a timestamp to check the words. Edit any line to correct it.</p>
      <div class="tx-options">
        <input type="search" data-t="search" aria-label="Search transcript" placeholder="Search transcript">
        <label class="check"><input type="checkbox" data-t="speakers">Label speakers</label>
        <label class="check"><input type="checkbox" data-t="follow" checked>Follow playback</label>
      </div>
      <div data-t="lines" class="tx-lines" role="region" aria-label="Transcript entries" tabindex="0"></div>
      <p data-t="matches" hidden>No matching entries.</p>
      <div class="row tx-options">
        <label class="check"><input data-t="times" type="checkbox">Timestamps in text</label>
        <button data-t="copy">Copy text</button>
        <button data-t="words">Word Counter</button>
        <button data-t="subtitles">Edit subtitles</button>
      </div>
      <div class="row tx-downloads">
        <button data-format="txt" class="primary">Download TXT</button>
        <button data-format="srt">SRT</button>
        <button data-format="vtt">WebVTT</button>
      </div>
      <p data-t="saved" role="status"></p>
    </div>`
  const get=key=>root.querySelector('[data-t="'+key+'"]')
  const names=new Intl.DisplayNames(['en'],{type:'language'})
  const options=languages.map(code=>new Option(names.of(code==='jw'?'jv':code),code))
  get('language').append(...options.sort((a,b)=>a.text.localeCompare(b.text,'en')))
  return get
}

export function entries(get,play) {
  const lines=get('lines'),search=get('search')
  let rows=[],active
  function filter() {
    const query=search.value.trim().toLowerCase()
    let count=0
    for(const [i,row] of rows.entries()) {
      const show=!query || (row.speaker+' '+row.text).toLowerCase().includes(query)
      lines.children[i].hidden=!show
      if(show) count++
    }
    get('count').textContent=(query?count+' of ':'')+rows.length+(rows.length===1?' entry':' entries')
    get('matches').hidden=!!count
    lines.hidden=!count
  }
  search.oninput=filter
  get('speakers').onchange=()=>lines.classList.toggle('tx-speakers',get('speakers').checked)
  function clear() {
    rows=[]
    active=null
    search.value=''
    lines.replaceChildren()
    get('result').hidden=true
  }
  function append(list) {
    for(const row of list) {
      rows.push(row)
      const entry=document.createElement('div')
      entry.className='tx-line'
      const time=clock(row.start)
      entry.innerHTML=`<button aria-label="Play from ${time}">${time}</button>
        <div><input placeholder="Speaker name" aria-label="Speaker at ${time}" dir="auto">
        <textarea rows="2" aria-label="Text at ${time}" dir="auto"></textarea></div>`
      const speaker=entry.querySelector('input'),text=entry.querySelector('textarea')
      text.value=row.text
      text.oninput=()=>row.text=text.value
      speaker.oninput=()=>row.speaker=speaker.value
      entry.querySelector('button').onclick=()=>play(row.start)
      lines.append(entry)
    }
    filter()
    get('result').hidden=!rows.length
  }
  function highlight(time) {
    const index=rows.findIndex(row=>row.start<=time && time<row.end)
    const item=lines.children[index]
    if(active===item) return
    active?.removeAttribute('aria-current')
    active=item
    if(!item) return
    item.setAttribute('aria-current','true')
    if(!get('follow').checked || item.hidden || lines.querySelector('textarea:focus,input:focus')) return
    if(item.offsetTop<lines.scrollTop || item.offsetTop+item.offsetHeight>lines.scrollTop+lines.clientHeight)
      lines.scrollTop=item.offsetTop
  }
  return {clear,append,highlight,get rows(){return rows}}
}
