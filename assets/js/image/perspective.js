import {initialSize} from './codec.js'

// Points are clockwise, starting at the top left, in unrotated source
// coordinates. Keeping them normalized lets every export sample the original.
export const fullFrame=()=>[[0,0],[1,0],[1,1],[0,1]]
export function orient({points,ratio},turns) {
  for(let i=0;i<(turns+4)%4;i++) {
    points=points.map(([x,y])=>[1-y,x])
    points.unshift(points.pop())
    if(ratio) ratio=1/ratio
  }
  return {points,ratio}
}

export function validCorners(points) {
  return points.every(([x,y],i)=>{
    const [a,b]=points[(i+1)%4],[c,d]=points[(i+2)%4]
    return x>=0 && x<=1 && y>=0 && y<=1 &&
      (a-x)*(d-y)-(b-y)*(c-x)>.0001
  })
}

export function correctedSize({width:w,height:h},{points,ratio},maxEdge=Infinity) {
  const lengths=points.map(([x,y],i)=>{
    const [u,v]=points[(i+1)%4]
    return Math.hypot((u-x)*w,(v-y)*h)
  })
  let width=Math.max(lengths[0],lengths[2]),height=Math.max(lengths[1],lengths[3])
  if(ratio) {
    width=Math.min(width,height*ratio)
    height=width/ratio
  }
  const scale=Math.min(1,maxEdge/Math.max(width,height))
  return initialSize({width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))})
}

// Homography from the unit square to the four selected corners.
// Sampling backwards gives every destination pixel a source coordinate.
export function projection([[x0,y0],[x1,y1],[x2,y2],[x3,y3]]) {
  const dx=x0-x1+x2-x3,dy=y0-y1+y2-y3
  const det=(x1-x2)*(y3-y2)-(x3-x2)*(y1-y2)
  const g=(dx*(y3-y2)-dy*(x3-x2))/det
  const h=(dy*(x1-x2)-dx*(y1-y2))/det
  return [x1*(1+g)-x0,x3*(1+h)-x0,x0,y1*(1+g)-y0,y3*(1+h)-y0,y0,g,h]
}

function sample(dst,offset,data,w,x,y,right,bottom) {
  const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0
  const a=(w*y0+x0)*4,b=x0<right?a+4:a
  const down=y0<bottom?w*4:0,c=a+down,d=b+down
  // Interpolate premultiplied color to avoid dark fringes on transparent edges.
  const wa=(1-fx)*(1-fy)*data[a+3],wb=fx*(1-fy)*data[b+3]
  const wc=(1-fx)*fy*data[c+3],wd=fx*fy*data[d+3]
  const alpha=wa+wb+wc+wd
  dst[offset+3]=alpha
  if(!alpha) return
  for(let k=0;k<3;k++)
    dst[offset+k]=(wa*data[a+k]+wb*data[b+k]+wc*data[c+k]+wd*data[d+k])/alpha
}

export async function rectify(source,correction,signal,{maxEdge=Infinity,progress,releaseSource=false}={}) {
  signal.throwIfAborted()
  if(!validCorners(correction.points)) throw new Error('Keep all four corners in order and separated.')
  const {width,height}=correctedSize(source,correction,maxEdge)
  const {width:w,height:h}=source
  const data=source.getContext('2d').getImageData(0,0,w,h).data
  // Release temporary full-resolution canvases before allocating the result.
  if(releaseSource) source.width=0
  const [a,b,c,d,e,f,g,k]=projection(correction.points)
  const result=Object.assign(document.createElement('canvas'),{width,height})
  const ctx=result.getContext('2d')
  const rows=Math.min(height,Math.max(1,Math.floor(262144/width)))
  const strip=ctx.createImageData(width,rows)
  let last=performance.now()
  for(let start=0;start<height;start+=rows) {
    signal.throwIfAborted()
    const end=Math.min(start+rows,height)
    let offset=0
    for(let j=start;j<end;j++) {
      const v=(j+.5)/height
      const tx=b*v+c,ty=e*v+f,tz=k*v+1
      for(let i=0;i<width;i++) {
        const u=(i+.5)/width,z=1/(g*u+tz)
        const x=Math.min(w-1,Math.max(0,(a*u+tx)*z*w-.5))
        const y=Math.min(h-1,Math.max(0,(d*u+ty)*z*h-.5))
        sample(strip.data,offset,data,w,x,y,w-1,h-1)
        offset+=4
      }
    }
    ctx.putImageData(strip,0,start)
    if(end<height && performance.now()-last>24) {
      progress?.(Math.round(100*end/height))
      await new Promise(resolve=>setTimeout(resolve,0))
      last=performance.now()
    }
  }
  return result
}
