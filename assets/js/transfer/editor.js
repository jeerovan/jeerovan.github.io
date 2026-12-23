import {panel} from '../data/view.js'
import {pairing} from '../connect/pair.js'
import {bytes} from '../shared/controls.js'
import {memoryLimit,total,transfers} from './files.js'

export function fileTransfer(root){
  root.classList.add('transfer')
  const get=panel(root,'transfer',`
    <link rel="stylesheet" href="/assets/css/transfer.css">
    <div class="pair"></div>
    <div class="send-files pair-card" hidden>
      <h2>Send to the other device</h2>
      <div class="drop">
        <button class="primary" data-choose>Choose files</button>
        <input type="file" multiple hidden>
        <small>Or drop up to 64 files here</small>
      </div>
      <ul class="file-list"></ul>
      <small class="hint"></small>
      <div class="meter" hidden>
        <progress aria-label="Transfer progress"></progress>
        <small></small>
      </div>
      <div class="row">
        <button data-send class="primary" hidden>Send files</button>
        <button data-accept class="primary" hidden>Accept</button>
        <button data-cancel hidden>Cancel transfer</button>
      </div>
    </div>
    <p class="file-result" role="status"></p>
    <div class="downloads" hidden>
      <div class="data-row"><h2>Received files</h2><button data-clear>Clear</button></div>
      <div class="saved"></div>
    </div>`)
  const tools=get('.send-files')
  const input=get('.send-files input[type=file]'),drop=get('.drop'),list=get('.file-list')
  const send=get('[data-send]'),accept=get('[data-accept]'),stop=get('[data-cancel]')
  const hint=get('.hint'),result=get('.file-result'),meter=get('.meter'),bar=get('progress')
  const downloads=get('.downloads'),saved=get('.saved')
  let transfer,files,started,amount,stored=0,stage
  function clear(){
    for(const link of saved.querySelectorAll('a')) URL.revokeObjectURL(link.href)
    stored=0
    saved.replaceChildren()
    downloads.hidden=true
  }
  function reset(message=''){
    stage='choose'
    files=[]
    started=0
    list.replaceChildren()
    drop.hidden=false
    send.hidden=accept.hidden=stop.hidden=meter.hidden=true
    accept.disabled=false
    get('.send-files h2').textContent='Send to the other device'
    result.textContent=message
    hint.textContent='Keep both tabs open during transfer. For files over '+bytes(memoryLimit)+', send one at a time to a browser that supports saving directly to disk.'
  }
  function show(items,incoming){
    reset()
    if(!items.length) return
    if(items.length>64||items.some(file=>file.name.length>255)){
      result.textContent='Choose up to 64 files with names up to 255 characters.'
      return
    }
    stage=incoming?'incoming':'selected'
    files=items
    amount=total(files)
    for(const file of files){
      const row=document.createElement('li')
      const name=document.createElement('span'),size=document.createElement('small')
      name.textContent=file.name
      size.textContent=bytes(file.size)
      row.append(name,size)
      list.append(row)
    }
    hint.textContent=files.length+(files.length===1?' file · ':' files · ')+bytes(amount)
    stop.hidden=false
    stop.textContent=incoming?'Decline':'Clear selection'
    if(incoming){
      drop.hidden=true
      get('.send-files h2').textContent='Incoming files'
      const disk=amount>memoryLimit
      if(disk&&(!window.showSaveFilePicker||files.length!==1)){
        hint.textContent+=' · Too large for this browser. Ask for smaller groups or receive a single file in desktop Edge or Chrome.'
        return
      }
      if(!disk&&amount+stored>memoryLimit){
        hint.textContent+=' · Save and clear earlier downloads to accept these files.'
        return
      }
      accept.textContent=disk?'Accept and save…':'Accept'
      accept.hidden=false
    }else if(amount>memoryLimit&&files.length>1){
      hint.textContent+=' · Send files over '+bytes(memoryLimit)+' individually or choose a smaller group.'
    }else send.hidden=false
  }
  function progress(count){
    if(!started){
      started=performance.now()
      get('.send-files h2').textContent=stage==='incoming'?'Receiving files':'Sending files'
      stage='active'
      meter.hidden=false
      accept.hidden=true
      stop.textContent='Cancel transfer'
      hint.textContent='Keep both tabs open and screens awake.'
    }
    const percent=amount?Math.floor(count/amount*100):100
    const seconds=(performance.now()-started)/1000
    bar.max=100
    bar.value=percent
    get('.meter small').textContent=percent+'% · '+bytes(count)+' of '+bytes(amount)+(seconds>=0.4?' · '+bytes(count/seconds)+'/s':'')
  }
  function end(message,received=[]){
    reset(message)
    for(const file of received){
      const link=document.createElement('a')
      link.download=file.name
      link.href=URL.createObjectURL(file.blob)
      link.textContent='Save '+file.name+' · '+bytes(file.blob.size)
      link.className='button'
      stored+=file.blob.size
      saved.append(link)
      downloads.hidden=false
    }
  }
  get('[data-choose]').onclick=()=>input.click()
  input.onchange=()=>{
    if(!drop.hidden) show(Array.from(input.files),false)
    input.value=''
  }
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{
    e.preventDefault()
    drop.classList.remove('over')
    if(!drop.hidden) show(Array.from(e.dataTransfer.files),false)
  }
  send.onclick=()=>{
    stage='offered'
    send.hidden=drop.hidden=true
    stop.textContent='Cancel transfer'
    hint.textContent='Waiting for the other device to accept…'
    transfer.offer(files)
  }
  stop.onclick=()=>stage==='selected'?reset():transfer.cancel()
  accept.onclick=async()=>{
    const selection=files
    accept.disabled=true
    try{
      const disk=amount>memoryLimit?await window.showSaveFilePicker({suggestedName:files[0].name}):null
      if(files===selection) await transfer.accept(disk)
    }catch{
      if(files===selection){
        accept.disabled=false
        hint.textContent='File not saved. Choose a destination to accept or decline the transfer.'
      }
    }
  }
  get('[data-clear]').onclick=()=>{
    clear()
    if(stage==='incoming'&&!accept.disabled) show(files,true)
    else result.textContent=''
  }
  const pair=pairing(get('.pair'),channel=>{
    reset()
    tools.hidden=false
    transfer=transfers(channel,{incoming:items=>show(items,true),progress,end})
  },()=>{
    transfer?.dispose()
    transfer=null
    tools.hidden=true
    reset()
  })
  function cancel(){
    pair.cancel()
    clear()
    reset()
  }
  window.addEventListener('pagehide',cancel)
  return {refresh:pair.refresh,cancel}
}
