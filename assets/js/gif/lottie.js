import {crc32} from '../favicon/zip.js'
import {fitOverlay,snapshot} from './animation.js'

const invalid=()=>new Error('Unsupported Lottie data. Try a self-contained vector animation or export an animated GIF.')
const decoder=new TextDecoder()
const maxBytes=4000000

// Read only the manifest and requested animation. Never extract files to disk.
async function unpack(file) {
  const bytes=new Uint8Array(await file.arrayBuffer())
  const view=new DataView(bytes.buffer)
  const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true)
  let end=bytes.length-22
  while(end>=0 && end>bytes.length-65558 && u32(end)!==0x06054b50) end--
  if (end<0 || u32(end)!==0x06054b50 || u16(end+10)>256) throw invalid()
  const entries=new Map()
  let pos=u32(end+16)
  for(let n=0;n<u16(end+10);n++) {
    if (u32(pos)!==0x02014b50) throw invalid()
    const name=decoder.decode(bytes.subarray(pos+46,pos+46+u16(pos+28)))
    entries.set(name,pos)
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32)
  }
  async function json(name) {
    const i=entries.get(name)
    if (i===undefined || u16(i+8)&1 || u32(i+24)>maxBytes) throw invalid()
    const offset=u32(i+42)
    if (u32(offset)!==0x04034b50) throw invalid()
    const start=offset+30+u16(offset+26)+u16(offset+28)
    let data=bytes.subarray(start,start+u32(i+20))
    if (u16(i+10)===8) {
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      data=new Uint8Array(u32(i+24))
      let used=0
      try {
        while(true) {
          const {value,done}=await stream.read()
          if (done) break
          data.set(value,used)
          used+=value.length
        }
        if (used!==data.length) throw invalid()
      } finally { await stream.cancel() }
    } else if (u16(i+10)!==0) throw invalid()
    if (data.length!==u32(i+24) || crc32(data)!==u32(i+16)) throw invalid()
    return JSON.parse(decoder.decode(data))
  }
  if (!entries.has('manifest.json')) throw new Error('This ZIP is not a dotLottie template. Try a .lottie file or Lottie JSON.')
  const manifest=await json('manifest.json')
  if (manifest.animations?.length!==1) throw new Error('Choose a dotLottie package with a single animation.')
  const id=manifest.animations[0].id
  return json((entries.has('a/'+id+'.json') ? 'a/' : 'animations/')+id+'.json')
}

function inspect(data) {
  const {ip,op,fr,w,h}=data
  if (!Array.isArray(data.layers) || ![ip,op,fr,w,h].every(Number.isFinite) ||
      fr<=0 || op<=ip || w<=0 || h<=0 || data.segments || data.slots) throw invalid()
  if ((op-ip)/fr>30) throw new Error('Use a Lottie animation up to 30 seconds long.')
  const assets=new Map()
  for (const asset of data.assets || []) {
    if (!Array.isArray(asset.layers) || asset.p || asset.u || asset.t) throw new Error('Linked images, audio and video are unsupported in Lottie templates. Export a GIF instead.')
    assets.set(asset.id,asset.layers)
  }
  let count=0
  function check(layers,depth=0) {
    if (!layers || depth>15) throw invalid()
    const parents=new Map(layers.map(l=>[l.ind,l.parent]))
    for (const l of layers) {
      if (++count>500 || ![0,1,3,4,5].includes(l.ty) || l.ef?.length || l.ddd) throw invalid()
      let parent=l.parent
      for(let i=0;parent!==undefined;i++) {
        if (i>50) throw invalid()
        parent=parents.get(parent)
      }
      if (l.ty===0) check(assets.get(l.refId),depth+1)
    }
  }
  check(data.layers)
  const controls=[]
  function walk(v,depth=0) {
    if (!v || typeof v!=='object') return
    if (depth>64 || Object.hasOwn(v,'__proto__') || Object.hasOwn(v,'constructor') ||
        v.fPath || v.segments || v.__complete || typeof v.x==='string' || v.ty==='rp') throw invalid()
    if (v.ty===5 && !data.chars?.length && v.t?.d?.k?.length===1 && typeof v.t.d.k[0].s.t==='string') {
      const doc=v.t.d.k[0].s
      controls.push({type:'text',value:doc.t,set:value=>{doc.t=value}})
    }
    if (['fl','st'].includes(v.ty) && !v.c?.a && Array.isArray(v.c?.k) && v.c.k.slice(0,3).every(Number.isFinite) && v.c.k.length>=3) {
      const color=v.c.k
      const value='#'+color.slice(0,3).map(c=>Math.round(Math.min(1,Math.max(0,c))*255).toString(16).padStart(2,'0')).join('')
      controls.push({type:'color',value,set:hex=>color.splice(0,3,...hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255))})
    }
    for (const child of Object.values(v)) walk(child,depth+1)
  }
  walk(data)
  return controls.slice(0,24)
}

// The light canvas player draws exported glyph outlines. For plain text
// without outlines, render a local bitmap and retain its layer transforms.
function prepareText(data) {
  if (data.chars?.length) return
  data.assets ||= []
  const groups=[data.layers,...data.assets.map(a=>a.layers)]
  let pixels=0
  for (const layers of groups) for (const l of layers) {
    if (l.ty!==5) continue
    const doc=l.t?.d?.k?.[0]?.s
    if (!doc || l.t.d.k.length!==1 || l.t.a?.length || l.t.p?.m || l.ks.a?.a || l.masksProperties?.length ||
        doc.sz || !doc.fc || !Number.isFinite(doc.s) || doc.s<=0 || doc.s>1000 || doc.t.length>2000) {
      throw new Error('Animated or path-based Lottie text needs embedded glyphs. Try exporting a GIF.')
    }
    const font=data.fonts?.list?.find(f=>f.fName===doc.f)
    const family=String(font?.fFamily || 'Arial').replace(/[^a-z0-9 -]/gi,'')
    const css=(/italic/i.test(font?.fStyle) ? 'italic ' : '')+(/bold/i.test(font?.fStyle) ? 'bold ' : '')+
      doc.s+'px "'+family+'", sans-serif'
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d')
    ctx.font=css
    const lines=doc.t.split(/\r\n?|\n/)
    const lineHeight=doc.lh || doc.s*1.2
    const width=Math.ceil(Math.max(...lines.map(t=>ctx.measureText(t).width))+doc.s)
    const height=Math.ceil(doc.s*2+(lines.length-1)*lineHeight)
    pixels+=width*height
    if (width>4096 || height>4096 || height<=0 || pixels>8000000) throw invalid()
    canvas.width=width
    canvas.height=height
    const x=doc.j===2 ? width/2 : doc.j===1 ? width-doc.s/2 : doc.s/2
    ctx.font=css
    ctx.textAlign=doc.j===2 ? 'center' : doc.j===1 ? 'right' : 'left'
    ctx.fillStyle='rgb('+doc.fc.slice(0,3).map(c=>Math.round(255*c)).join(',')+')'
    lines.forEach((t,i)=>ctx.fillText(t,x,doc.s+i*lineHeight))
    const [ax,ay]=l.ks.a?.k || [0,0]
    l.ks.a={a:0,k:[ax+x,ay+doc.s,0]}
    l.refId='jeerovan-message-'+data.assets.length
    l.ty=2
    data.assets.push({id:l.refId,w:width,h:height,e:1,p:canvas.toDataURL()})
  }
}

export async function lottieTemplate(file,zipped,signal) {
  if (file.size>(zipped ? 16000000 : maxBytes)) throw invalid()
  const data=zipped ? await unpack(file) : JSON.parse(await file.text())
  const controls=inspect(data)
  const duration=(data.op-data.ip)/data.fr
  const count=Math.min(240,Math.ceil(duration*Math.min(data.fr,15)))
  const size=fitOverlay(data.w,data.h,count)
  const {default:player}=await import('../../vendor/lottie-web-5.13.0/lottie_light_canvas.min.js')
  signal.throwIfAborted()
  async function render() {
    const animationData=structuredClone(data)
    prepareText(animationData)
    const host=document.createElement('div')
    Object.assign(host.style,{position:'fixed',visibility:'hidden',width:size.width+'px',height:size.height+'px',left:'0',top:'0'})
    document.body.append(host)
    let animation,timeout
    try {
      animation=player.loadAnimation({container:host,renderer:'canvas',loop:false,autoplay:false,
        animationData,rendererSettings:{dpr:1,clearCanvas:true}})
      let failed=false
      animation.addEventListener('error',()=>{failed=true})
      await new Promise((resolve,reject)=>{
        timeout=setTimeout(()=>reject(invalid()),5000)
        animation.addEventListener('DOMLoaded',resolve)
        animation.addEventListener('data_failed',()=>reject(invalid()))
      })
      const frames=[]
      for (let i=0;i<count;i++) {
        if (i%12===0) await new Promise(resolve=>setTimeout(resolve,0))
        signal.throwIfAborted()
        animation.goToAndStop(i*(data.op-data.ip)/count,true)
        if (failed) throw invalid()
        frames.push(snapshot(host.querySelector('canvas'),size,1000*duration/count))
      }
      return frames
    } finally {
      clearTimeout(timeout)
      animation?.destroy()
      host.remove()
    }
  }
  return {controls,render}
}
