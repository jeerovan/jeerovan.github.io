export function dimensions(w,h,scale) {
  const factor=Math.min(scale,16384/Math.max(w,h),Math.sqrt(16777216/(w*h)))
  return {width:Math.max(1,Math.floor(w*factor)),height:Math.max(1,Math.floor(h*factor))}
}

// Supply context from the neighboring tiles, then keep only each center.
export function tiles(w,h) {
  const out=[],size=160,pad=20
  for(let y=0;y<h;y+=size) for(let x=0;x<w;x+=size) {
    const width=Math.min(size,w-x),height=Math.min(size,h-y)
    out.push({x,y,width,height,left:Math.min(x,pad),top:Math.min(y,pad),
      right:Math.min(w-x-width,pad),bottom:Math.min(h-y-height,pad)})
  }
  return out
}
