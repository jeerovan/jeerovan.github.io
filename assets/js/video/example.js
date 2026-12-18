// Original travel prints for the interactive example. Draw at preview or
// output resolution instead of shipping example media or fetching stock art.
const palettes=[
  ['#f2b27a','#ffebbb','#c9764d','#8a5052','#164a4b','#2a7871','#102f36'],
  ['#86bfc2','#fceaab','#aecebb','#528d87','#234e58','#75afa9','#113a43'],
  ['#ed8c75','#ffd994','#b6555f','#754765','#352f52','#b75d5b','#24213e'],
  ['#39567a','#fedc99','#5c7b89','#485b70','#233854','#335976','#162740']
]
export function print(canvas,index) {
  const ctx=canvas.getContext('2d')
  const [sky,sun,far,mid,hill,sea,dark]=palettes[index]
  ctx.save()
  ctx.scale(canvas.width/400,canvas.height/600)
  let seed=901+index
  const random=()=>((seed=(seed*16807)%2147483647)/2147483647)
  const disc=(x,y,r,color)=>{
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,2*Math.PI)
    ctx.fill()
  }
  const polygon=(points,color)=>{
    ctx.fillStyle=color
    ctx.beginPath()
    for(const [x,y] of points) ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fill()
  }
  const g=ctx.createLinearGradient(0,20,0,370)
  g.addColorStop(0,sky)
  g.addColorStop(1,sun)
  ctx.fillStyle=g
  ctx.fillRect(0,0,400,600)
  const x=[265,128,226,175][index]
  disc(x,170+index*12,70,sun)
  if(index===3) {
    disc(x-21,182,65,'#607692')
    for(let i=0;i<50;i++) disc(random()*400,random()*155,random()*1.6,sun)
  }
  for(const [j,color] of [far,mid,hill].entries()) {
    const ridge=[[0,390]]
    for(let i=-2;i<=52;i++) {
      const y=226+57*j+28*Math.sin(.16*i+j*2+index*4)+20*Math.cos(.28*i-index)+random()*10
      ridge.push([i*8,y])
    }
    polygon([...ridge,[400,390]],color)
  }
  ctx.fillStyle=sea
  ctx.fillRect(0,362,400,238)
  for(let i=0;i<330;i++) {
    const y=random()*238
    ctx.fillStyle=i%2?hill:sun
    ctx.globalAlpha=random()*.55
    ctx.fillRect(random()*410-10,362+y,4+random()*33,.5+random()*2)
    if(i%5===0) ctx.fillRect(x+(random()-.5)*(y*.35+28),362+y,random()*18,2)
  }
  ctx.globalAlpha=1
  const sail=(x,y,k)=>{
    polygon([[x-21*k,y],[x+27*k,y],[x+18*k,y+6*k],[x-14*k,y+6*k]],dark)
    polygon([[x-17*k,y-5*k],[x+2*k,y-54*k],[x+2*k,y-5*k]],sun)
    polygon([[x+5*k,y-44*k],[x+21*k,y-5*k],[x+5*k,y-5*k]],'#fff8e5')
  }
  sail(index%2?115:276,446,1)
  sail(index%2?171:206,415,.48)
  if(index%2) {ctx.translate(400,0);ctx.scale(-1,1)}
  polygon([[0,403],[85,445],[140,511],[278,554],[410,531],[410,610],[0,610]],dark)
  for(let i=0;i<27;i++) {
    const t=random()*138,y=422+.71*t,h=(200-t)*(.4+random()*.9)
    for(let k=0;k<6;k++) {
      const bottom=y-h*.11*k,spread=h*(.2-.022*k)
      polygon([[t-spread,bottom],[t,bottom-.46*h],[t+spread,bottom]],dark)
    }
  }
  for(let i=0;i<5;i++) {
    const x=65+random()*202,y=92+random()*70
    ctx.strokeStyle=dark
    ctx.lineWidth=1.8
    ctx.beginPath()
    ctx.moveTo(x-11,y-4)
    ctx.quadraticCurveTo(x-4,y-6,x,y)
    ctx.quadraticCurveTo(x+3,y-7,x+11,y-8)
    ctx.stroke()
  }
  ctx.fillStyle=dark
  ctx.globalAlpha=.085
  for(let i=0;i<9500;i++) ctx.fillRect(random()*400,random()*600,1,1)
  ctx.restore()
  return canvas
}
