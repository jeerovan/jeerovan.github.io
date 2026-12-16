import {outputName} from '../shared/rules.js'
import {bytes} from '../shared/controls.js'

const extensions = {'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp'}
export const formats = Object.keys(extensions)

export async function detect(file) {
  const data = new DataView(await file.slice(0, 16).arrayBuffer())
  const unsupported = new Error('Choose a still JPEG, PNG or WebP image.')
  if (data.byteLength < 12) throw unsupported
  if (data.getUint32(4) === 0x66747970) {
    const brand = String.fromCharCode(...new Uint8Array(data.buffer,8,4))
    if (!['heic','heix','mif1'].includes(brand)) throw unsupported
    const type = brand === 'mif1' ? 'image/heif' : 'image/heic'
    if (!window.ImageDecoder || !await ImageDecoder.isTypeSupported(type)) {
      throw new Error('This browser cannot verify still HEIC/HEIF files. Convert the photo to JPEG or PNG first.')
    }
    const reader = new ImageDecoder({data:await file.arrayBuffer(),type})
    try {
      await reader.tracks.ready
      if (reader.tracks.length !== 1 || reader.tracks.selectedTrack.frameCount !== 1) throw unsupported
    } finally { reader.close() }
    return type
  }
  if (data.getUint16(0) === 0xffd8 && data.getUint8(2) === 255) {
    // Multi-picture JPEG has an MPF directory in an APP2 segment.
    const header = new DataView(await file.slice(0, 1024 * 1024).arrayBuffer())
    let pos = 2
    while (pos + 8 <= header.byteLength) {
      const marker = header.getUint16(pos)
      if (marker === 0xffda) return 'image/jpeg'
      if (marker === 0xffe2 && header.getUint32(pos + 4) === 0x4d504600) throw unsupported
      const length = header.getUint16(pos + 2)
      if (length < 2) break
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

export async function decode(blob) {
  try {
    if (window.createImageBitmap) return await createImageBitmap(blob, {imageOrientation:'from-image'})
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    try {
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(img.src)
    }
  } catch {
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
  const {frame, type, fill, limit} = settings
  const canvas = globalThis.OffscreenCanvas?.prototype.convertToBlob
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
