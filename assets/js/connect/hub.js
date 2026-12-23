import {pairing} from './pair.js'
import {fileTransfer} from '../transfer/editor.js'
import {sharedClipboard} from '../clipboard/editor.js'
import {sharedWhiteboard} from '../whiteboard/editor.js'

// Keep the verified pair and all receivers alive across in-tab navigation.
export function connectedTools(sections){
  const styles=document.createElement('link')
  styles.rel='stylesheet'
  styles.href='/assets/css/connect.css'
  document.head.append(styles)
  const root=document.createElement('div')
  root.className='pair connected-tool dashboard'
  const tools={
    transfer:fileTransfer(sections.transfer),
    clipboard:sharedClipboard(sections.clipboard),
    whiteboard:sharedWhiteboard(sections.whiteboard)
  }
  let active,connected=false
  const pair=pairing(root,(channels,host)=>{
    connected=true
    for(const [key,tool] of Object.entries(tools)) tool.ready(channels[key],host)
  },()=>{
    if(!connected) return
    connected=false
    for(const tool of Object.values(tools)) tool.disconnect()
    if(!tools[active]) root.remove()
  })
  function show(next){
    tools[active]?.hide?.()
    if(!connected&&tools[active]) pair.cancel()
    active=next
    if(tools[next]){
      sections[next].querySelector('.pair-slot').append(root)
      tools[next].show?.()
      pair.refresh()
    }else if(connected&&next==='home'){
      sections.home.prepend(root)
    }else{
      root.remove()
    }
  }
  window.addEventListener('hashchange',()=>{if(tools[active]) pair.refresh()})
  window.addEventListener('pagehide',()=>{
    pair.cancel()
    tools.transfer.clear()
  })
  return {show}
}
