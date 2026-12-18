import {bytes,downloadFile} from '../shared/controls.js'
import {project,localFile,readProject} from './files.js'

export function storage(m) {
  const {f,on,btn,run,ask}=m
  const key='jeerovan-meme-settings'
  let saved={},pins=[],draft=0,task,timer
  try {
    saved=JSON.parse(localStorage.getItem(key)) || {}
    f('keep').checked=!!saved.keep
    if(saved.style) m.restoreStyle(saved.style)
  } catch {}
  function persist() {
    if(f('keep').checked) {
      saved.keep=true
      try {localStorage.setItem(key,JSON.stringify(saved))}
      catch {m.notice('Browser storage is unavailable. Save a project file.','error')}
    }
  }
  function display() {
    btn('pin').disabled=!f('keep').checked
    btn('recover').disabled=!draft
    f('storage').textContent=draft || pins.length ? 'Local projects · '+bytes(pins.reduce((n,p)=>n+p.blob.size,draft)):''
    const list=f('pins')
    list.replaceChildren()
    pins.forEach(({name,blob,sticker},i)=>{
      const open=document.createElement('button'),remove=document.createElement('button')
      open.textContent=name+' · '+bytes(blob.size)
      open.onclick=()=>run('Opening favorite…',async signal=>{
        if(!sticker) return m.openProject(blob,signal)
        const {scene,assets}=await readProject(blob,signal)
        signal.throwIfAborted()
        m.change(()=>{
          const layer=scene.layers[0]
          if(layer.kind==='image') layer.asset=m.addAsset(assets.get(layer.asset))
          m.insert(layer)
        },null,true)
        return 'Saved layer added.'
      })
      remove.textContent='Delete'
      remove.onclick=()=>run('Removing…',async()=>{
        const next=pins.filter((_,n)=>n!==i)
        await localFile('pins',next)
        pins=next
        display()
      })
      const row=document.createElement('div')
      row.className='row'
      row.append(open,remove)
      list.append(row)
    })
  }
  function stop() {clearTimeout(timer);task?.abort()}
  m.saveDraft=()=>{
    stop()
    if(!f('keep').checked) return
    task=new AbortController()
    const {signal}=task
    timer=setTimeout(async()=>{
      try {
        const data=await project(m.s,new Map(m.assets),false,signal)
        signal.throwIfAborted()
        await localFile('draft',data)
        if(!signal.aborted){draft=data.size;display()}
      } catch {
        if(!signal.aborted) m.notice('Draft could not be stored. Save a project file.','error')
      }
    },1200)
  }
  f('keep').onchange=()=>{
    if(!f('keep').checked) {
      stop()
      // Keep the record of previously saved items so they remain accessible
      // after reload. Restoring one must respect the explicit opt-out.
      saved.keep=false
      try {localStorage.setItem(key,JSON.stringify(saved))}
      catch {m.notice('Could not save the automatic saving preference.','error');return}
      m.notice('Automatic saving stopped. Clear saved data to remove earlier copies.')
    } else {
      persist()
      if(!draft) m.saveDraft()
    }
    display()
  }
  const save=template=>run('Saving…',async signal=>{
    const blob=await project(m.s,m.assets,template,signal)
    signal.throwIfAborted()
    downloadFile({blob,name:(template?'template':'meme')+'.jeeromeme'},m.$('[role=status]'))
    return 'Download started · '+bytes(blob.size)
  })
  on('save',()=>save(false))
  on('save-template',()=>save(true))
  for(const id of ['pin','pin-layer']) on(id,()=>run('Saving favorite…',async signal=>{
    if(!f('keep').checked) throw new Error('Enable “Remember my work” to save layers on this device.')
    const sticker=id==='pin-layer'
    const scene=sticker?{...m.s,panels:m.s.panels.map(p=>({...p,id:'blank'})),layers:[m.active()]}:m.s
    const name=sticker?'Add '+m.active().kind+' · '+(pins.length+1):m.s.layout
    const blob=await project(scene,m.assets,false,signal)
    signal.throwIfAborted()
    const next=[{name,blob,sticker},...pins]
    await localFile('pins',next)
    pins=next
    display()
    return 'Saved on this device.'
  }))
  on('recover',()=>run('Opening draft…',async signal=>{
    stop()
    const result=await m.openProject(await localFile('draft'),signal)
    if(result && saved.keep) {
      f('keep').checked=true
      display()
    }
    return result
  }))
  on('erase',()=>run('Clearing…',async()=>{
    if(!await ask('Clear local data?','This removes saved memes, styles, favorites and the draft from this browser.',null,'Clear')) return
    stop()
    f('keep').checked=false
    localStorage.removeItem(key)
    await Promise.all(['draft','pins'].map(k=>localFile(k,null)))
    saved={}
    draft=0
    pins=[]
    m.restoreStyle(null)
    display()
    m.gallery()
    m.refresh()
    return 'Saved data cleared.'
  }))
  display()
  if(typeof saved.keep==='boolean') Promise.all([localFile('pins'),localFile('draft')]).then(([items,blob])=>{
    pins=items || []
    draft=blob?.size || 0
    if(draft) {
      // Do not overwrite a previous session while the user tries a new layout.
      stop()
      f('keep').checked=false
      m.notice('Draft found. Restore it in Projects & templates or enable saving to replace it.')
    }
    display()
  }).catch(()=>m.notice('Local drafts unavailable. Use Save project.','error'))
  m.storeStyle=style=>{saved.style=style;persist()}
  return {
    names:k=>saved[k] || [],
    recent(name) {
      saved.recent=[name,...(saved.recent || []).filter(n=>n!==name)].slice(0,10)
      persist()
    },
    star(name) {
      const fav=saved.fav || []
      saved.fav=fav.includes(name)?fav.filter(n=>n!==name):[name,...fav]
      persist()
    }
  }
}
