// One explicitly saved, device-local draft. No storage of signatures on import.
export function draft(action,data) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('jeerovan-fill',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('document')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('document',action==='get'||action==='count'?'readonly':'readwrite')
      const store=tx.objectStore('document')
      const op=action==='put'?store.put(data,1):store[action](1)
      tx.oncomplete=()=>{db.close();resolve(op.result)}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  })
}
