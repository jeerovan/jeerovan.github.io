import {bytes} from '../shared/controls.js'
import {plan,createModel} from './background-model.js'
import {compose,subjectMask} from './background-render.js'

function consent(choice,signal) {
  const dialog=document.createElement('dialog')
  dialog.className='bg-dialog'
  dialog.setAttribute('aria-labelledby','batch-model-title')
  dialog.innerHTML=`<h2 id="batch-model-title">Download background removal?</h2>
    <p>${choice.kind==='objects'?'U²-Netp':'MODNet'} needs ${bytes(choice.total)} from Hugging Face or jsDelivr.
    The same model will process every included image on this device. Photos stay in this tab.</p>
    <form method="dialog" class="row bg-footer">
      <button value="cancel">Cancel</button>
      <button value="download" class="primary">Download and fit</button>
    </form>`
  document.body.append(dialog)
  return new Promise(resolve=>{
    const abort=()=>dialog.close()
    signal.addEventListener('abort',abort,{once:true})
    dialog.onclose=()=>{
      signal.removeEventListener('abort',abort)
      dialog.remove()
      resolve(dialog.returnValue==='download')
    }
    dialog.showModal()
  })
}

export async function batchBackground(kind,signal,report) {
  const choice=await plan(kind)
  signal.throwIfAborted()
  if(choice.total && !await consent(choice,signal)) throw new DOMException('Canceled','AbortError')
  signal.throwIfAborted()
  const worker=await createModel(choice,signal,report)
  return {
    async remove(image,turns) {
      const prediction=await worker.predict(image,turns)
      signal.throwIfAborted()
      const mask=subjectMask(image,prediction,turns)
      try {return compose(image,mask)}
      finally {mask.width=0}
    },
    close:worker.close
  }
}
