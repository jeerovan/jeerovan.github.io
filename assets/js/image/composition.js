// History snapshots contain layer settings. Decoded sources stay in a separate map.
export function arrange(scene, sources) {
  const photos = scene.layers.filter(layer => layer.source)
  const count = photos.length
  if (!count) return
  const cols = Math.max(1,Math.min(count,scene.columns || Math.ceil(Math.sqrt(count * scene.width / scene.height))))
  const rows = Math.ceil(count / cols)
  const margin = Math.min(scene.margin,scene.width/3,scene.height/3)
  const gap = Math.min(scene.gap,(scene.width-2*margin)/cols,(scene.height-2*margin)/rows)
  photos.forEach((layer,i) => {
    const row = Math.floor(i / cols)
    const width = (scene.width-2*margin+gap) / Math.min(cols, count - row * cols)
    const height = (scene.height-2*margin+gap) / rows
    layer.x = Math.round(margin+(i % cols + .5)*width-gap/2)
    layer.y = Math.round(margin+(row+.5)*height-gap/2)
    layer.width = Math.max(1,Math.floor(width-gap))
    layer.ratio = layer.width/Math.max(1,Math.floor(height-gap))
  })
}

function box(ctx,layer,sources) {
  if (layer.source) {
    const image = sources.get(layer.source)
    return {width:layer.width,height:layer.width / (layer.ratio || image.width/image.height)}
  }
  ctx.font = layer.width + 'px "' + layer.font + '"'
  return {width:ctx.measureText(layer.text).width,height:layer.width * 1.2}
}

export function hit(scene,sources,canvas,x,y) {
  const ctx = canvas.getContext('2d')
  return scene.layers.findLast(layer => {
    const {width,height} = box(ctx,layer,sources)
    const angle = layer.angle * Math.PI / 180
    const dx = x - layer.x
    const dy = y - layer.y
    return Math.abs(dx*Math.cos(angle) + dy*Math.sin(angle)) <= width/2 &&
      Math.abs(dy*Math.cos(angle) - dx*Math.sin(angle)) <= height/2
  })
}

export function paint(canvas,scene,sources,preview = false) {
  const ratio = preview ? Math.min(1,1200 / Math.max(scene.width,scene.height)) : 1
  canvas.width = Math.max(1,Math.round(scene.width * ratio))
  canvas.height = Math.max(1,Math.round(scene.height * ratio))
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width/scene.width,canvas.height/scene.height)
  if (!scene.transparent) {
    ctx.fillStyle = scene.background
    ctx.fillRect(0,0,scene.width,scene.height)
  }
  ctx.imageSmoothingQuality = 'high'
  for (const layer of scene.layers) {
    ctx.save()
    ctx.translate(layer.x,layer.y)
    ctx.rotate(layer.angle * Math.PI/180)
    const {width,height} = box(ctx,layer,sources)
    if (layer.source) {
      const image = sources.get(layer.source)
      const scale = Math.max(width/image.width,height/image.height)*layer.zoom/100
      const w = width/scale, h = height/scale
      const x = (image.width-w)*layer.cropX/100
      const y = (image.height-h)*layer.cropY/100
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(-width/2,-height/2,width,height,Math.min(scene.radius,width/2,height/2))
      ctx.clip()
      ctx.filter = 'grayscale(' + layer.grayscale + '%) sepia(' + layer.sepia +
        '%) brightness(' + layer.brightness + '%) contrast(' + layer.contrast +
        '%) saturate(' + layer.saturation + '%) blur(' + layer.blur*ratio + 'px)'
      ctx.drawImage(image,x,y,w,h,-width/2,-height/2,width,height)
      ctx.filter = 'none'
      if (scene.border) {
        ctx.lineWidth = scene.border*2
        ctx.strokeStyle = scene.stroke
        ctx.stroke()
      }
      ctx.restore()
    } else {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = layer.color
      ctx.fillText(layer.text,0,0)
    }
    if (preview && layer.id === scene.active) {
      ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--focus')
      ctx.lineWidth = 5/ratio
      ctx.setLineDash([14/ratio,8/ratio])
      ctx.strokeRect(-width/2,-height/2,width,height)
    }
    ctx.restore()
  }
}
