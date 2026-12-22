import {view} from './view.js'
import {print as travelPrint} from './example.js'
import {message} from '../shared/controls.js'

export function videoMaker(root) {
  root.classList.add('video-maker')
  root.innerHTML=view()
  root.querySelectorAll('.vm-film canvas').forEach((c,i)=>travelPrint(c,i))
  const get=id=>root.querySelector('#vm-'+id)
  const status=root.querySelector('.vm-feedback span')
  get('cancel').hidden=true
  const actions=[...get('start').querySelectorAll('button')]
  actions.forEach(el=>el.disabled=true)
  let editor
  async function prepare() {
    if(!window.isSecureContext || !window.VideoEncoder || !window.VideoDecoder) {
      message(status,'Video editing needs WebCodecs on HTTPS or localhost. Open the secure site in a compatible browser.','warning')
      return
    }
    try {
      message(status,'Checking local video support…')
      const {studio}=await import('./studio.js')
      editor=await studio(root,get,status)
      actions.forEach(el=>el.disabled=false)
    } catch(err) {message(status,err.message || 'Could not load the video tools. Reload and try again.','error')}
  }
  const ready=prepare()
  let transfer=0
  return {
    cancel(){transfer++;editor?.cancel()},
    async receiveMix(buffer) {
      const version=++transfer
      await ready
      if(version===transfer) editor?.receiveMix(buffer)
    }
  }
}
