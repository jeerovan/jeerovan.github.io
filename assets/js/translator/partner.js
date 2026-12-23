import {icon,pairedView} from './view.js'
import {languages,names} from './languages.mjs'

// A new visit or language choice invalidates translations still in flight.
let revision=0
export function partner(channel,initial,callbacks){
  const ui=pairedView()
  let id=++revision,lang=initial,peer
  function post(type,fields={}){
    if(channel.readyState!=='open') return false
    try{
      channel.send(JSON.stringify({type,id,...fields}))
      return true
    }catch{return false}
  }
  function change(next){
    lang=next
    ui.select.value=ui.field.lang=ui.panel.dataset.lang=lang
  }
  change(lang)
  ui.select.onchange=()=>{
    if(lang===ui.select.value) return
    change(ui.select.value)
    id=++revision
    callbacks.changed(lang)
    post('language',{lang})
  }
  ui.field.oninput=callbacks.edit
  ui.autoplay.onchange=()=>callbacks.audio(ui.autoplay.checked)

  function clear(){
    ui.log.replaceChildren()
    ui.field.value=''
  }
  function append(text,source=''){
    const mine=!!source,language=mine?peer.lang:lang
    const row=document.createElement('div'),title=document.createElement('small')
    row.className=mine?'sent':'received'
    title.textContent=(mine?'You · '+names[lang]:'Partner · '+names[peer.lang])+
      (lang===peer.lang?'':' → '+names[language])
    row.append(title)
    if(mine&&source!==text){
      const original=document.createElement('small')
      original.dir='auto'
      original.lang=lang
      original.textContent=source
      row.append(original)
    }
    const body=document.createElement('p')
    body.dir='auto'
    body.lang=language
    body.textContent=text
    row.append(body)
    let play
    if(!mine){
      play=document.createElement('button')
      play.dataset.replay=language
      play.innerHTML=icon('play')
      play.setAttribute('aria-label','Play '+names[language])
      play.onclick=()=>callbacks.play(language,text,play,false)
      row.append(play)
    }
    ui.log.append(row)
    if(ui.log.childElementCount>30) ui.log.firstElementChild.remove()
    ui.log.scrollTop=ui.log.scrollHeight
    if(play&&ui.autoplay.checked&&!document.hidden) callbacks.play(language,text,play,true)
  }
  function update(turn,review){
    const recording=turn?.mic===lang
    ui.partner.textContent=peer?names[peer.lang]:'Waiting…'
    ui.mic.disabled=!peer
    ui.go.disabled=!peer||!ui.field.value.trim()||!!turn?.mic
    ui.mic.classList.toggle('active',recording)
    ui.mic.setAttribute('aria-label',(recording?'Stop recording ':'Speak ')+names[lang]+(recording||review?'':' and send'))
    ui.mic.innerHTML=icon(recording?'stop':'mic')+(recording?'Stop':review?'Speak':'Speak & send')
    for(const button of ui.log.querySelectorAll('[data-replay]')){
      const playing=turn?.replay===button
      if(playing===button.classList.contains('active')) continue
      button.classList.toggle('active',playing)
      button.setAttribute('aria-label',(playing?'Stop ':'Play ')+names[button.dataset.replay])
      button.innerHTML=icon(playing?'stop':'play')
    }
  }
  channel.onmessage=({data})=>{
    if(typeof data!=='string'||data.length>30000) return
    let message
    try{message=JSON.parse(data)}catch{return}
    if(!Number.isSafeInteger(message?.id)||message.id<1) return
    if(message.type==='hello'||message.type==='language'){
      if(!languages.includes(message.lang)) return
      if(message.type==='hello') post('language',{lang})
      if(peer?.id===message.id) return
      peer={id:message.id,lang:message.lang}
      callbacks.changed()
    }else if(message.id===peer?.id){
      if(message.type==='leave'){
        peer=null
        ui.log.replaceChildren()
        callbacks.changed()
      }else if(message.type==='translation'&&message.to===id&&valid(message.text)){
        append(message.text)
      }
    }
  }
  function valid(text){
    return typeof text==='string'&&text.length<=4000&&text.trim().length>0
  }
  return {
    ui,update,clear,
    get lang(){return lang},
    get target(){return peer?.lang},
    start(){post('hello',{lang})},
    send(text,source){
      if(!valid(text)) throw Error('Try a shorter phrase.')
      if(!peer||!post('translation',{text,to:peer.id})) throw Error('Could not send the translation. Check the connection.')
      append(text,source)
      ui.field.value=''
    },
    close(){
      post('leave')
      channel.onmessage=null
      clear()
      ui.box.remove()
    }
  }
}
