// All devices use the same coordinates, regardless of the displayed canvas size.
export const width=1600,height=1200,maxStroke=4096
export const shapes=['Pen','Line','Arrow','Rectangle','Ellipse','Eraser']
const freehand=kind=>kind==='Pen'||kind==='Eraser'
const within=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max

export function drawing(){
  let epoch=0,clock=0,revision=0
  const active=[null,null],history=[[],[]],redo=[[],[]],points=[0,0]
  const canStart=who=>history[who].length<512&&points[who]<65536
  function apply(who,packet){
    if(!Array.isArray(packet)||packet[0]!==epoch) return false
    const [,action,...args]=packet
    const stroke=active[who],marks=history[who],undone=redo[who]
    if(action==='clear'){
      // Ignore in-flight packets from the previous board, even if both clear.
      epoch++
      clock=0
      for(const list of [...history,...redo]) list.length=0
      active.fill(null)
      points.fill(0)
    }else if(action==='start'){
      const [kind,color,size,x,y]=args
      if(stroke||!canStart(who)||args.length!==5||!shapes.includes(kind)||
          typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||
          !within(size,32)||!size||!within(x,width)||!within(y,height)) return false
      active[who]={who,kind,color,size,path:[x,y]}
      return true
    }else if(action==='move'){
      if(!stroke||!args.length||args.length%2||args.length>128||
          !args.every((n,i)=>within(n,i%2?height:width))) return false
      if(freehand(stroke.kind)){
        if(stroke.path.length+args.length>2*maxStroke) return false
        stroke.path.push(...args)
      }else stroke.path.splice(2,2,...args.slice(-2))
      return true
    }else if(action==='end'){
      const order=args[0]
      if(!stroke||!within(order,clock+1)||order<=(marks.at(-1)?.order||0)) return false
      clock=Math.max(clock,order)
      marks.push({...stroke,order})
      undone.length=0
      active[who]=null
      points[who]+=stroke.path.length/2
    }else if(action==='undo'&&!stroke&&marks.length){
      const last=marks.pop()
      undone.push(last)
      points[who]-=last.path.length/2
    }else if(action==='redo'&&!stroke&&undone.length){
      const last=undone.pop()
      marks.push(last)
      points[who]+=last.path.length/2
    }else return false
    revision++
    return true
  }
  return {
    active,history,redo,canStart,apply,
    get revision(){return revision},
    get epoch(){return epoch},
    get next(){return clock+1},
    // Concurrent strokes can finish in opposite orders. Use the inviter's
    // layer first for ties so overlapping marks and erasures always agree.
    layers:()=>history.flat().sort((a,b)=>a.order-b.order||a.who-b.who)
  }
}

export function paint(ctx,{kind,color,size,path}){
  const [x,y,u=x,v=y]=path
  ctx.lineCap=ctx.lineJoin='round'
  ctx.strokeStyle=kind==='Eraser'?'#ffffff':color
  ctx.lineWidth=kind==='Eraser'?size*4:size
  ctx.beginPath()
  ctx.moveTo(x,y)
  if(freehand(kind)){
    if(path.length===2){
      ctx.beginPath()
      ctx.arc(x,y,ctx.lineWidth/2,0,2*Math.PI)
      ctx.fillStyle=ctx.strokeStyle
      ctx.fill()
      return
    }
    for(let i=2;i<path.length;i+=2) ctx.lineTo(path[i],path[i+1])
  }else if(kind==='Rectangle'){
    ctx.rect(x,y,u-x,v-y)
  }else if(kind==='Ellipse'){
    ctx.beginPath()
    ctx.ellipse((x+u)/2,(y+v)/2,Math.abs(u-x)/2,Math.abs(v-y)/2,0,0,2*Math.PI)
  }else{
    ctx.lineTo(u,v)
    if(kind==='Arrow'){
      const angle=Math.atan2(v-y,u-x)
      const head=Math.min(Math.hypot(u-x,v-y)/2,24+size*2)
      for(const side of [-.5,.5]){
        ctx.moveTo(u,v)
        ctx.lineTo(u-head*Math.cos(angle+side),v-head*Math.sin(angle+side))
      }
    }
  }
  ctx.stroke()
}
