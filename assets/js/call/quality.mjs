// Leave headroom for speech and transport overhead. WebRTC still adapts below these ceilings.
const profiles=[
  {label:'Voice priority',maxBitrate:65000,maxFramerate:7,scaleResolutionDownBy:4},
  {label:'Low',maxBitrate:230000,maxFramerate:14,scaleResolutionDownBy:3},
  {label:'Balanced',maxBitrate:680000,maxFramerate:22,scaleResolutionDownBy:2},
  {label:'High',maxBitrate:1800000,maxFramerate:30,scaleResolutionDownBy:1}
]

export function chooseQuality({level,healthy},stats){
  let pair,loss=0
  for(const s of stats.values()){
    if(s.type==='transport'&&s.selectedCandidatePairId) pair=stats.get(s.selectedCandidatePairId)
    if(s.type==='remote-inbound-rtp') loss=Math.max(loss,s.fractionLost||0)
  }
  const rate=pair?.availableOutgoingBitrate,rtt=pair?.currentRoundTripTime
  const target=rate<180000||loss>=.12||rtt>.85?0:
    rate<440000||loss>=.06||rtt>.45?1:
    rate<1050000||loss>=.025||rtt>.28?2:3
  // Drop immediately, but wait for three good reports before each step up.
  if(target<=level) return {level:target,healthy:0}
  if(rate==null&&rtt==null) return {level,healthy:0}
  return healthy>=2?{level:level+1,healthy:0}:{level,healthy:healthy+1}
}

// Always get a fresh transaction, including when restoring the pre-call limits.
async function configure(sender,settings){
  const params=sender.getParameters()
  const encoding=params.encodings?.[0]
  if(!encoding) return false
  for(const [key,value] of Object.entries(settings)){
    if(value===undefined) delete encoding[key]
    else encoding[key]=value
  }
  await sender.setParameters(params)
  return true
}

export function autoQuality({pc,video,audio,presentation},show){
  let state={level:2,healthy:0},stopped=false,busy=false
  const initial=new Map(),applied=new Map()
  async function apply(sender,settings){
    if(!sender.track||!sender.setParameters) return false
    if(applied.get(sender)===settings.maxBitrate) return true
    if(!initial.has(sender)){
      const encoding=sender.getParameters().encodings?.[0]
      if(!encoding) return false
      initial.set(sender,Object.fromEntries(Object.keys(settings).map(k=>[k,encoding[k]])))
    }
    try{
      await configure(sender,settings)
    }catch{
      // Some browsers support bitrate limits but not scaling or priority.
      if(stopped||!await configure(sender,{maxBitrate:settings.maxBitrate}).catch(()=>false)) return false
    }
    applied.set(sender,settings.maxBitrate)
    return true
  }
  async function adjust(){
    if(busy||stopped) return
    busy=true
    try{
      const stats=await pc.getStats().catch(()=>null)
      if(stopped) return
      if(stats) state=chooseQuality(state,stats)
      const {label,...settings}=profiles[state.level]
      const screen={...settings}
      if(presentation.sender.track){
        // Keep text readable at a lower frame rate and share one video budget.
        screen.maxFramerate=Math.min(12,settings.maxFramerate)
        screen.scaleResolutionDownBy=state.level===0?2:1
        if(video.sender.track){
          settings.maxBitrate=Math.floor(settings.maxBitrate*.3)
          screen.maxBitrate-=settings.maxBitrate
          settings.maxFramerate=Math.min(settings.maxFramerate,15)
          settings.scaleResolutionDownBy=Math.max(settings.scaleResolutionDownBy,2)
        }
      }
      const [limited]=await Promise.all([
        apply(video.sender,settings),apply(audio.sender,{priority:'high',maxBitrate:40000}),
        apply(presentation.sender,screen)
      ])
      if(!stopped) show(limited?label:'')
    }catch{
      if(!stopped) show('')
    }finally{
      busy=false
      if(stopped) restore()
    }
  }
  function restore(){
    for(const [sender,settings] of initial) configure(sender,settings).catch(()=>{})
    initial.clear()
  }
  const timer=setInterval(adjust,2000)
  return {adjust,stop(){
    stopped=true
    clearInterval(timer)
    if(!busy) restore()
  }}
}
