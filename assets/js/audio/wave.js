import {frames,length,rate,clamp,time} from './timeline.mjs'

export const block=256
export async function peaks(buffer,signal) {
  const data=new Float32Array(Math.ceil(buffer.length/block))
  for(let ch=0;ch<buffer.numberOfChannels;ch++) {
    const audio=buffer.getChannelData(ch)
    for(let i=0;i<data.length;i++) {
      let max=data[i]
      const last=Math.min(audio.length,(i+1)*block)
      for(let j=i*block;j<last;j++) max=Math.max(max,Math.abs(audio[j]))
      data[i]=max
      if(i && i%32768===0) {
        await new Promise(resolve=>setTimeout(resolve,0))
        signal.throwIfAborted()
      }
    }
  }
  return data
}

export function waveform(get,read,select,seek,halt) {
  const panel=get('wave'),canvas=panel.querySelector('canvas')
  const ctx=canvas.getContext('2d'),pan=get('pan')
  let width=0,offset=0,span=0,drag
  const px=n=>(n-offset)*width/span
  function marker(el,frame) {
    el.hidden=frame<offset || frame>offset+span
    el.style.left=clamp(px(frame),0,width)+'px'
    el.setAttribute('aria-valuenow',frame)
    el.setAttribute('aria-valuetext',time(frame))
  }
  function cursor() {
    const {cursor}=read()
    if(document.activeElement!==get('cursor')) get('cursor').value=time(cursor)
    marker(get('needle'),cursor)
  }
  function render() {
    const {buffer,clips,graph,from,to}=read()
    if(!buffer || !panel.clientWidth) return
    const total=length(clips)
    width=panel.clientWidth
    span=clamp(span || total,Math.min(frames(.1),total),total)
    offset=clamp(Math.round(offset),0,total-span)
    pan.max=total-span
    pan.value=offset
    get('pan-row').hidden=total===span
    get('less').disabled=get('fit').disabled=span===total
    get('more').disabled=span<=frames(.1)
    get('zoom').textContent=(total/span).toFixed(span===total?0:1)+'×'
    const height=panel.clientHeight,scale=Math.min(2,devicePixelRatio || 1)
    canvas.width=Math.round(width*scale)
    canvas.height=Math.round(height*scale)
    ctx.scale(scale,scale)
    const mid=(height-24)/2
    const left=clamp(px(from),0,width),right=clamp(px(to),0,width)
    ctx.fillStyle='#d4e5d3'
    ctx.fillRect(left,0,right-left,height-24)
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
    let base=0
    const boundaries=[]
    for(const clip of clips) {
      const end=base+clip.end-clip.start
      if(end>offset && base<offset+span) {
        const step=span/width>=3?3:1
        for(let x=Math.max(0,Math.floor(px(base)));x<Math.min(width,px(end));x+=step) {
          const start=clip.start+Math.max(0,offset+Math.floor(x*span/width)-base)
          const stop=Math.min(clip.end,Math.max(start+1,clip.start+offset+Math.ceil((x+step)*span/width)-base))
          let peak=0
          if(stop-start>=block*2) {
            for(let j=Math.floor(start/block);j<Math.ceil(stop/block);j++) peak=Math.max(peak,graph[j])
          } else {
            for(const samples of channels) for(let j=start;j<stop;j++) peak=Math.max(peak,Math.abs(samples[j]))
          }
          const h=Math.max(.6,Math.min(peak,1)*(mid-6))
          ctx.fillStyle=x>=left && x<right?'#205448':'#978d77'
          ctx.fillRect(x,mid-h,step===3?2:1,h*2)
        }
      }
      base=end
      if(end<total && px(end)>0 && px(end)<width) boundaries.push(px(end))
    }
    ctx.fillStyle='#5e584b'
    ctx.font='12px system-ui'
    const ticks=Math.max(2,Math.floor(width/108))
    for(let i=0;i<=ticks;i++) {
      const x=width*i/ticks
      ctx.textAlign=!i?'left':i===ticks?'right':'center'
      const label=time(offset+Math.round(i*span/ticks))
      ctx.fillText(span>=rate*60?label.slice(0,-4):label,x,height-6)
      ctx.fillRect(x,0,1,5)
    }
    ctx.fillStyle='#864219'
    for(const x of boundaries) {
      ctx.fillRect(x,0,1.5,height-24)
      ctx.beginPath()
      ctx.moveTo(x-6,0);ctx.lineTo(x+6,0);ctx.lineTo(x,9);ctx.fill()
    }
    for(const [id,value] of [['from',from],['to',to]]) {
      const handle=get('handle-'+id)
      marker(handle,value)
      handle.setAttribute('aria-valuemax',total)
      handle.classList.toggle('flip',id==='from'?px(value)>width-34:px(value)<34)
    }
    cursor()
  }
  function fit() {offset=0;span=length(read().clips);render()}
  function zoom(factor) {
    const {cursor,clips}=read()
    const center=cursor>=offset && cursor<=offset+span?cursor:offset+span/2
    span=Math.min(length(clips),Math.max(frames(.1),Math.round(span*factor)))
    offset=center-span/2
    render()
  }
  get('fit').onclick=fit
  get('more').onclick=()=>zoom(.5)
  get('less').onclick=()=>zoom(2)
  get('zoom-range').onclick=()=>{
    const {from,to}=read()
    span=Math.max(frames(.1),Math.ceil((to-from)*1.12))
    offset=(from+to-span)/2
    render()
  }
  pan.oninput=()=>{offset=+pan.value;render()}
  const frame=e=>clamp(offset+Math.round((e.clientX-panel.getBoundingClientRect().left)*span/width),offset,offset+span)
  function handle(id,n) {
    const {from,to}=read()
    if(id==='from') select(Math.min(n,to-frames(.01)),to,'from')
    else select(from,Math.max(n,from+frames(.01)),'to')
  }
  panel.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return
    halt()
    panel.setPointerCapture(e.pointerId)
    const edge=e.target.closest('[data-edge]')?.dataset.edge
    drag={id:e.pointerId,edge,origin:read()[edge],x:e.clientX,anchor:frame(e),moved:false}
  }
  panel.onpointermove=e=>{
    if(drag?.id!==e.pointerId || !drag.moved && Math.abs(e.clientX-drag.x)<3) return
    drag.moved=true
    const current=frame(e)
    if(drag.edge) handle(drag.edge,drag.origin+Math.round((e.clientX-drag.x)*span/width))
    else if(Math.abs(current-drag.anchor)>=frames(.01)) select(Math.min(current,drag.anchor),Math.max(current,drag.anchor),'both')
  }
  panel.onpointerup=e=>{
    if(drag?.id!==e.pointerId) return
    if(!drag.moved && !drag.edge) seek(frame(e))
    drag=null
  }
  panel.onlostpointercapture=()=>{drag=null}
  for(const key of ['from','to']) get('handle-'+key).onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)) return
    e.preventDefault()
    handle(key,read()[key]+(e.key==='ArrowRight'?1:-1)*frames(e.shiftKey ? .1 : .01))
  }
  new ResizeObserver(render).observe(panel)
  return {render,fit,cursor}
}
