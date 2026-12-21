// Each export owns its worker so even a synchronous encoder can be cancelled.
export function fileWorker(url,data,signal,progress=()=>{}) {
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const worker=new Worker(url)
    function stop() {
      worker.terminate()
      signal.removeEventListener('abort',abort)
    }
    function abort() {stop();reject(signal.reason)}
    signal.addEventListener('abort',abort,{once:true})
    worker.onmessage=({data})=>{
      if(data.progress) return progress(data.progress)
      stop()
      if(data.error) reject(Error(data.error))
      else resolve(data.result)
    }
    worker.onerror=()=>{stop();reject(Error('Could not run this export. Reload and try a smaller file.'))}
    try {worker.postMessage(data)} catch(e) {stop();reject(e)}
  })
}
