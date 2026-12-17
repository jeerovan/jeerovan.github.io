import {scan} from './reader.js'
import {encode} from '../image/codec.js'
import {square} from '../favicon/art.js'

// Keep only a cropped grayscale bitmap. Never put original metadata or SVG
// markup from a selected file into the downloadable SVG.
export function grayscale(image,zoom=1,x=.5,y=.5) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const ctx = canvas.getContext('2d')
  const side = Math.min(image.width,image.height)/zoom
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,768,768)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image,(image.width-side)*x,(image.height-side)*y,side,side,0,0,768,768)
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height)
  const p = pixels.data
  for (let i=0;i<p.length;i+=4) {
    const gray = .299*p[i]+.587*p[i+1]+.114*p[i+2]
    p[i] = p[i+1] = p[i+2] = gray
  }
  ctx.putImageData(pixels,0,0)
  return canvas.toDataURL('image/png')
}

// Coordinates are in sixteenths of a module. The QR encoder marks the
// finder, alignment, format and timing patterns as reserved.
function mark(shape,x,y,r) {
  if (shape==='circle') return `M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 -${2*r} 0Z`
  if (shape==='round') return `M${x-r} ${y-r/2}q0 -${r/2} ${r/2} -${r/2}h${r}q${r/2} 0 ${r/2} ${r/2}v${r}q0 ${r/2} -${r/2} ${r/2}h-${r}q-${r/2} 0 -${r/2} -${r/2}Z`
  if (shape==='triangle') return `M${x} ${y-r}l${r} ${2*r}h-${2*r}Z`
  return `M${x-r} ${y-r}h${2*r}v${2*r}h-${2*r}Z`
}

function luminance(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(pair=>{
    const v = parseInt(pair,16)/255
    return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4
  })
  return .2126*r+.7152*g+.0722*b
}

function label(text,side,dark) {
  if (!text) return ''
  const clean = text.replace(/[\u0000-\u001f]/g,' ')
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.font = 'bold 100px Arial, sans-serif'
  const size = Math.min(side*.08,side*82/Math.max(1,ctx.measureText(clean).width))
  const escaped = clean.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  return `<text x="${side/2}" y="${side*1.052+size*.34}" font-family="Arial, sans-serif" font-weight="bold" font-size="${size}" text-anchor="middle" fill="${dark}">${escaped}</text>`
}

function artwork(modules,options,pass) {
  const {shape,photo,ink,logo,gradient,transparent,rounded,caption,frame,width} = options
  const n = modules.size
  const side = (n+8)*16
  const height = caption ? Math.ceil(side*1.13) : side
  const bg = transparent || photo ? '#ffffff' : options.background || '#ffffff'
  const dark = photo ? '#111111' : ink
  const end = photo ? null : gradient
  if ([dark,end].some(c=>c && (luminance(bg)+.05)/(luminance(c)+.05)<4.5)) {
    throw new Error('Low contrast. Choose darker ink or a lighter background.')
  }
  const color = end ? 'url(#ink)' : dark
  let underlay = '', corners = ''
  const marks = ['','']
  const radius = photo ? (shape==='triangle' ? 6 : 4)+pass : 8
  for (let row=0;row<n;row++) for (let col=0;col<n;col++) {
    const bit = modules.get(row,col)
    const x = (col+4)*16+8, y = (row+4)*16+8
    if (rounded && ((row<7 && (col<7 || col>=n-7)) || (row>=n-7 && col<7))) {
      if ((row===0 || row===n-7) && (col===0 || col===n-7)) {
        corners += `<g transform="translate(${x-8} ${y-8})" fill="${dark}">
          <rect x="8" y="8" width="96" height="96" rx="18" stroke="${dark}" stroke-width="16" fill="${photo ? bg : 'none'}"/>
          <rect x="32" y="32" width="48" height="48" rx="10"/></g>`
      }
      continue
    }
    if (!bit && !photo) continue
    if (photo && bit) underlay += mark('square',x,y,8)
    const reserved = modules.isReserved(row,col)
    marks[bit] += reserved ? mark('square',x,y,8) : mark(shape,x,y,radius)
    if (options.join && bit && !reserved && !photo) {
      if (col+1<n && modules.get(row,col+1) && !modules.isReserved(row,col+1)) marks[1] += `M${x} ${y-5}h16v10h-16Z`
      if (row+1<n && modules.get(row+1,col) && !modules.isReserved(row+1,col)) marks[1] += `M${x-5} ${y}h10v16h-10Z`
    }
  }
  const paths = marks.map((path,i)=>path ? `<path fill="${i ? color : bg}" d="${path}"/>` : '').join('')
  const image = photo ? `<path fill="${dark}" d="${underlay}"/>
    <image x="64" y="64" width="${n*16}" height="${n*16}" opacity="${[.83,.69,.52][pass]}" xlink:href="${photo}"/>` : ''
  const box = Math.floor(n*(.19-pass*.025))*16
  const pos = (side-box)/2
  const badge = logo ? `<rect x="${pos}" y="${pos}" width="${box}" height="${box}" rx="8" fill="${bg}"/>
    <image x="${pos+6}" y="${pos+6}" width="${box-12}" height="${box-12}" xlink:href="${logo}"/>` : ''
  // The frame is outside the four-module clear area on all sides.
  const pad = frame ? 16 : 0
  const w = width || side+pad*2, h = Math.round(w*(height+pad*2)/(side+pad*2))
  if (w < (n+8+pad/8)*3) throw new Error('Increase the export width to give each QR mark at least three pixels.')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${-pad} ${-pad} ${side+pad*2} ${height+pad*2}">
    ${end ? `<defs><linearGradient id="ink" x2="100%" y2="100%"><stop stop-color="${dark}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs>` : ''}
    <rect x="${-pad}" y="${-pad}" width="100%" height="100%" fill="${transparent ? 'none' : bg}"/>
    ${frame ? `<rect x="-10" y="-10" width="${side+20}" height="${height+20}" rx="28" fill="none" stroke-width="10" stroke="${dark}"/>` : ''}
    ${image}${paths}${corners}${badge}${label(caption,side,dark)}
  </svg>`
  return new Blob([svg],{type:'image/svg+xml'})
}

async function render(svg) {
  const url = URL.createObjectURL(svg)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    canvas.getContext('2d').drawImage(image,0,0)
    return canvas
  } finally { URL.revokeObjectURL(url) }
}

export const isPayment = text=>/^upi:\/\/pay(?:\?|$)/i.test(text.trim())

export async function generate(text,options,signal) {
  if (isPayment(text)) options = {shape:'square',ink:'#000000'}
  if (new TextEncoder().encode(text).length>1273) throw new Error('Text exceeds 1,273 bytes. Shorten it to fit a high-reliability QR code.')
  const {default:encoder} = await import('../../vendor/qrcode-1.5.4/encoder.mjs')
  signal.throwIfAborted()
  let code
  const payload = [{data:text,mode:'byte'}]
  const settings = {errorCorrectionLevel:'H'}
  try {
    code = encoder.create(payload,settings)
  } catch {
    throw new Error('This text is too long for a QR code. Shorten the message or use a link.')
  }
  // Extra cells leave room for detail in the grayscale design.
  let version = Math.max(code.version,options.photo ? 10 : options.logo ? 4 : 1)
  // Versions 7–13 have an alignment marker in the center.
  if (options.logo && version>=7 && version<=13) version = 14
  settings.version = version
  if (version!==code.version) code = encoder.create(payload,settings)
  for (let pass=0;pass<3;pass++) {
    signal.throwIfAborted()
    if (pass && !options.photo) code = encoder.create(payload,{...settings,maskPattern:(code.maskPattern+1)%8})
    const svg = artwork(code.modules,options,pass)
    const canvas = await render(svg)
    signal.throwIfAborted()
    if (await scan(canvas,signal)!==text) continue
    signal.throwIfAborted()
    // Typical phone previews provide less detail than the full artwork.
    if ((options.photo || options.logo || options.rounded || options.gradient) && code.modules.size<=73 &&
        await scan(square(canvas,320,{background:'#ffffff'}),signal)!==text) continue
    signal.throwIfAborted()
    const png = await encode(canvas,'image/png')
    signal.throwIfAborted()
    return {svg,png,canvas,pass}
  }
  throw new Error('This design did not scan reliably. Try another shape or a shorter message.')
}
