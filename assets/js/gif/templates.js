import {readProject} from './project.js'
import {makeLayer} from './art.js'
import {photoFrame} from './media.js'
import {readGif} from './import.js'
import {animatedImage,videoFrames} from './animation.js'

const unsupported=()=>new Error('This file cannot be imported. Try a Jeerovan template, image, GIF, Lottie animation or playable video.')
const decoder=new TextDecoder()

export async function sniff(file) {
  const head=new Uint8Array(await file.slice(0,8192).arrayBuffer())
  if (head.length<8) throw unsupported()
  const view=new DataView(head.buffer)
  const word=view.getUint32(0)
  // The length occupies four bytes, which may not decode to four characters.
  if (word<=4000000 && decoder.decode(head.subarray(4,32)).startsWith('{"format":"Jeerovan ')) return 'Jeerovan'
  const prefix=decoder.decode(head)
  if (word===0x504b0304) return 'dotLottie'
  if (prefix.trimStart().startsWith('{')) return 'Lottie JSON'
  if (/^GIF8[79]a/.test(prefix)) return 'GIF'
  if (word===0x89504e47) {
    // The animation control chunk precedes the first image data.
    for(let pos=8,n=0;pos+8<=file.size && n<1024;n++) {
      const v=new DataView(await file.slice(pos,pos+8).arrayBuffer())
      if (v.getUint32(4)===0x6163544c) return 'APNG'
      if (v.getUint32(4)===0x49444154) return 'PNG'
      pos+=12+v.getUint32(0)
    }
    throw unsupported()
  }
  if (word===0x52494646 && head.length>=21 && view.getUint32(8)===0x57454250) return head[20]&2 && view.getUint32(12)===0x56503858 ? 'Animated WebP' : 'WebP'
  if (view.getUint16(0)===0xffd8) return 'JPEG'
  if (word===0x1a45dfa3) return 'WebM'
  if (view.getUint32(4)===0x66747970) {
    const brand=decoder.decode(head.slice(8,12))
    if (/^(hei.|mif1|msf1)/.test(brand)) return 'HEIC'
    return brand==='qt  ' ? 'QuickTime' : 'MP4'
  }
  if (prefix.trimStart().startsWith('<')) return 'SVG'
  throw unsupported()
}

export async function svgFile(file) {
  if (file.size>4000000) throw unsupported()
  const source=await file.text()
  // Only use the browser's image decoder. No imported markup enters the DOM.
  if (!/<svg[\s>]/i.test(source) || /<!doctype|<!entity|<\s*(?:[\w.-]+:)?(?:script|style|foreignObject|image|animate\w*|set|iframe)\b|\bon\w+\s*=|\bhref\s*=\s*["'](?!#)|url\(\s*(?!#)|@import/i.test(source)) {
    throw new Error('Use a static SVG without scripts, embedded media or linked styles. You can also export a PNG.')
  }
  return new File([file],'image.svg',{type:'image/svg+xml'})
}

export function mediaTemplate(name,format,frames) {
  if (!frames.length) throw unsupported()
  const {width,height}=frames[0].canvas
  const duration=frames.reduce((total,f)=>total+f.delay,0)
  const animated=frames.length>1
  const image=animated ? {frames,width,height,duration} : frames[0].canvas
  const aspect=height/width
  const layer=makeLayer('image',{asset:0,name,aspect,size:1/Math.min(1,aspect)})
  return {format,layers:[layer],assets:new Map([[0,image]]),width,height,animated,media:true,
    count:animated ? frames.length : 1,duration:animated ? duration : 3000}
}

export async function inspectTemplate(file,signal,progress) {
  const format=await sniff(file)
  signal.throwIfAborted()
  if (format==='Jeerovan') return readProject(file,signal,true)
  if (format==='Lottie JSON' || format==='dotLottie') {
    const {lottieTemplate}=await import('./lottie.js')
    const {controls,render}=await lottieTemplate(file,format==='dotLottie',signal)
    const build=async()=>mediaTemplate(file.name,format,await render())
    return {...await build(),controls,build}
  }
  if (file.size>64000000 && !['MP4','QuickTime','WebM'].includes(format)) throw new Error('Use an overlay under 64 MB.')
  let frames
  if (format==='GIF') frames=(await readGif(file,signal,progress)).frames
  else if (format==='APNG' || format==='Animated WebP') frames=await animatedImage(file,format==='APNG',signal)
  else if (['MP4','QuickTime','WebM'].includes(format)) {
    const type={'MP4':'video/mp4',QuickTime:'video/quicktime',WebM:'video/webm'}[format]
    frames=await videoFrames(file.slice(0,file.size,type),signal,progress)
  } else {
    const typed=format==='SVG' ? await svgFile(file) : new File([file],'image.'+format,{type:'image/'+format.toLowerCase()})
    frames=[await photoFrame(typed,signal)]
  }
  return mediaTemplate(file.name,format,frames)
}
