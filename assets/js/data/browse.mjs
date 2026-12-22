// Each view owns a cancellable operation. Late replies must never replace a newer selection.
export function operation() {
  let task
  function stop() {
    if(task) {
      clearTimeout(task.timer)
      task.controller.abort()
      task=null
    }
  }
  return {stop,start(ms=18000) {
    stop()
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort('timeout'),ms)
    task={controller,timer}
    return controller.signal
  }}
}

export function catalog(limit=12,ttl=900000) {
  const items=new Map()
  return async (url,signal,parse=r=>r.json())=>{
    const hit=items.get(url)
    if(hit && Date.now()-hit.at<ttl) return hit.value
    const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
    if(!response.ok) throw Error('Unavailable')
    const value=await parse(response)
    signal.throwIfAborted()
    if(items.size>=limit) items.delete(items.keys().next().value)
    items.set(url,{value,at:Date.now()})
    return value
  }
}

export function external(url,text) {
  const a=document.createElement('a')
  a.href=url
  a.target='_blank'
  a.rel='noreferrer'
  a.textContent=text
  return a
}
