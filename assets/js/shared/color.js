export const rgb = hex=>hex.slice(1).match(/../g).map(pair=>parseInt(pair,16))

export function luminance(hex) {
  const [r,g,b] = rgb(hex).map(channel=>{
    const v = channel/255
    return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4
  })
  return .2126*r+.7152*g+.0722*b
}

export function contrast(a,b) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}
