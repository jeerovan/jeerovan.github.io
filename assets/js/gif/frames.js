import {zip} from '../favicon/zip.js'
import {encode} from '../image/codec.js'
import {drawFrame,seek} from './media.js'

export async function exportFrames(settings,index,signal,progress) {
  const canvas=document.createElement('canvas')
  const {width,height,frames,photos,video}=settings
  Object.assign(canvas,{width,height})
  const files={}
  let size=0
  for (let i=index ?? 0;i<frames.length;i++) {
    signal.throwIfAborted()
    const frame=frames[i]
    progress(i+1,frames.length,'Saving frames')
    if (video) await seek(video,frame.time,signal)
    drawFrame(canvas,video || photos[frame.index].canvas,settings,i)
    const png=await encode(canvas,'image/png')
    if (index!==null) return png
    size+=png.size
    if (size>64000000) throw new Error('Frame archive exceeds 64 MB. Lower the output dimensions.')
    files['frame-'+String(i+1).padStart(3,'0')+'.png']=new Uint8Array(await png.arrayBuffer())
  }
  return zip(files)
}
