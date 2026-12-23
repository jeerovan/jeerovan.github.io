import {callScreen} from './screen.js'

export function toolMarkup(icon){
  return `
    <div class="row call-options" hidden>
      <button data-share>${icon('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4m0-8V7m-3 3 3-3 3 3"/>')}<span>Share screen</span></button>
      <button data-board aria-label="Whiteboard">${icon('<path d="M13 5H4v15h16v-9M8 16l1-4L19 2l3 3-10 10Z"/>')}Whiteboard<i hidden></i></button>
      <button data-chat aria-label="Chat">${icon('<path d="M3 4h18v13H9l-6 4Zm5 5h8m-8 4h5"/>')}Chat<span data-count hidden></span></button>
      <button data-swap>${icon('<path d="M3 8h18l-5-5m5 13H3l5 5"/>')}Swap views</button>
      <button data-pip hidden>${icon('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M11 11h8v6h-8z"/>')}<span>PiP</span></button>
      <button data-play hidden>Resume media</button>
    </div>
    <div class="call-presentation" hidden>
      <video autoplay playsinline muted aria-label="Shared screen"></video>
      <div class="row">
        <button data-resume hidden>Play screen</button>
        <button data-expand hidden>Full screen</button>
      </div>
    </div>
    <div class="call-board whiteboard" hidden></div>
    <div class="call-chat" hidden>
      <div role="log" aria-label="Call messages" aria-live="polite" aria-relevant="additions"></div>
      <form>
        <textarea rows="2" maxlength="2000" aria-label="Message" placeholder="Write a message…" dir="auto"></textarea>
        <button class="primary" disabled>Send</button>
      </form>
      <small>Only the last 100 messages appear. Chat clears when the call ends.</small>
    </div>
    <small class="call-notice" role="status" hidden></small>`
}

function pictureInPicture(get,notice){
  const button=get('[data-pip]'),video=get('.call-remote video')
  const standard=document.pictureInPictureEnabled&&video.requestPictureInPicture
  const active=()=>document.pictureInPictureElement===video||video.webkitPresentationMode==='picture-in-picture'
  function update(){
    const label=active()?'Exit picture-in-picture':'Picture-in-picture'
    button.title=label
    button.setAttribute('aria-label',label)
    button.querySelector('span').textContent=active()?'Exit PiP':'PiP'
    button.hidden=!video.srcObject||video.readyState<1||
      !(standard||video.webkitSupportsPresentationMode?.('picture-in-picture'))
  }
  async function close(){
    if(!active()) return
    if(document.pictureInPictureElement===video) await document.exitPictureInPicture()
    else video.webkitSetPresentationMode('inline')
  }
  button.onclick=async()=>{
    notice('')
    try{
      if(active()) await close()
      else if(standard) await video.requestPictureInPicture()
      else video.webkitSetPresentationMode('picture-in-picture')
      if(!video.srcObject) await close()
    }catch{
      if(video.srcObject) notice('Picture-in-picture is unavailable. Try again while the other camera is playing.')
    }
    update()
  }
  for(const event of ['loadedmetadata','enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged'])
    video.addEventListener(event,update)
  return ()=>{
    if(!video.srcObject) close().catch(()=>{})
    update()
  }
}

export function callTools(get,whiteboard,send,adjust){
  const box=get('.call-room'),chat=get('[data-chat]'),board=get('[data-board]'),count=get('[data-count]')
  const panels={chat:get('.call-chat'),board:get('.call-board'),screen:get('.call-presentation')}
  const log=get('.call-chat [role=log]'),form=get('.call-chat form'),input=get('.call-chat textarea')
  const submit=get('.call-chat button'),note=get('.call-notice')
  let current='',unread=0,live=false
  function notice(text){
    note.textContent=text
    note.hidden=!text
  }
  const updateVideo=pictureInPicture(get,notice)
  const screen=callScreen(get,send,open,adjust)
  function badge(){
    count.textContent=unread>99?'99+':String(unread)
    count.hidden=!unread
    chat.title=unread?unread+' unread':'Chat'
  }
  function open(next,mode){
    if(mode==='screen'&&current!=='screen') return
    if(mode==='toggle'&&next===current) next=''
    if(current===next) return
    if(current==='board') whiteboard.mount()
    if(live&&(current==='board'||next==='board')) send('board',{open:next==='board'})
    current=next
    for(const [name,panel] of Object.entries(panels)) panel.hidden=name!==current
    for(const [button,name] of [[chat,'chat'],[board,'board'],[get('[data-share]'),'screen']])
      button.setAttribute('aria-pressed',String(name===current))
    box.classList.toggle('with-panel',!!current)
    get('.call-stage').inert=!!current
    get('[data-swap]').hidden=!!current
    if(current==='board') whiteboard.mount(panels.board)
    if(current==='chat'){
      unread=0
      badge()
      log.scrollTop=log.scrollHeight
    }
    if(current==='screen') screen.play()
    if(current) requestAnimationFrame(()=>{
      if(!current) return
      const bottom=panels[current].getBoundingClientRect().bottom
      const delta=Math.min(box.getBoundingClientRect().top-8,bottom-window.innerHeight+12)
      if(delta>0) window.scrollBy(0,delta)
    })
  }
  board.onclick=()=>open('board','toggle')
  chat.onclick=()=>open('chat','toggle')
  function append(text,mine){
    const atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<32
    const row=document.createElement('div'),who=document.createElement('small'),body=document.createElement('p')
    row.className=mine?'mine':'theirs'
    who.textContent=mine?'You':'Peer'
    body.dir='auto'
    body.textContent=text
    row.append(who,body)
    log.append(row)
    if(log.childElementCount>100) log.firstElementChild.remove()
    if(atBottom||mine) log.scrollTop=log.scrollHeight
    if(!mine&&current!=='chat'){
      unread++
      badge()
    }
  }
  input.oninput=()=>{submit.disabled=!input.value.trim()}
  input.onkeydown=event=>{
    if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){
      event.preventDefault()
      if(!submit.disabled) form.requestSubmit()
    }
  }
  form.onsubmit=event=>{
    event.preventDefault()
    const text=input.value.trim()
    if(!text||!live||text.length>2000) return
    send('chat',{text})
    append(text,true)
    input.value=''
    submit.disabled=true
    input.focus()
  }
  function peerBoard(open){
    get('[data-board] i').hidden=!open
    board.title=open?'Your partner is on the whiteboard':'Whiteboard'
  }
  return {updateVideo,start(pair){
    live=true
    screen.start(pair)
  },receive(packet){
    if(!live) return
    if(packet.action==='screen') screen.receive(packet)
    if(packet.action==='board') peerBoard(packet.open===true)
    if(packet.action==='chat'&&typeof packet.text==='string'&&packet.text.length<=2000&&packet.text.trim()) append(packet.text,false)
  },reset(){
    live=false
    screen.reset()
    open('')
    peerBoard(false)
    notice('')
    unread=0
    badge()
    log.replaceChildren()
    input.value=''
    submit.disabled=true
    updateVideo()
  }}
}
