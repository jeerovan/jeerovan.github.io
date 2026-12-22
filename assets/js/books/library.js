import {read,write} from '../data/cache.mjs'
import {status} from '../data/view.js'
import {clock} from './view.js'
import {storedTracks} from './catalog.mjs'

const key='listening'
const validPoint=p=>p && typeof p.file==='string' && Number.isFinite(p.time) && p.time>=0
const valid=b=>b && typeof b.id==='string' && typeof b.title==='string' && typeof b.author==='string' &&
  (b.id.startsWith('files:')||/^[a-zA-Z0-9][\w.-]{0,159}$/.test(b.id)) &&
  (!b.position||validPoint(b.position)) && Array.isArray(b.marks) && b.marks.every(validPoint)

export function library(get,refresh) {
  const saved=read(key)
  let rows=Array.isArray(saved)?saved.filter(valid):[]
  let current,point,go,active
  const favourite=get('.book-save'),marks=get('.book-marks')

  // Keep only small references. Never persist audio, URLs or an unbounded play log.
  function save() {
    const keep=rows.filter(b=>b.id!==current.id)
    if(current.star||current.position||current.marks.length) keep.unshift(current)
    let recent=0
    rows=keep.filter(b=>b.star||b.marks.length||++recent<=30)
    write(key,rows)
  }
  function display() {
    favourite.hidden=current.local
    favourite.textContent=current.star?'★ Favourite':'Favourite'
    favourite.setAttribute('aria-pressed',current.star)
    marks.replaceChildren()
    for(const mark of current.marks) {
      const row=document.createElement('div'),link=document.createElement('button'),remove=document.createElement('button')
      link.textContent='Ch. '+mark.number+' · '+clock(mark.time)+' · '+mark.label
      link.onclick=()=>go(mark)
      remove.textContent='×'
      remove.setAttribute('aria-label','Remove bookmark at '+clock(mark.time))
      remove.onclick=()=>{
        current.marks=current.marks.filter(m=>m!==mark)
        save()
        display()
      }
      row.append(link,remove)
      marks.append(row)
    }
    refresh()
  }
  favourite.onclick=()=>{
    current.star=!current.star
    if(!active.featured) {
      // Save the chapter index separately so playback updates need only write progress.
      const old=read('book-chapters')
      const indices=Array.isArray(old)?old.filter(entry=>entry?.id && entry.id!==current.id):[]
      if(current.star) {
        const tracks=active.tracks.map(t=>[t.file,t.label,t.seconds])
        if(JSON.stringify(tracks).length<=50000) indices.unshift({id:current.id,tracks})
      }
      write('book-chapters',indices.slice(0,20))
    }
    save()
    display()
  }
  get('.bookmark').onclick=()=>{
    const p=point()
    if(current.marks.some(m=>m.file===p.file && m.time===p.time)) return
    if(current.marks.length>=24) return status(get('.file-state'),'Remove a bookmark before adding another.','warning')
    current.marks.push(p)
    save()
    display()
  }
  get('.clear-books').onclick=()=>{
    for(const entry of rows) delete entry.position
    rows=rows.filter(b=>b.star||b.marks.length)
    write(key,rows)
    refresh()
  }
  return {
    tracks(id) {
      const indices=read('book-chapters')
      return Array.isArray(indices)?storedTracks(indices.find(entry=>entry?.id===id)?.tracks):null
    },
    close(){current=active=point=go=null},
    list:()=>rows.slice().sort((a,b)=>Number(b.star)-Number(a.star)),
    history:()=>rows.some(b=>b.position),
    note:b=>[b.star?'★':'',b.position?'Ch. '+b.position.number+' · '+clock(b.position.time):'',
      b.marks.length?'⚑ '+b.marks.length:'',b.local?'Open files':''].filter(Boolean).join(' '),
    open(book,where,jump) {
      active=book
      point=where
      go=jump
      const {id,title,author,lang,genre}=book
      current=rows.find(b=>b.id===id)||{id,title,author,lang,genre,star:false,local:!!book.local,marks:[]}
      display()
      return current.position
    },
    remember(finished=false) {
      if(!current) return
      const next=finished?null:point()
      if(!finished && current.position?.file===next.file && current.position.time===next.time) return
      current.position=next
      save()
      refresh()
    }
  }
}
