// Draw on top of the finished crop. Use the same layout units at every
// resolution, including the smaller sizes attempted during compression.
function paint(ctx,layer,prefix,width,height,glyph) {
  const start = layer[prefix]
  if (!layer[prefix+'Gradient']) return start
  const angle = layer[prefix+'Angle']*Math.PI/180
  const x = Math.cos(angle), y = Math.sin(angle)
  const radius = (Math.abs(x)*width+Math.abs(y)*height)/2
  // Project one continuous gradient onto each rotated glyph's local axes.
  const offset = glyph ? glyph.x*x+glyph.y*y : 0
  const local = angle-(glyph?.angle || 0)
  const u = Math.cos(local), v = Math.sin(local)
  const gradient = ctx.createLinearGradient((-radius-offset)*u,(-radius-offset)*v,(radius-offset)*u,(radius-offset)*v)
  gradient.addColorStop(0,start)
  gradient.addColorStop(1,layer[prefix+'End'])
  return gradient
}

const segmenter = Intl.Segmenter && new Intl.Segmenter(undefined,{granularity:'grapheme'})

function arcLayout(ctx,layer,size,lines,lineHeight,inset) {
  const direction = layer.curve==='up' ? 1 : -1
  const halfHeight = lines.length*lineHeight/2+inset
  const advances = new Map()
  const rows = lines.map((text,i)=>{
    // Keep accents, emoji sequences and combining characters together.
    const letters = segmenter ? Array.from(segmenter.segment(text),s=>s.segment) : Array.from(text)
    if (/^[^\p{L}]*[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(text)) letters.reverse()
    let length = 0
    for (const letter of letters) {
      if (!advances.has(letter)) advances.set(letter,ctx.measureText(letter).width)
      length += advances.get(letter)
    }
    return {letters,length,offset:direction*(i-(lines.length-1)/2)*lineHeight}
  })
  // Each line shares a center. Keep even the innermost line within a
  // semicircle and leave room for the background and letter height.
  const radiusFor = sweep=>Math.max(halfHeight+12,...rows.map(r=>r.offset+(r.length+2*inset)/sweep))
  const minimum = radiusFor(Math.PI)
  const auto = radiusFor(2*Math.PI/3)
  const radius = layer.arcRadius ? Math.max(layer.arcRadius*100,minimum) : auto
  const half = Math.max(...rows.map(r=>(r.length/2+inset)/(radius-r.offset)))
  const outer = radius+halfHeight, inner = radius-halfHeight
  const w = 2*outer*Math.sin(half), h = outer-inner*Math.cos(half)
  const cy = direction*(outer-h/2)
  const glyphs = []
  for (const {letters,length,offset} of rows) {
    const r = radius-offset
    const edge = half*r-inset
    let pen = layer.align==='left' ? -edge : layer.align==='right' ? edge-length : -length/2
    for (const text of letters) {
      const advance = advances.get(text)
      const a = (pen+advance/2)/r
      if (text.trim()) glyphs.push({text,x:r*Math.sin(a),y:cy-direction*r*Math.cos(a),angle:direction*a})
      pen += advance
    }
  }
  return {size,w,h,width:w*size/100,height:h*size/100,glyphs,arc:{direction,cy,half,inner,outer,auto,minimum}}
}

// A rounded ribbon follows the text. Mirror only the path for a downward
// arc, leaving the gradient and letterforms upright.
function ribbon(ctx,{direction,cy,half,inner,outer},corners) {
  const start = -Math.PI/2-half, end = -Math.PI/2+half
  const corner = Math.min(corners,(outer-inner)/2,inner*half)
  const point = (r,a)=>[r*Math.cos(a),r*Math.sin(a)]
  ctx.save()
  ctx.translate(0,cy)
  ctx.scale(1,direction)
  ctx.arc(0,0,outer,start+corner/outer,end-corner/outer)
  ctx.quadraticCurveTo(...point(outer,end),...point(outer-corner,end))
  ctx.lineTo(...point(inner+corner,end))
  ctx.quadraticCurveTo(...point(inner,end),...point(inner,end-corner/inner))
  ctx.arc(0,0,inner,end-corner/inner,start+corner/inner,true)
  ctx.quadraticCurveTo(...point(inner,start),...point(inner+corner,start))
  ctx.lineTo(...point(outer-corner,start))
  ctx.quadraticCurveTo(...point(outer,start),...point(outer,start+corner/outer))
  ctx.closePath()
  ctx.restore()
}

export function textLayout(ctx,layer,size) {
  ctx.font = `${layer.italic?'italic ':''}${layer.weight} 100px ${layer.font}`
  ctx.textAlign = layer.align
  ctx.textBaseline = 'middle'
  if (layer.tracking && 'letterSpacing' in ctx) ctx.letterSpacing=layer.tracking+'px'
  const lines = layer.text.split('\n')
  const lineHeight = layer.leading || 120
  const inset = layer.background ? layer.padding : 0
  if (layer.curve!=='straight' && layer.text.trim()) return arcLayout(ctx,layer,size,lines,lineHeight,inset)
  const span = Math.max(1,...lines.map(text=>ctx.measureText(text).width))
  const block = lines.length*lineHeight
  const w = span+2*inset, h = block+2*inset
  return {lines,span,block,lineHeight,w,h,width:w*size/100,height:h*size/100,size}
}

// The caller sets the origin and rotation. Layout is measured at 100px
// so a scaled preview keeps the same line metrics as the final bitmap.
export function paintText(ctx,layer,layout,ratio=1) {
  const {lines,span,block,lineHeight,w,h,size} = layout
  const scale = size*ratio/100
  ctx.save()
  ctx.scale(size/100,size/100)
  if (layer.background) {
    ctx.globalAlpha = layer.opacity*layer.bgOpacity/10000
    ctx.fillStyle = paint(ctx,layer,'bg',w,h)
    ctx.beginPath()
    if (layout.arc) ribbon(ctx,layout.arc,layer.radius)
    else if (ctx.roundRect) ctx.roundRect(-w/2,-h/2,w,h,layer.radius)
    else ctx.rect(-w/2,-h/2,w,h)
    ctx.fill()
  }
  ctx.globalAlpha = layer.opacity/100
  ctx.strokeStyle = layer.outlineColor
  ctx.lineWidth = layer.outlineWidth*2
  ctx.lineJoin = 'round'
  function write(text,start,baseline) {
    if (layer.shadow) {
      // Canvas shadows ignore the current transform.
      ctx.shadowColor = layer.shadowColor
      ctx.shadowBlur = Math.min(256,scale*layer.blur)
      ctx.shadowOffsetX = scale*layer.shadowX
      ctx.shadowOffsetY = scale*layer.shadowY
    }
    if (layer.outline) {
      ctx.strokeText(text,start,baseline)
      ctx.shadowColor = 'transparent'
    }
    ctx.fillText(text,start,baseline)
  }
  if (layout.arc) {
    ctx.textAlign = 'center'
    for (const glyph of layout.glyphs) {
      ctx.save()
      ctx.translate(glyph.x,glyph.y)
      ctx.rotate(glyph.angle)
      ctx.fillStyle = paint(ctx,layer,'color',w,h,glyph)
      write(glyph.text,0,0)
      ctx.restore()
    }
  } else {
    ctx.fillStyle = paint(ctx,layer,'color',span,block)
    const start = layer.align==='left' ? -span/2 : layer.align==='right' ? span/2 : 0
    for (const [i,text] of lines.entries()) write(text,start,(i-(lines.length-1)/2)*lineHeight)
  }
  ctx.restore()
}

export function drawText(canvas,layers) {
  const ctx = canvas.getContext('2d')
  return layers.map(layer=>{
    if (!layer.text.trim()) return null
    const x = canvas.width*layer.x/100, y = canvas.height*layer.y/100
    const angle = layer.angle*Math.PI/180
    ctx.save()
    try {
      ctx.setTransform(1,0,0,1,x,y)
      ctx.rotate(angle)
      const layout = textLayout(ctx,layer,layer.size*Math.min(canvas.width,canvas.height))
      paintText(ctx,layer,layout)
      return {x,y,angle,w:layout.width,h:layout.height,arc:layout.arc}
    } finally { ctx.restore() }
  })
}

export function pickText(boxes,x,y,margin) {
  return boxes.findLastIndex(box=>{
    if (!box) return false
    const dx = x-box.x, dy = y-box.y
    const cos = Math.cos(box.angle), sin = Math.sin(box.angle)
    return Math.abs(dx*cos+dy*sin)<=box.w/2+margin && Math.abs(dy*cos-dx*sin)<=box.h/2+margin
  })
}
