// After verification, the inviter can add audio and video transceivers to the
// existing connection. Its offer and answer travel over the data channel.
// No capture device or track is opened during negotiation.
export function videoLink(pc,channel,host,events){
  let stage='idle',timer,video,audio,presentation
  function send(type,fields={}){
    if(channel.readyState==='open') channel.send(JSON.stringify({type,...fields}))
  }
  // All paired tools keep this control channel open, even without audio or video.
  const keepAlive=setInterval(()=>{
    if(!channel.bufferedAmount) send('ping')
  },10000)
  function fail(){
    if(stage==='closed'||stage==='failed') return
    stage='failed'
    clearTimeout(timer)
    send('unavailable')
    events.failed()
  }
  function wait(){
    stage='negotiating'
    timer=setTimeout(fail,15000)
  }
  async function prepare(){
    if(!host||stage!=='idle') return
    wait()
    try{
      video=pc.addTransceiver('video',{direction:'sendrecv'})
      audio=pc.addTransceiver('audio',{direction:'sendrecv'})
      presentation=pc.addTransceiver('video',{direction:'sendrecv'})
      await pc.setLocalDescription(await pc.createOffer())
      if(stage==='negotiating') send('offer',{sdp:pc.localDescription.sdp})
    }catch{fail()}
  }
  async function negotiate({type,sdp}){
    if(host?type!=='answer'||stage!=='negotiating':type!=='offer'||stage!=='idle') return
    // Accept only the verified peer's bundled data, video and audio sections.
    const fingerprint=pc.remoteDescription.sdp.match(/^a=fingerprint:sha-256 .+$/im)?.[0]
    const prints=typeof sdp==='string'&&sdp.match(/^a=fingerprint:.+$/gmi)
    if(!prints||!fingerprint||!prints.every(line=>line===fingerprint)||
       !/^m=application /m.test(sdp)||!/^m=audio /m.test(sdp)||sdp.match(/^m=video /gm)?.length!==2||
       sdp.match(/^m=/gm).length!==4||/\btyp\s+relay\b/i.test(sdp)) return fail()
    if(!host) wait()
    await pc.setRemoteDescription({type,sdp})
    if(!host){
      // Use the offer's MID order for the two video tracks on both browsers.
      const mids=sdp.split(/^m=video /m).slice(1).map(part=>part.match(/^a=mid:(\S+)/m)?.[1])
      const byMid=mid=>pc.getTransceivers().find(t=>t.mid===mid&&t.receiver.track.kind==='video')
      video=byMid(mids[0])
      presentation=byMid(mids[1])
      audio=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio')
      video.direction=audio.direction=presentation.direction='sendrecv'
      await pc.setLocalDescription(await pc.createAnswer())
      if(stage==='negotiating') send('answer',{sdp:pc.localDescription.sdp})
    }
    if(stage!=='negotiating') return
    if([video,audio,presentation].some(t=>t.currentDirection!=='sendrecv')) return fail()
    clearTimeout(timer)
    stage='ready'
    events.ready(video,audio,presentation)
  }
  let queue=Promise.resolve()
  channel.onmessage=({data})=>{
    if(typeof data!=='string'||data.length>64000) return
    queue=queue.then(()=>{
      if(stage==='closed') return
      const message=JSON.parse(data)
      if(message?.type==='ping') return send('pong')
      if(message?.type==='pong'||stage==='failed') return
      if(message?.type==='unavailable') return fail()
      if(message?.type==='offer'||message?.type==='answer') return negotiate(message)
      if(typeof message?.type==='string') return events.message(message)
    }).catch(fail)
  }
  return {prepare,send,close(){
    stage='closed'
    clearInterval(keepAlive)
    clearTimeout(timer)
    channel.onmessage=null
  }}
}
