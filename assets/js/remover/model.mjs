export function cropFor(w,h,area) {
  const side=Math.max(area.width,area.height)
  const size=Math.min(Math.max(w,h),Math.max(Math.min(512,w,h),side*2))
  const origin=(dim,start,length)=>dim<size?Math.floor((dim-size)/2):
    Math.min(dim-size,Math.max(0,Math.floor(start+(length-size)/2)))
  return {x:origin(w,area.x,area.width),y:origin(h,area.y,area.height),size}
}

// The network sees a slightly expanded hole so antialiased object outlines
// are hidden. The final composite still uses the original user mask.
export function modelInput(rgb,mask) {
  const edge=512,n=edge*edge,data=new Float32Array(4*n),hole=data.subarray(3*n)
  let count=0
  for(let i=0;i<n;i++) {
    if(!mask[4*i+3]) continue
    count++
    const x=i%edge,y=Math.floor(i/edge)
    for(let j=Math.max(0,y-2);j<=Math.min(edge-1,y+2);j++)
      hole.fill(1,j*edge+Math.max(0,x-2),j*edge+Math.min(edge,x+3))
  }
  if(!count) throw Error('Paint a larger selection or remove one object at a time.')
  if(count>n*.93) throw Error('Leave some surrounding image for the model to use.')
  for(let i=0;i<n;i++) if(!hole[i]) {
    for(let c=0;c<3;c++) data[i+c*n]=rgb[4*i+c]/255
  }
  return data
}
