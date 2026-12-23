// Fractions of the available travel keep the floating view inside the stage on resize.
export function movableView(stage,local,remote,swap){
  let x=1,y=0,drag
  function place(left,top){
    x=Math.max(0,Math.min(1,left))
    y=Math.max(0,Math.min(1,top))
    stage.style.setProperty('--call-x',x*100+'%')
    stage.style.setProperty('--call-y',y*100+'%')
  }
  function float(tile){
    drag=null
    for(const view of [local,remote]){
      view.classList.toggle('floating',view===tile)
      view.tabIndex=view===tile?0:-1
    }
  }
  for(const tile of [local,remote]){
    tile.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||tile.tabIndex!==0) return
      tile.setPointerCapture(e.pointerId)
      drag={x,y,left:e.clientX,top:e.clientY}
    }
    tile.onpointermove=e=>{
      if(!drag||!tile.hasPointerCapture(e.pointerId)) return
      place(drag.x+(e.clientX-drag.left)/(stage.clientWidth-tile.offsetWidth),
        drag.y+(e.clientY-drag.top)/(stage.clientHeight-tile.offsetHeight))
    }
    tile.onlostpointercapture=()=>{drag=null}
    tile.onkeydown=e=>{
      const delta={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]}[e.key]
      if(!delta||tile.tabIndex!==0) return
      e.preventDefault()
      place(x+delta[0],y+delta[1])
    }
  }
  swap.onclick=()=>float(remote.tabIndex===0?local:remote)
  return ()=>{place(1,0);float(remote)}
}
