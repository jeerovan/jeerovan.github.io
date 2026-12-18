// Estimate the light falling on the paper over a region several letters wide.
// Divide by that local background to preserve faint text under a shadow.
export function improveContrast(canvas) {
  const {width:w,height:h}=canvas
  const scale=24/Math.max(w,h)
  const small=Object.assign(document.createElement('canvas'),{
    width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))
  })
  const ctx=small.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(canvas,0,0,small.width,small.height)
  const output=canvas.getContext('2d',{willReadFrequently:true})
  const strip=document.createElement('canvas')
  strip.width=w
  strip.height=Math.min(128,h)
  const blur=strip.getContext('2d',{willReadFrequently:true})
  for(let y=0;y<h;y+=strip.height) {
    const rows=Math.min(strip.height,h-y)
    blur.drawImage(small,0,-y,w,h)
    const bg=blur.getImageData(0,0,w,rows).data
    const pixels=output.getImageData(0,y,w,rows)
    const data=pixels.data
    for(let i=0;i<data.length;i+=4) {
      const light=Math.max(160,bg[i]+2*bg[i+1]+bg[i+2])
      const value=320*(data[i]+2*data[i+1]+data[i+2])/light-38
      data[i]=data[i+1]=data[i+2]=value
    }
    output.putImageData(pixels,0,y)
  }
  strip.width=small.width=0
}
