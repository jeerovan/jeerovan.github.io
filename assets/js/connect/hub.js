import {pairing} from './pair.js'
import {fileTransfer} from '../transfer/editor.js'
import {sharedClipboard} from '../clipboard/editor.js'
import {sharedWhiteboard} from '../whiteboard/editor.js'
import {videoSharing} from '../sharing/editor.js'
import {pages} from '../shared/pages.mjs'

// Keep the verified pair and all receivers alive across in-tab navigation.
export function connectedTools(sections){
  const styles=document.createElement('link')
  styles.rel='stylesheet'
  styles.href='/assets/css/connect.css'
  document.head.append(styles)
  const root=document.createElement('div')
  root.className='pair connected-tool dashboard'
  const whiteboard=sharedWhiteboard(sections.whiteboard)
  let active,connected=false,conversation,translation
  const tools={
    transfer:fileTransfer(sections.transfer),
    clipboard:sharedClipboard(sections.clipboard),
    whiteboard,
    media:videoSharing(sections,whiteboard),
    translator:{
      ready(channel,host){
        channel.onmessage=null
        translation={channel,host}
        if(active==='translator') conversation?.connect(translation)
      },
      show(){
        conversation.resume()
        if(translation) conversation.connect(translation)
      },
      hide(){conversation?.cancel()},
      disconnect(){translation=null;conversation?.disconnect()}
    }
  }
  const pair=pairing(root,(channels,host,pc)=>{
    connected=true
    for(const [key,tool] of Object.entries(tools)) tool.ready(channels[key],host,pc)
  },()=>{
    if(!connected) return
    connected=false
    for(const tool of Object.values(tools)) tool.disconnect()
    if(!pages[active]?.connected) root.remove()
  },paused=>{
    tools.clipboard.pause(paused)
    whiteboard.pause(paused)
  })
  function refresh(){
    if(!pages[active]?.connected) return
    if(active==='translator'&&location.hash.startsWith('#join=')) conversation?.showPairing()
    pair.refresh()
  }
  function mount(next){
    sections[next].querySelector('.pair-slot').append(root)
    tools[next]?.show?.()
    refresh()
  }
  function show(next){
    tools[active]?.hide?.()
    if(!connected&&pages[active]?.connected) pair.cancel()
    active=next
    tools.media.visit(next)
    if(next==='translator'&&!conversation){
      // Keep language engines out of the other connected tools.
      import('../translator/editor.js').then(({translator})=>{
        if(active!==next||conversation) return
        conversation=translator(sections.translator,pair.cancel)
        mount(next)
      }).catch(()=>{
        if(active===next) sections.translator.textContent='Could not load Translator. Check your connection and reload.'
      })
    }else if(pages[next].connected){
      mount(next)
    }else if(connected&&next==='home'){
      sections.home.prepend(root)
    }else{
      root.remove()
    }
  }
  window.addEventListener('hashchange',refresh)
  window.addEventListener('pagehide',()=>{
    pair.cancel()
    tools.transfer.clear()
  })
  return {show}
}
