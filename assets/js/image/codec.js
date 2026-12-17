import {outputName} from '../shared/rules.js'
import {bytes} from '../shared/controls.js'
import {inspectHeif,decodeHeif} from './heif.js'

const heifTypes = new WeakMap()

const extensions = {'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp'}
export const formats = Object.keys(extensions)
export const imageAccept = [...formats,'image/heic','image/heif','.heic','.heif'].join(',')
export const artworkAccept = imageAccept+',image/svg+xml,.svg'

// SVGs are decoded only as images. Never insert or distribute the source markup.
export async function decodeArtwork(file,signal) {
  const svg = file.type==='image/svg+xml' || /\.svg$/i.test(file.name)
  if (!svg) await detect(file)
  signal.throwIfAborted()
  return decode(svg ? file.slice(0,file.size,'image/svg+xml') : file,signal)
}

// iPhone Photos can deliver one still as a JPEG plus an HDR gain map.
// Read the MPF index so only the linked auxiliary JPEG can identify itself as a gain map.
async function hasAppleGainMap(file,header,start,end) {
  if (end-start < 8) return false
  const index = new DataView(header.buffer,start,end-start)
  const little = index.getUint16(0) === 0x4949
  const u16 = pos => index.getUint16(pos,little)
  const u32 = pos => index.getUint32(pos,little)
  if ((!little && u16(0) !== 0x4d4d) || u16(2) !== 42) return false
  const directory = u32(4)
  if (directory < 8 || directory+2 > index.byteLength) return false
  const count = u16(directory)
  if (directory+2+12*count > index.byteLength) return false
  let images, entries
  for (let i=0, pos=directory+2; i<count; i++, pos+=12) {
    if (u16(pos) === 0xb001) images = u32(pos+8)
    if (u16(pos) === 0xb002 && u32(pos+4) === 32) entries = u32(pos+8)
  }
  // Two 16-byte MP entries. Secondary offsets are relative to the TIFF header.
  if (images !== 2 || !entries || entries+32 > index.byteLength) return false
  const size = u32(entries+20)
  const offset = start+u32(entries+24)
  if (offset < end || size < 4 || offset+size > file.size) return false
  const aux = new DataView(await file.slice(offset,offset+Math.min(size,256*1024)).arrayBuffer())
  if (aux.byteLength < 2 || aux.getUint16(0) !== 0xffd8) return false
  for (let pos=2; pos+4 <= aux.byteLength;) {
    const marker = aux.getUint16(pos)
    const length = aux.getUint16(pos+2)
    if (marker === 0xffda || length < 2 || pos+2+length > aux.byteLength) break
    if (marker === 0xffe1) {
      const metadata = new TextDecoder().decode(new Uint8Array(aux.buffer,pos+4,length-2))
      if (metadata.startsWith('http://ns.adobe.com/xap/1.0/\0') &&
          metadata.includes('urn:com:apple:photo:2020:aux:hdrgainmap')) return true
    }
    pos += 2+length
  }
  return false
}

export async function detect(file) {
  if (heifTypes.has(file)) return heifTypes.get(file)
  const data = new DataView(await file.slice(0, 16).arrayBuffer())
  const unsupported = new Error('Choose a still JPEG, PNG, WebP or HEIC image.')
  if (data.byteLength < 12) throw unsupported
  if (data.getUint32(4) === 0x66747970) {
    const type = inspectHeif(await file.arrayBuffer())
    heifTypes.set(file,type)
    return type
  }
  if (data.getUint16(0) === 0xffd8 && data.getUint8(2) === 255) {
    const header = new DataView(await file.slice(0, 1024 * 1024).arrayBuffer())
    let pos = 2
    while (pos + 8 <= header.byteLength) {
      const marker = header.getUint16(pos)
      if (marker === 0xffda) return 'image/jpeg'
      const length = header.getUint16(pos + 2)
      if (length < 2 || pos+2+length > header.byteLength) break
      if (marker === 0xffe2 && length >= 6 && header.getUint32(pos + 4) === 0x4d504600) {
        if (!await hasAppleGainMap(file,header,pos+8,pos+2+length)) {
          throw new Error('This JPEG contains multiple images or an unreadable photo index. Choose a single photo.')
        }
      }
      pos += length + 2
    }
    throw unsupported
  }
  const png = data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a
  if (!png && !(data.getUint32(0) === 0x52494646 && data.getUint32(8) === 0x57454250)) throw unsupported
  // acTL precedes the first IDAT. Check WebP extended header and animation chunks.
  for (let pos = png ? 8 : 12, count = 0; pos + 8 <= file.size && count < 1024; count++) {
    const chunk = new DataView(await file.slice(pos, pos + 9).arrayBuffer())
    const type = chunk.getUint32(png ? 4 : 0)
    const size = chunk.getUint32(png ? 0 : 4, !png)
    pos += size + (png ? 12 : 8 + size % 2)
    if (pos > file.size || type === 0x6163544c || type === 0x414e494d ||
        type === 0x414e4d46 || (type === 0x56503858 && (chunk.getUint8(8) & 2))) throw unsupported
    if (png && type === 0x49444154) return 'image/png'
    if (!png && (type === 0x56503820 || type === 0x5650384c)) return 'image/webp'
  }
  throw unsupported
}

async function imageElement(blob) {
  const img = new Image()
  img.src = URL.createObjectURL(blob)
  try {
    await img.decode()
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('Invalid image dimensions')
    return img
  } finally {
    URL.revokeObjectURL(img.src)
  }
}

export async function decode(blob,signal) {
  const heif = heifTypes.get(blob)
  if (heif) {
    // Safari can load an HEIC in an image element without WebCodecs support.
    // The picker can also leave the MIME type blank.
    const typed = blob.type===heif ? blob : blob.slice(0,blob.size,heif)
    try { return await imageElement(typed) } catch { /* Try the bitmap API next. */ }
    blob=typed
  }
  signal?.throwIfAborted()
  if (window.createImageBitmap) {
    try { return await createImageBitmap(blob,{imageOrientation:'from-image'}) } catch { /* Use the fallback below. */ }
  }
  if (heif) return decodeHeif(blob,signal)
  try { return await imageElement(blob) } catch {
    throw new Error('Cannot decode this file. Try another still image.')
  }
}

export function hasAlpha(image) {
  const strip = document.createElement('canvas')
  strip.width = Math.min(4096,image.width)
  strip.height = 128
  const ctx = strip.getContext('2d', {willReadFrequently:true})
  try {
    for (let y = 0; y < image.height; y += strip.height) {
      const h = Math.min(strip.height, image.height - y)
      for (let x = 0; x < image.width; x += strip.width) {
        const w = Math.min(strip.width, image.width - x)
        ctx.clearRect(0, 0, w, h)
        ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
        const pixels = ctx.getImageData(0, 0, w, h).data
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 255) return true
      }
    }
    return false
  } finally {
    strip.width = 0
  }
}

const maxSide = 16384
const maxPixels = 16777216

// Use a safe starting frame, retaining the original for all later edits.
export function initialSize({width, height}) {
  const ratio = Math.min(1, maxSide / Math.max(width, height), Math.sqrt(maxPixels / (width * height)))
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio))
  }
}

export function geometry(source, options) {
  const {turns, pad, edge} = options
  const w = turns % 2 ? source.height : source.width
  const h = turns % 2 ? source.width : source.height
  const ratio = edge ? Math.min(1, edge / Math.max(w,h)) : 1
  let width = edge ? Math.max(1, Math.round(w * ratio)) : options.width
  let height = edge ? Math.max(1, Math.round(h * ratio)) : options.height
  // Rounding the shorter side can put an otherwise valid long edge just over the cap.
  if (edge && width * height > maxPixels) {
    width = Math.max(1,Math.floor(w*ratio))
    height = Math.max(1,Math.floor(h*ratio))
  }
  if (![width,height].every(n => Number.isInteger(n) && n > 0 && n <= maxSide) ||
      width * height > maxPixels) throw new Error('Use positive dimensions up to 16 megapixels and 16,384 pixels per side.')
  const scale = (pad ? Math.min : Math.max)(width/w, height/h) * (pad ? 1 : options.zoom || 1)
  const travelX = Math.abs(w*scale-width)/2
  const travelY = Math.abs(h*scale-height)/2
  const dx = travelX * (options.x || 0)/100
  const dy = travelY * (options.y || 0)/100
  return {width, height, scale, turns, pad, w, h, travelX, travelY, dx, dy}
}

export function draw(canvas, image, frame, fill, preview = false) {
  const {width, height, turns, scale} = frame
  const ratio = preview ? Math.min(1, 1400 / Math.max(width,height)) : 1
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width / width, canvas.height / height)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, width, height)
  }
  ctx.translate(width / 2 + (frame.dx || 0), height / 2 + (frame.dy || 0))
  ctx.rotate(turns * Math.PI / 2)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, -image.width * scale / 2, -image.height * scale / 2,
    image.width * scale, image.height * scale)
}

export function encode(canvas, type, quality) {
  if (canvas.convertToBlob) return canvas.convertToBlob({type,quality}).then(blob=>{
    if (blob.type!==type) throw new Error('Unsupported encoder. Choose JPEG or PNG.')
    return blob
  })
  return new Promise((resolve,reject) => canvas.toBlob(blob => {
    if (!blob || blob.type !== type) reject(new Error('This encoder is unavailable. Try PNG or JPEG.'))
    else resolve(blob)
  }, type, quality))
}

export async function fit(canvas, type, floor, limit, signal, progress) {
  let smallest = Infinity
  let best
  // Descend in steps of ten, then refine within the first passing interval.
  let previous = 101
  for (let quality = 100; ; quality = Math.max(floor, quality - 10)) {
    signal.throwIfAborted()
    progress(quality)
    const blob = await encode(canvas,type,quality/100)
    signal.throwIfAborted()
    smallest = Math.min(smallest,blob.size)
    if (blob.size <= limit) {
      best = {blob,quality}
      for (let q = previous - 1; q > quality; q--) {
        signal.throwIfAborted()
        progress(q)
        const refined = await encode(canvas,type,q/100)
        signal.throwIfAborted()
        if (refined.size <= limit) return {blob:refined,quality:q}
      }
      return best
    }
    if (type === 'image/png' || quality === floor) break
    previous = quality
  }
  throw Object.assign(new Error('Smallest tested file was ' + bytes(smallest) +
    '. Raise the limit, change format or reduce dimensions.'),{smallest})
}

// Repaint from the original at each permitted size. Keep the requested crop.
export async function fitImage(image, settings, floor, allowSmaller, signal, progress) {
  const {frame, type, fill, limit, paint} = settings
  // Use the document font set for user-supplied fonts in text overlays.
  const canvas = !paint && globalThis.OffscreenCanvas?.prototype.convertToBlob
    ? new OffscreenCanvas(1,1) : document.createElement('canvas')
  let failure
  try {
    for (const ratio of allowSmaller ? [1,.9,.8,.7,.6,.5] : [1]) {
      signal.throwIfAborted()
      const width = Math.max(1, Math.round(frame.width*ratio))
      const height = Math.max(1, Math.round(frame.height*ratio))
      const scale = (frame.pad ? Math.min : Math.max)(width/frame.width,height/frame.height)
      const target = {...frame,width,height,scale:frame.scale*scale,dx:frame.dx*scale,dy:frame.dy*scale}
      draw(canvas,image,target,fill)
      paint?.(canvas)
      try {
        const candidate = await fit(canvas,type,floor,limit,signal,q=>progress(q,target))
        return {...candidate,frame:target}
      } catch (error) {
        if (!error.smallest) throw error
        if (!failure || error.smallest < failure.smallest) failure = error
      }
    }
    throw failure
  } finally { canvas.width = 0 }
}

export async function verifyImage(draft, signal, source, candidate, type, frame, limit) {
  const {blob} = candidate
  const name = outputName(source.name, extensions[type])
  const actual = await detect(blob)
  const image = await decode(blob)
  try {
    draft.verify(signal,blob,name,{
      format:actual === type && blob.type === type && name.endsWith('.' + extensions[actual]),
      dimensions:image.width === frame.width && image.height === frame.height,
      size:blob.size <= limit
    })
    return image
  } catch (error) {
    image.close?.()
    throw error
  }
}
