// Cache public data only. Budgets, quotes and search text never go into a request key.
const prefix='jeerovan.data.v1.'
const pending=new Map(), memory=new Map()
export const hour=3600000

export function read(key) {
  if(memory.has(key)) return memory.get(key)
  try {
    const value=localStorage.getItem(prefix+key)
    if(value!==null) return JSON.parse(value)
  } catch {}
}

export function write(key,value) {
  try {
    localStorage.setItem(prefix+key,JSON.stringify(value))
    memory.delete(key)
  } catch {
    memory.set(key,value)
  }
}

function save(key,record) {
  // Bound storage even after trying many cities or currency pairs.
  const index=read('recent')
  const list=Array.isArray(index)?index.filter(k=>k!==key && typeof k==='string'):[]
  list.unshift(key)
  for(const old of list.splice(16)) {
    if(!old.startsWith('cache.')) continue
    memory.delete(old)
    try {localStorage.removeItem(prefix+old)} catch {}
  }
  write('recent',list)
  write(key,record)
}

export async function request(url,signal) {
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
  if(!response.ok) {
    const error=new Error('Source unavailable')
    if(response.status===429) {
      const retry=response.headers.get('Retry-After')
      error.delay=Math.max(hour,Number(retry)*1000 || Date.parse(retry)-Date.now() || 0)
    }
    throw error
  }
  return response.json()
}

export function cached(name,{load,valid,fresh,maxAge,retryDelay=0}) {
  const key='cache.'+name
  if(pending.has(key)) return pending.get(key)
  async function update() {
    const saved=read(key),now=Date.now()
    const usable=saved && Number.isFinite(saved.at) && now>=saved.at &&
      now-saved.at<maxAge && valid(saved.data)
    if(usable && fresh(saved.data,saved.at,now)) return {...saved,state:'saved'}
    if(!(saved?.retry>now)) {
      try {
        const data=await load(AbortSignal.timeout(20000))
        const at=Date.now()
        if(!valid(data)||!fresh(data,at,at)) throw new Error('Invalid response')
        const record={at,data}
        save(key,record)
        return {...record,state:'new'}
      } catch(error) {
        const delay=error.delay || retryDelay
        if(delay) {
          const retry=Date.now()+delay
          save(key,usable?{at:saved.at,data:saved.data,retry}:{retry})
        }
      }
    }
    if(usable) return {...saved,state:'old'}
    throw new Error('No recent data. Check your connection and try again later.')
  }
  // Web Locks let a second tab pick up the first tab’s result.
  const task=globalThis.navigator?.locks?navigator.locks.request(prefix+key,update):update()
  pending.set(key,task.finally(()=>pending.delete(key)))
  return pending.get(key)
}
