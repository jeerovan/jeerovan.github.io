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
  const tools={
    transfer:fileTransfer(sections.transfer),
    clipboard:sharedClipboard(sections.clipboard),
    whiteboard:sharedWhiteboard(sections.whiteboard),
    media:videoSharing(sections)
  }
  let active,connected=false
  const pair=pairing(root,(channels,host,pc)=>{
    connected=true
    for(const [key,tool] of Object.entries(tools)) tool.ready(channels[key],host,pc)
  },()=>{
    if(!connected) return
    connected=false
    for(const tool of Object.values(tools)) tool.disconnect()
    if(!pages[active]?.connected) root.remove()
  })
  function show(next){
    tools[active]?.hide?.()
    if(!connected&&pages[active]?.connected) pair.cancel()
    active=next
    tools.media.visit(next)
    if(pages[next].connected){
      sections[next].querySelector('.pair-slot').append(root)
      tools[next]?.show?.()
      pair.refresh()
    }else if(connected&&next==='home'){
      sections.home.prepend(root)
    }else{
      root.remove()
    }
  }
  window.addEventListener('hashchange',()=>{if(pages[active]?.connected) pair.refresh()})
  window.addEventListener('pagehide',()=>{
    pair.cancel()
    tools.transfer.clear()
  })
  return {show}
}
