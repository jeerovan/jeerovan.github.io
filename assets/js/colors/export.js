import {encode} from '../image/codec.js'
import {formats} from './palette.js'

export async function exportPalette(colors,type) {
  if (type==='json') {
    const data = colors.map(hex=>({hex,...formats(hex)}))
    return new Blob([JSON.stringify(data,null,2)],{type:'application/json'})
  }
  if (type==='css') {
    const rules = colors.map((color,i)=>'  --color-'+(i+1)+': '+color+';')
    return new Blob([':root {\n'+rules.join('\n')+'\n}\n'],{type:'text/css'})
  }
  const width = colors.length*200
  if (type==='svg') {
    const items = colors.map((color,i)=>
      `<rect x="${200*i}" width="200" height="240" fill="${color}"/>
       <text x="${200*i+100}" y="285" font-family="monospace" font-size="26" text-anchor="middle">${color}</text>`)
    return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="310">
      <rect width="100%" height="100%" fill="white"/>${items.join('\n')}</svg>`],{type:'image/svg+xml'})
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = 310
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,width,310)
  ctx.font = '26px monospace'
  ctx.textAlign = 'center'
  colors.forEach((color,i)=>{
    ctx.fillStyle = color
    ctx.fillRect(i*200,0,200,240)
    ctx.fillStyle = 'black'
    ctx.fillText(color,i*200+100,285)
  })
  return encode(canvas,'image/png')
}
