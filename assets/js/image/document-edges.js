import {validCorners} from './perspective.js'

// Suggest an outline only when the page stands out from its surroundings.
// Work on a small copy. All proposed corners remain adjustable before use.
export function findDocument(source) {
  const scale=240/Math.max(source.width,source.height)
  const w=Math.round(source.width*scale),h=Math.round(source.height*scale)
  if(Math.min(w,h)<24) return
  const canvas=Object.assign(document.createElement('canvas'),{width:w,height:h})
  const ctx=canvas.getContext('2d')
  ctx.drawImage(source,0,0,w,h)
  const data=ctx.getImageData(0,0,w,h).data
  const border=[]
  for(let i=0;i<w*h;i++) {
    if(i<w || i>=w*(h-1) || i%w===0 || i%w===w-1) border.push(i)
  }
  const background=[0,1,2,3].map(k=>{
    const channel=border.map(i=>data[i*4+k]).sort((a,b)=>a-b)
    return channel[channel.length>>1]
  })
  const diff=new Uint8Array(w*h)
  for(let i=0;i<diff.length;i++) {
    for(let k=0;k<4;k++) diff[i]=Math.max(diff[i],Math.abs(data[4*i+k]-background[k]))
  }
  const noise=border.map(i=>diff[i]).sort((a,b)=>a-b)[Math.floor(border.length*.7)]
  const threshold=Math.max(28,noise+20)
  const queue=new Int32Array(w*h)
  let largest=w*h*.1,outline
  for(let i=0;i<diff.length;i++) {
    if(diff[i]<threshold) continue
    let head=0,count=0
    const add=n=>{
      if(diff[n]>=threshold) {
        queue[count++]=n
        diff[n]=0
      }
    }
    add(i)
    const scores=[Infinity,Infinity,Infinity,Infinity],points=[]
    while(head<count) {
      const n=queue[head++],x=n%w,y=Math.floor(n/w)
      const distances=[x+y,w-x+y,w-x+h-y,x+h-y]
      for(let k=0;k<4;k++) {
        if(distances[k]<scores[k]) {
          scores[k]=distances[k]
          points[k]=[(x+(k===1 || k===2?1:0))/w,(y+(k>=2?1:0))/h]
        }
      }
      if(x>0) add(n-1)
      if(x<w-1) add(n+1)
      if(y>0) add(n-w)
      if(y<h-1) add(n+w)
    }
    if(count<=largest || !validCorners(points)) continue
    const area=points.reduce((total,[x,y],i)=>{
      const [u,v]=points[(i+1)%4]
      return total+(x*v-y*u)/2
    },0)
    if(area<.14 || area>.98 || count<area*w*h*.55) continue
    largest=count
    outline=points
  }
  return outline
}
