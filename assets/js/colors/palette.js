import {rgb} from '../shared/color.js'

export const hex = channels=>'#'+Array.from(channels,v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase()

export function normalize(value) {
  const s = value.trim().replace(/^#/,'')
  if (/^([a-f0-9]{3}|[a-f0-9]{6})$/i.test(s)) return (s.length===3 ? '#'+s.replace(/./g,'$&$&') : '#'+s).toUpperCase()
}

function hsl(color) {
  const [r,g,b] = rgb(color).map(v=>v/255)
  const high = Math.max(r,g,b), low = Math.min(r,g,b)
  const d = high-low, l = (high+low)/2
  if (!d) return [0,0,l]
  const h = high===r ? (g-b)/d : high===g ? 2+(b-r)/d : 4+(r-g)/d
  return [(h*60+360)%360,d/(1-Math.abs(2*l-1)),l]
}

export function fromHsl(h,s,l) {
  const a = s*Math.min(l,1-l)
  return hex([0,8,4].map(n=>{
    const k = (n+h/30+12)%12
    return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))
  }))
}

export function formats(color) {
  const channels = rgb(color)
  const [h,s,l] = hsl(color)
  const max = Math.max(...channels)
  const cmyk = channels.map(v=>max ? 1-v/max : 0).concat(1-max/255)
  const percent = v=>Math.round(100*v)+'%'
  return {
    RGB:'rgb('+channels.join(', ')+')',
    HSL:'hsl('+[Math.round(h)%360,percent(s),percent(l)].join(', ')+')',
    CMYK:cmyk.map(percent).join(' ')
  }
}

export function generate(color,mode) {
  const [h,s,l] = hsl(color)
  const shift = degrees=>fromHsl(h+degrees,s,l)
  const shade = light=>fromHsl(h,s,light)
  if (mode==='tones' || !s) return [.15,.32,.5,.68,.85].map(shade)
  if (mode==='analogous') return [-60,-30,0,30,60].map(shift)
  if (mode==='triadic') return [color,shift(120),shift(240)]
  const other = shift(180)
  const light = l>.6 ? l*.55 : l+(1-l)*.55
  return [color,shade(light),fromHsl(h+180,s,light),other]
}

// Count nearby colors together, then choose distinct, frequent groups.
// The input is a small nearest-neighbor sample, regardless of photo size.
export function dominant(data) {
  const groups = new Map()
  for (let i=0;i<data.length;i+=4) {
    const r=data[i], g=data[i+1], b=data[i+2]
    const key = (r>>4)*256+(g>>4)*16+(b>>4)
    let bin = groups.get(key)
    if (!bin) {
      bin = {sum:[0,0,0],count:0}
      groups.set(key,bin)
    }
    bin.sum[0]+=r
    bin.sum[1]+=g
    bin.sum[2]+=b
    bin.count++
  }
  const colors = []
  for (const {sum,count} of [...groups.values()].sort((a,b)=>b.count-a.count)) {
    const c = sum.map(v=>v/count)
    if (colors.every(([r,g,b])=>Math.hypot(c[0]-r,c[1]-g,c[2]-b)>42)) colors.push(c)
    if (colors.length===6) break
  }
  return colors.map(hex)
}
