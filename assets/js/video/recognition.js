// One Whisper session per job. Only one chunk is in flight at any time.
export async function openRecognizer({offline,signal,progress,info}) {
  signal.throwIfAborted()
  const worker=new Worker(new URL('./speech-worker.js',import.meta.url),{type:'module'})
  const close=()=>worker.terminate()
  function request(payload,transfer=[]) {
    signal.throwIfAborted()
    return new Promise((resolve,reject)=>{
      const abort=()=>finish(signal.reason)
      let timer
      const reset=()=>{
        clearTimeout(timer)
        timer=setTimeout(()=>finish(Error('Speech recognition stalled. Try again or use a smaller file.')),240000)
      }
      function finish(error,result) {
        clearTimeout(timer)
        signal.removeEventListener('abort',abort)
        worker.onmessage=worker.onerror=worker.onmessageerror=null
        if(error) reject(error)
        else resolve(result)
      }
      signal.addEventListener('abort',abort,{once:true})
      worker.onmessageerror=worker.onerror=()=>finish(Error('Could not start speech recognition. Try closing other tabs.'))
      worker.onmessage=({data})=>{
        reset()
        if(data.error) return finish(Error(data.error))
        if(data.progress) progress(data.progress)
        if(data.stage) info(data.stage)
        if(data.ready || data.chunks) finish(null,data.chunks)
      }
      reset()
      try {worker.postMessage(payload,transfer)} catch(e) {finish(e)}
    })
  }
  try {await request({offline})}
  catch(e) {close();throw e}
  return {close,transcribe:(samples,language)=>request({samples,language},[samples.buffer])}
}
