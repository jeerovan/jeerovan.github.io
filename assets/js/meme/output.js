import {encode} from '../image/codec.js'
import {fitGif} from '../gif/encode.js'
import {zip} from '../favicon/zip.js'
import {paint,framesFor} from './render.js'
import {checkSize,openMedia} from './files.js'

export function bitmap(s,assets,index,matte='') {
  checkSize(s.width,s.height)
  const canvas=Object.assign(document.createElement('canvas'),{width:s.width,height:s.height})
  paint(canvas,s,assets,framesFor(s),index,matte)
  return canvas
}

export async function still(s,assets,index,{type,quality,matte,limit,shrink},signal) {
  let width=s.width,height=s.height
  for(let attempt=0;attempt<7;attempt++) {
    const canvas=bitmap({...s,width,height},assets,index,type==='jpeg'?matte:'')
    let q=quality
    while(true) {
      signal.throwIfAborted()
      const blob=await encode(canvas,'image/'+type,q/100)
      signal.throwIfAborted()
      if (blob.size<=limit) {
        const img=await createImageBitmap(blob)
        const ok=img.width===width && img.height===height
        img.close()
        if (!ok) throw new Error('Could not verify image dimensions.')
        return {blob,width,height}
      }
      if(type!=='png' && q>35) {q=Math.max(35,q-8);continue}
      if (!shrink || Math.max(width,height)<48) throw new Error('Cannot meet this size limit. Allow smaller dimensions or raise the limit.')
      const scale=Math.min(.89,.94*Math.sqrt(limit/blob.size))
      width=Math.max(1,Math.round(width*scale))
      height=Math.max(1,Math.round(height*scale))
      canvas.width=1
      break
    }
  }
  throw new Error('Could not meet the limit. Raise it or choose another format.')
}

export function motionSize(s) {
  const frames=framesFor(s)
  const factor=Math.min(1,1024/Math.max(s.width,s.height),Math.sqrt(60000000/(s.width*s.height*frames.length)))
  return {width:Math.max(1,Math.floor(s.width*factor)),height:Math.max(1,Math.floor(s.height*factor)),frames}
}
export async function gif(s,assets,limit,signal,progress) {
  const size=motionSize(s)
  const result=await fitGif({...size,colors:256,transparent:s.transparent,repeat:s.repeat,limit:Math.min(limit,32000000),
    render:(canvas,i)=>paint(canvas,s,assets,size.frames,i)},signal,progress)
  const img=new Image()
  img.src=URL.createObjectURL(result.blob)
  try {
    await img.decode()
    if(img.naturalWidth!==result.width || img.naturalHeight!==result.height) throw new Error('Could not verify GIF dimensions.')
    return result
  } finally {URL.revokeObjectURL(img.src)}
}

export function csv(text) {
  if(text.length>512000) throw new Error('Use a smaller caption list (512 KB maximum).')
  const data=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  const rows=[]
  let row=[],field='',quoted=false,closed=false
  for (let i=0;i<=data.length;i++) {
    const c=data[i] ?? '\n'
    if(quoted) {
      if (c!=='"') field+=c
      else if(data[i+1]==='"') {field+='"';i++}
      else {quoted=false;closed=true}
    } else if (c===',' || c==='\n') {
      row.push(field)
      field=''
      closed=false
      if(c==='\n') {
        if(row.some(v=>v.trim())) rows.push(row)
        row=[]
      }
    } else if(!field && !closed && c==='"') quoted=true
    else if(closed || c==='"') throw new Error('Check quotes on row '+(rows.length+1)+'.')
    else field+=c
  }
  if (quoted) throw new Error('A quoted caption is missing its closing quote.')
  return rows
}
export function variant(s,values) {
  const next=structuredClone(s)
  const slots=next.layers.filter(l=>l.kind==='text' && !l.locked)
  if (!slots.length || values.length>slots.length || values.some(v=>v.length>2000)) throw new Error('Check caption count and length.')
  slots.forEach((l,i)=>{l.text=values[i] || ''})
  return next
}
export async function batch(s,assets,index,rows,photos,options,signal,progress) {
  const frames=framesFor(s)
  const count=photos.length || rows.length || frames.length
  if (photos.length && rows.length && photos.length!==rows.length) throw new Error('Use one caption row per file or leave captions empty.')
  if (count>240) throw new Error('Use up to 240 outputs at once.')
  const entries={},errors=[]
  let used=0
  for(let i=0;i<count;i++) {
    progress(i+1,count,'Rendering')
    signal.throwIfAborted()
    try {
      const next=rows.length ? variant(s,rows[i]) : structuredClone(s)
      const media=new Map(assets)
      if (photos.length) {
        const {asset}=await openMedia(photos[i],signal,progress)
        if(!asset || asset.frames) throw new Error('Choose a still image.')
        next.panels[0].id='batch'
        media.set('batch',asset)
      }
      const all=!rows.length && !photos.length
      if (all) Object.assign(next,motionSize(s))
      const result=await still(next,media,all?i:index,options,signal)
      used+=result.blob.size
      if (used>96000000) throw new Error('Split this export into smaller batches (96 MB maximum).')
      entries[(all?'frame-':'meme-')+String(i+1).padStart(3,'0')+'.'+options.type]=new Uint8Array(await result.blob.arrayBuffer())
    } catch(e) {
      if(signal.aborted || used>96000000) throw e
      errors.push('Row '+(i+1)+' · '+e.message)
    }
  }
  if(errors.length===count) throw new Error(errors[0])
  if(errors.length) entries['errors.txt']=errors.join('\n')
  return {blob:zip(entries),skipped:errors.length}
}

export function cues(text,s) {
  const rows=[]
  const parse=str=>str.replace(',','.').split(':').reduce((t,n)=>t*60+Number(n),0)
  const frames=framesFor(s)
  for (const block of text.replace(/\r/g,'').trim().split(/\n\s*\n/)) {
    const lines=block.split('\n')
    const ix=lines.findIndex(l=>l.includes('-->'))
    if(ix<0) continue
    const [start,end]=lines[ix].split('-->').map(v=>parse(v.trim().split(/\s/)[0]))
    const content=lines.slice(ix+1).join('\n').trim()
    if(!(start>=0 && end>start && content && content.length<=2000)) throw new Error('Check the subtitle times and caption lengths.')
    if(start>=s.duration) continue
    const first=frames.findIndex(f=>f.start+f.delay>start*1000)+1
    const last=frames.findLastIndex(f=>f.start<end*1000)+1
    if(first && last>=first) rows.push({first,last,text:content})
  }
  if(!rows.length) throw new Error('No subtitle cues within this animation.')
  return rows
}
export function subtitles(s) {
  const frames=framesFor(s)
  const stamp=t=>new Date(Math.round(t)).toISOString().slice(11,23)
  const lines=s.layers.filter(l=>l.kind==='text' && !l.hidden && l.text.trim() && l.first<=frames.length)
    .sort((a,b)=>a.first-b.first).map(l=>{
      const end=frames[Math.min(l.last || frames.length,frames.length)-1]
      return stamp(frames[l.first-1].start)+' --> '+stamp(end.start+end.delay)+'\n'+l.text.replaceAll('&','&amp;').replaceAll('<','&lt;')
    })
  return new Blob(['WEBVTT\n\n'+lines.join('\n\n')+'\n'],{type:'text/vtt'})
}
