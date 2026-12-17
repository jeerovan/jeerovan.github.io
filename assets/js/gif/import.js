export async function readGif(file,signal,progress) {
  if (file.size>64000000) throw new Error('Choose a GIF under 64 MB.')
  const worker=new Worker(new URL('./import-worker.js',import.meta.url),{type:'module'})
  const frames=[]
  let timeout,abort
  try {
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason)
      signal.addEventListener('abort',abort,{once:true})
      worker.onerror=()=>reject(new Error('Unable to decode the GIF.'))
      timeout=setTimeout(()=>reject(new Error('The GIF took too long to decode.')),30000)
      worker.onmessage=({data})=>{
        if (data.error) return reject(new Error(data.error))
        const {w,h,delay,output,count,once}=data
        const canvas=document.createElement('canvas')
        Object.assign(canvas,{width:w,height:h})
        canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(output.buffer),w,h),0,0)
        frames.push({canvas,delay,name:'Frame '+(frames.length+1)})
        progress(frames.length,count,'Opening GIF')
        if (frames.length===count) resolve({frames,once})
      }
      worker.postMessage(file)
    })
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort',abort)
    worker.terminate()
  }
}
