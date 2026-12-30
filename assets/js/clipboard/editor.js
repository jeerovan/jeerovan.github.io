import {panel,status} from '../data/view.js'

const limit=256*1024,packet=16*1024

export function sharedClipboard(root){
  root.classList.add('clipboard','connected-tool')
  const get=panel(root,'clipboard',`
    <link rel="stylesheet" href="/assets/css/clipboard.css">
    <div class="pair-slot"></div>
    <div class="clip-board" hidden>
      <label for="shared-text">Changes appear on both devices automatically.</label>
      <textarea id="shared-text" aria-label="Text or link" placeholder="Paste or type text or a link…" rows="12"
        autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>
      <div class="data-row">
        <small role="status"></small>
        <div class="row">
          <button data-clear disabled>Clear</button>
          <button data-copy class="primary" disabled>Copy</button>
        </div>
      </div>
    </div>`)
  const board=get('.clip-board'),text=get('textarea'),note=get('small')
  const label=get('label'),liveLabel=label.textContent
  const copy=get('[data-copy]'),clear=get('[data-clear]')
  let channel,timer,revision,pending,composing
  function update(){
    copy.disabled=clear.disabled=text.readOnly||!text.value
    status(note,'')
  }
  function flush(){
    if(text.readOnly||!pending||composing||channel?.readyState!=='open'||channel.bufferedAmount>limit) return
    const data=text.value.length<=limit&&new TextEncoder().encode(text.value)
    if(!data||data.length>limit){
      pending=false
      return status(note,'Text too long to sync. Keep it under 256 KB.','error')
    }
    // The ordered channel carries UTF-8 chunks followed by a revision number.
    // A revision with no chunks clears the other box.
    for(let i=0;i<data.length;i+=packet) channel.send(data.subarray(i,i+packet))
    channel.send(String(++revision))
    pending=false
  }
  function changed(event){
    if(text.readOnly) return
    update()
    pending=true
    clearTimeout(timer)
    if(event?.inputType==='insertFromPaste'||!text.value) flush()
    else timer=setTimeout(flush,100)
  }
  function pause(paused){
    text.readOnly=paused
    label.textContent=!channel?'Disconnected. This text is read-only.':paused?'Sync paused. Waiting for the other device.':liveLabel
    update()
    if(!paused) flush()
  }
  function ready(stream){
    channel=stream
    text.value=''
    board.hidden=false
    revision=0
    pending=composing=false
    pause(false)
    channel.bufferedAmountLowThreshold=limit
    channel.onbufferedamountlow=flush
    const bytes=new Uint8Array(limit)
    let size=0
    channel.onmessage=({data})=>{
      if(data instanceof ArrayBuffer){
        if(!data.byteLength||data.byteLength>packet||size+data.byteLength>limit) return stream.close()
        bytes.set(new Uint8Array(data),size)
        size+=data.byteLength
        return
      }
      if(typeof data!=='string'||!/^\d{1,15}$/.test(data)) return stream.close()
      const next=Number(data)
      const value=new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes.subarray(0,size))
      size=0
      // Concurrent edits can share a revision. Both peers use the same tie-break.
      if(next<revision||next===revision&&value<=text.value) return
      revision=next
      if(pending||composing) return
      text.value=value
      update()
    }
  }
  function disconnect(){
    clearTimeout(timer)
    if(channel) channel.onmessage=channel.onbufferedamountlow=null
    channel=null
    pending=composing=false
    board.hidden=!text.value
    pause(true)
  }

  text.oninput=changed
  text.oncompositionstart=()=>{if(!text.readOnly) composing=true}
  text.oncompositionend=()=>{composing=false;changed()}
  text.onpaste=text.ondrop=event=>{
    if(text.readOnly) return event.preventDefault()
    const data=event.clipboardData||event.dataTransfer
    if(data&&data.files.length){
      event.preventDefault()
      status(note,'Paste text or a link only.','error')
    }
  }
  clear.onclick=()=>{
    if(text.readOnly) return
    text.value=''
    changed()
    text.focus()
  }
  copy.onclick=async()=>{
    if(text.readOnly) return
    const value=text.value,stream=channel
    const current=()=>stream===channel&&!text.readOnly&&text.value===value
    try{
      await navigator.clipboard.writeText(value)
      if(current()) status(note,'Copied.')
    }catch{
      if(root.hidden||!current()) return
      text.focus()
      text.select()
      text.setSelectionRange(0,value.length)
      status(note,'Text selected. Use Copy on your device.')
    }
  }
  return {ready,disconnect,pause}
}
