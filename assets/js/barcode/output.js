import {zip} from '../favicon/zip.js'
import {imageFile} from './label.js'

const stem=value=>value.replace(/[^0-9a-z_-]+/gi,'_').slice(0,64)

export async function output(type,{entries,cfg,sheet,codec,current},signal,progress) {
  if(type==='calibrate' || type==='pdf') {
    const {calibrationPDF,labelsPDF}=await import('./print.js')
    signal.throwIfAborted()
    if(type==='calibrate') return {blob:await calibrationPDF(sheet,cfg),name:'calibration.pdf'}
    return {blob:await labelsPDF(entries,sheet,cfg,codec,signal,progress),name:'barcode-labels.pdf'}
  }
  if(!type.startsWith('zip-')) {
    const {spec}=entries[current]
    return {blob:await imageFile(spec,cfg,type,codec,signal),name:'label-'+stem(spec.value)+'.'+type}
  }
  const ext=type.slice(4),files={}
  let size=0
  for(const [i,{spec}] of entries.entries()) {
    progress(`Checking label ${i+1} of ${entries.length}`)
    if(i%10===0) await new Promise(resolve=>setTimeout(resolve,0))
    signal.throwIfAborted()
    const blob=await imageFile(spec,cfg,ext,codec,signal)
    size+=blob.size
    if(size>96*1024*1024) throw Error('The ZIP would be over 96 MB. Use a smaller batch or lower printer resolution.')
    files[String(i+1).padStart(3,'0')+'-'+stem(spec.value)+'.'+ext]=new Uint8Array(await blob.arrayBuffer())
  }
  return {blob:zip(files),name:'barcode-labels-'+ext+'.zip'}
}
