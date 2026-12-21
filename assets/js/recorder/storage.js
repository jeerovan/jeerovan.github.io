// Each transaction commits a PCM block and the exact length it makes recoverable.
export async function openLibrary() {
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('jeerovan-voice-recorder',1)
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('recordings',{keyPath:'id'})
      req.result.createObjectStore('audio')
    }
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
  db.onversionchange=()=>db.close()
  function run(stores,mode,perform) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,mode)
      tx.onabort=()=>reject(tx.error)
      const req=perform(...stores.map(name=>tx.objectStore(name)))
      tx.oncomplete=()=>resolve(req?.result)
    })
  }
  const range=(id,part=0)=>IDBKeyRange.bound([id,part],[id,Infinity])
  return {
    list:()=>run(['recordings'],'readonly',records=>records.getAll()),
    save:(meta,pcm)=>run(['recordings','audio'],'readwrite',(records,audio)=>{
      const item=structuredClone(meta)
      const previous=item.parts-(pcm?1:0)
      if(pcm) audio.add(pcm,[item.id,previous])
      // A different tab may have deleted the recording or saved more audio.
      // Check inside this transaction so a stale edit cannot restore an empty
      // entry or replace a longer recording with a shorter snapshot.
      const read=records.get(item.id)
      read.onsuccess=()=>{
        const current=read.result
        if((current?.parts??0)!==previous || (current?.complete&&!item.complete)) {
          records.transaction.abort()
          return
        }
        records.put(item)
      }
    }),
    remove:id=>run(['recordings','audio'],'readwrite',(records,audio)=>{
      records.delete(id)
      audio.delete(range(id))
    }),
    async load(meta,signal) {
      const chunks=[]
      for(let from=0;from<meta.parts;from+=30) {
        signal.throwIfAborted()
        const data=await run(['audio'],'readonly',audio=>audio.getAll(range(meta.id,from),Math.min(30,meta.parts-from)))
        chunks.push(new Blob(data))
      }
      const pcm=new Blob(chunks)
      if(!pcm.size||pcm.size!==meta.samples*2) throw Error('Recording incomplete. Refresh the list and try again.')
      return pcm
    }
  }
}
