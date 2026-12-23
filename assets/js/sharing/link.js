// After verification, the inviter can add audio and video transceivers to the
// existing connection. Its offer and answer travel over the data channel.
// No capture device or track is opened during negotiation.
export function videoLink(pc,channel,host,events){
  let stage='idle',timer,video,audio
  function send(type,fields={}){
    if(channel.readyState==='open') channel.send(JSON.stringify({type,...fields}))
  }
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
       !/^m=application /m.test(sdp)||!/^m=video /m.test(sdp)||!/^m=audio /m.test(sdp)||
       sdp.match(/^m=/gm).length!==3||/\btyp\s+relay\b/i.test(sdp)) return fail()
    if(!host) wait()
    await pc.setRemoteDescription({type,sdp})
    if(!host){
      video=pc.getTransceivers().find(t=>t.receiver.track.kind==='video')
      audio=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio')
      video.direction=audio.direction='sendrecv'
      await pc.setLocalDescription(await pc.createAnswer())
      if(stage==='negotiating') send('answer',{sdp:pc.localDescription.sdp})
    }
    if(stage!=='negotiating') return
    if(video.currentDirection!=='sendrecv'||audio.currentDirection!=='sendrecv') return fail()
    clearTimeout(timer)
    stage='ready'
    events.ready(video,audio)
  }
  let queue=Promise.resolve()
  channel.onmessage=({data})=>{
    if(typeof data!=='string'||data.length>64000) return
    queue=queue.then(()=>{
      if(stage==='closed'||stage==='failed') return
      const message=JSON.parse(data)
      if(message?.type==='unavailable') return fail()
      if(message?.type==='offer'||message?.type==='answer') return negotiate(message)
      if(typeof message?.type==='string') return events.message(message)
    }).catch(fail)
  }
  return {prepare,send,close(){
    stage='closed'
    clearTimeout(timer)
    channel.onmessage=null
  }}
}
