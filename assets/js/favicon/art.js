export function square(image,size,{crop=false,background,scale=1}={}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0,0,size,size)
  }
  ctx.imageSmoothingQuality = 'high'
  const {width,height} = image
  const ratio = size*scale / (crop ? Math.min(width,height) : Math.max(width,height))
  const w = width*ratio, h = height*ratio
  ctx.drawImage(image,(size-w)/2,(size-h)/2,w,h)
  return canvas
}

// Safari pinned tabs use a single black path. Trace horizontal runs of the
// silhouette, or the contrasting foreground when the source has no cutout.
export function pinnedTab(image) {
  const size = 64
  const pixels = square(image,size).getContext('2d').getImageData(0,0,size,size).data
  const luminance = [], alpha = []
  let peak = 0
  for (let i=0; i<pixels.length; i+=4) {
    luminance.push((pixels[i]*3 + pixels[i+1]*6 + pixels[i+2])/10)
    alpha.push(pixels[i+3])
    peak = Math.max(peak,pixels[i+3])
  }
  if (!peak) throw new Error('This frame is transparent. Try the whole image or choose a different picture.')
  // Ignore transparent padding. A nearly filled bounding box (such as a
  // rounded app tile) needs its internal contrast, not a solid rectangle.
  const visible = i => alpha[i]>=peak/2
  let left=size, top=size, right=0, bottom=0, area=0, low=255, high=0
  for (let i=0; i<alpha.length; i++) {
    if (!visible(i)) continue
    const x = i%size, y = Math.floor(i/size)
    left = Math.min(left,x)
    right = Math.max(right,x)
    top = Math.min(top,y)
    bottom = Math.max(bottom,y)
    low = Math.min(low,luminance[i])
    high = Math.max(high,luminance[i])
    area++
  }
  const middle = (low+high)/2
  const silhouette = area < (right-left+1)*(bottom-top+1)*0.75 || high-low < 8
  let darkEdges = 0
  for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
    const i = y*size+x
    if (visible(i) && (x===left || x===right || y===top || y===bottom)) {
      darkEdges += luminance[i]<middle ? 1 : -1
    }
  }
  const ink = i => visible(i) && (silhouette || (luminance[i]>middle)===(darkEdges>0))
  let path = ''
  for (let y=0; y<size; y++) {
    for (let x=0; x<size;) {
      if (!ink(y*size+x)) { x++; continue }
      const start = x
      while (x<size && ink(y*size+x)) x++
      path += `M${start} ${y}H${x}v1H${start}Z`
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="#000" transform="scale(.25)" d="${path}"/></svg>`
}

// ICO directory with 32-bit, bottom-up BGRA bitmaps and 32-bit aligned AND masks.
export function ico(canvases) {
  const directory = new DataView(new ArrayBuffer(6+16*canvases.length))
  directory.setUint16(2,1,true)
  directory.setUint16(4,canvases.length,true)
  let offset = directory.byteLength
  const parts = [directory]
  for (const [i,canvas] of canvases.entries()) {
    const n = canvas.width
    const pixels = canvas.getContext('2d').getImageData(0,0,n,n).data
    const stride = Math.ceil(n/32)*4
    const mask = 40+pixels.length
    const bytes = new Uint8Array(mask+stride*n)
    const dib = new DataView(bytes.buffer)
    dib.setUint32(0,40,true)
    dib.setUint32(4,n,true)
    dib.setUint32(8,n*2,true)
    dib.setUint16(12,1,true)
    dib.setUint16(14,32,true)
    dib.setUint32(20,pixels.length,true)
    for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
      const src = 4*((n-1-y)*n+x), dest = 40+4*(y*n+x)
      bytes[dest] = pixels[src+2]
      bytes[dest+1] = pixels[src+1]
      bytes[dest+2] = pixels[src]
      bytes[dest+3] = pixels[src+3]
      if (!pixels[src+3]) bytes[mask+y*stride+(x>>3)] |= 128>>(x%8)
    }
    const pos = 6+16*i
    directory.setUint8(pos,n)
    directory.setUint8(pos+1,n)
    directory.setUint16(pos+4,1,true)
    directory.setUint16(pos+6,32,true)
    directory.setUint32(pos+8,bytes.length,true)
    directory.setUint32(pos+12,offset,true)
    offset += bytes.length
    parts.push(bytes)
  }
  const result = new Uint8Array(offset)
  offset = 0
  for (const part of parts) {
    result.set(new Uint8Array(part.buffer),offset)
    offset += part.byteLength
  }
  return result
}
