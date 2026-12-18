import {timeline,locate,clamp} from './model.mjs'
import {sinkFor,at,canvas} from './media.js'
import {wrap} from '../shared/document.js'

function picture(ctx,frame,clip,style,progress,back) {
  const {width:w,height:h}=ctx.canvas
  const fill=Math.max(w/frame.width,h/frame.height),fit=Math.min(w/frame.width,h/frame.height)
  ctx.fillStyle='#101411'
  ctx.fillRect(0,0,w,h)
  if(style.fit==='blur' && fill-fit>.001) {
    const bg=back.getContext('2d')
    const scale=Math.max(56/frame.width,56/frame.height)
    bg.filter='blur(3px) brightness(65%)'
    bg.drawImage(frame,(48-frame.width*scale)/2,(48-frame.height*scale)/2,frame.width*scale,frame.height*scale)
    ctx.drawImage(back,3,3,42,42,0,0,w,h)
  }
  const zoom=style.motion?1+.085*progress:1
  const scale=(style.fit==='fill'?fill:fit)*zoom
  const width=frame.width*scale,height=frame.height*scale
  ctx.drawImage(frame,(w-width)*clip.x,(h-height)*clip.y,width,height)
}

function words(ctx,text,y,size,style,kind='caption',x=.5,fraction=1) {
  if(!text.trim()) return
  const {width:w,height:h}=ctx.canvas
  const heading=kind==='title',serif=heading && style.look==='calm'
  const font=serif?'Serif':'Sans'
  let lines
  do {
    lines=wrap(text,{font,size,bold:true},w*.79*fraction)
    if(lines.length*size*1.19<h*(heading?.42:.31)) break
    size*=.9
  } while(size>6)
  const step=size*1.19
  y=clamp(y,step*lines.length/2+4,h-step*lines.length/2-4)
  ctx.save()
  ctx.translate(w*(x-.5),0)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='bold '+size+'px '+(serif?'"Times New Roman"':'Arial')
  for(const [i,line] of lines.entries()) {
    const center=y+(i-(lines.length-1)/2)*step
    const width=ctx.measureText(line).width+size*.65
    if(!heading) {
      ctx.fillStyle=style.captionStyle==='light'?'#fff':'rgba(13,16,17,.86)'
      ctx.fillRect((w-width)/2,center-step/2,width,step+.5)
    } else {
      ctx.shadowColor='#000b'
      ctx.shadowBlur=size*.22
      ctx.shadowOffsetY=size*.05
    }
    ctx.fillStyle=heading?'white':style.captionStyle==='light'?'#151515':style.captionStyle==='highlight'?style.accent:'white'
    ctx.fillText(line,w/2,center+size*.03,w*.82*fraction)
  }
  if(heading) {
    ctx.fillStyle=style.accent
    ctx.fillRect(.43*w,y+step*lines.length/2+size*.18,.14*w,Math.max(2,size*.05))
  }
  ctx.restore()
}

function overlays(ctx,state,items,index,time,comparing) {
  const {style,captions}=state,{width:w,height:h}=ctx.canvas,unit=Math.min(w,h)
  const c=items[index],elapsed=time-c.at,total=items.at(-1).end
  const intro=time<Math.min(3,style.outro?total/2:total)
  const title=intro?style.title:total-time<=2?style.outro:''
  if(style.theme==='birthday') {
    ctx.save()
    for(let i=0;i<28;i++) {
      ctx.fillStyle=[style.accent,'#fff5cd','#e87668'][i%3]
      const x=((i*73)%107)/107*w,y=((i*31+time*18)%121)/120*h
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(time*2+i)
      ctx.fillRect(-.004*unit,0,.01*unit,.023*unit)
      ctx.restore()
    }
    ctx.restore()
  }
  if(title) {
    const wash=ctx.createLinearGradient(0,0,0,h)
    wash.addColorStop(0,'#0000')
    wash.addColorStop(.56,'#0007')
    wash.addColorStop(1,'#0002')
    ctx.fillStyle=wash
    ctx.fillRect(0,0,w,h)
    words(ctx,title,h*.49-unit*.05*Math.min(1,time/.55),unit*.105,style,'title')
  }
  const label=c.label || (style.theme==='reveal'?(index?'After':'Before'):
    style.look==='story' && elapsed<1.4?'Chapter '+(index+1):'')
  if(comparing) {
    words(ctx,items[index-1].label || 'Before',h*.17,unit*.047,style,'label',.25,.5)
    words(ctx,c.label || 'After',h*.17,unit*.047,style,'label',.75,.5)
  } else words(ctx,label,h*.17,unit*.052,style,'label')
  if(!style.burn) return
  const active=captions.filter(s=>time>=s.start && time<s.end)
  if(active.length) words(ctx,active.map(s=>s.text).join(' '),h*style.position/100,unit*.062,style)
}

export function renderer(state,assets,size) {
  const items=timeline(state.clips),style=state.style
  const back=canvas(48,48)
  let sequence,reader,current=-1,previous,front
  async function finish() {
    if(sequence) await sequence.return()
    sequence=null
    reader=null
    previous=null
    current=-1
  }
  async function draw(ctx,time,frameNumber) {
    const found=locate(items,time)
    const index=found<0?items.length-1:found
    const c=items[index],asset=assets.get(c.id),elapsed=clamp(time-c.at,0,c.duration)
    if(index!==current) {
      await finish()
      current=index
      if(asset.track) reader=sinkFor(asset,size)
    }
    let frame=asset.frame
    if(reader) {
      let result
      if(frameNumber===undefined) result=await reader.getCanvas(at(asset,c.start+Math.min(elapsed,c.duration-.001)))
      else {
        // Sequential reads keep the decoder warm for the current clip only.
        if(!sequence) {
          const times=[]
          for(let i=frameNumber;i/30<c.end;i++) times.push(at(asset,c.start+i/30-c.at))
          sequence=reader.canvasesAtTimestamps(times)
        }
        result=(await sequence.next()).value
      }
      if(!result) throw Error('No frame at '+time.toFixed(2)+' s in '+asset.name+'. Choose another range.')
      frame=result.canvas
    }
    const {width:w,height:h}=ctx.canvas
    const compare=style.transition==='compare'
    const transition=compare?Math.min(c.duration*.85,2.4):Math.min(c.duration*.45,style.transitionTime)
    let comparing=false
    if(index && style.transition!=='cut' && elapsed<transition) {
      const prev=items[index-1],source=assets.get(prev.id)
      if(!previous) previous=source.frame || (await sinkFor(source,size).getCanvas(at(source,prev.start+prev.duration-.01)))?.canvas
      if(!previous) throw Error('Could not read a transition frame.')
      picture(ctx,previous,prev,style,1,back)
      ctx.save()
      const f=elapsed/transition
      if(compare) {
        // Sweep to the middle, hold both shots, then reveal the full new shot.
        const split=w*(.5+Math.max(0,.15-f)/.3-Math.max(0,f-.85)/.3)
        comparing=f>=.15 && f<=.85
        ctx.beginPath()
        ctx.rect(split,0,w-split,h)
        ctx.clip()
        picture(ctx,frame,c,style,elapsed/c.duration,back)
        ctx.fillStyle=style.accent
        ctx.fillRect(split,0,Math.max(1,w*.004),h)
      } else if(style.transition==='wipe') {
        ctx.beginPath()
        ctx.rect(0,0,w*f,h)
        ctx.clip()
        picture(ctx,frame,c,style,elapsed/c.duration,back)
      } else {
        // Composite the whole foreground once so its background stays opaque.
        front??=canvas(w,h)
        picture(front.getContext('2d'),frame,c,style,elapsed/c.duration,back)
        ctx.globalAlpha=f
        ctx.drawImage(front,0,0)
      }
      ctx.restore()
    } else picture(ctx,frame,c,style,elapsed/c.duration,back)
    overlays(ctx,state,items,index,time,comparing)
    return index
  }
  return {draw,finish}
}
