export async function verify(data,[,length,hash]) {
  if(data?.byteLength!==length) return false
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===hash
}

// Large models can take several minutes over mobile data. Time out
// only when the response stops making progress, and keep Cancel immediate.
export async function fetchFile(key,length,signal,progress) {
  signal.throwIfAborted()
  const transfer=new AbortController()
  const cancel=()=>transfer.abort(signal.reason)
  const stalled=()=>transfer.abort(Error('Download stalled. Check your connection and retry.'))
  signal.addEventListener('abort',cancel,{once:true})
  let timer=setTimeout(stalled,150000)
  try {
    const res=await fetch(key,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
      signal:transfer.signal})
    if(!res.ok || !res.body) throw Error('Could not download model files. Check your connection and try again.')
    const data=new Uint8Array(length)
    const reader=res.body.getReader()
    let offset=0
    while(true) {
      const {value,done}=await reader.read()
      if(done) break
      if(offset+value.length>length) {
        await reader.cancel()
        throw Error('The downloaded model file is larger than expected.')
      }
      clearTimeout(timer)
      timer=setTimeout(stalled,150000)
      data.set(value,offset)
      offset+=value.length
      progress(value.length)
    }
    if(offset!==length) throw Error('The downloaded model file could not be verified. Retry the download.')
    return data
  } catch(e) {
    transfer.signal.throwIfAborted()
    throw e
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
  }
}
