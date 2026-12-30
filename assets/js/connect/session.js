// One peer connection per tab. Each tool owns a separate ordered data channel.
export const preview=['http://127.0.0.1:8080','http://localhost:8080'].includes(location.origin)
const service=preview
  ?'wss://jeerovan-dev.tojeevansingh.workers.dev'
  :'wss://jeerovan.tojeevansingh.workers.dev'
const failed='Could not establish a direct connection. Try the same Wi-Fi network or another network, then create a new invitation.'
const closed='Connection lost. Create a new invitation to reconnect.'
const errors={
  4400:failed,
  4401:closed,
  4404:'Invitation unavailable. Check the code or ask for a new invitation.',
  4408:'Invitation expired. Create a new one.',
  4429:'Too many connection attempts. Wait a minute and try again.'
}

export function pairingCode(text){
  const code=text.toUpperCase().replace(/[\s-]/g,'')
  return /^[A-HJ-NP-Z2-9]{12}$/.test(code)?code:''
}

async function verification(pc){
  const fingerprints=[pc.localDescription,pc.remoteDescription].map(({sdp})=>{
    const fingerprint=sdp.match(/^a=fingerprint:sha-256 ([0-9a-f:]+)\r?$/im)?.[1]
    if(!fingerprint) throw new Error('Missing fingerprint')
    return fingerprint.toUpperCase()
  })
  const text=new TextEncoder().encode(fingerprints.sort().join('\n'))
  const digest=await crypto.subtle.digest('SHA-256',text)
  return String(new DataView(digest).getUint32(0)%1000000).padStart(6,'0')
}

async function gather(pc){
  if(pc.iceGatheringState==='complete') return
  await new Promise(resolve=>{
    const finish=()=>{
      clearTimeout(timer)
      pc.onicegatheringstatechange=null
      resolve()
    }
    const timer=setTimeout(finish,4000)
    pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete') finish()}
  })
}

// Every paired tool has this channel, even if media negotiation stalls or fails.
function monitor(channel,checking,timeout){
  const interval=10000
  const pending=new Map()
  let sequence=0,missed=0,paused=false,lastReply=Date.now()
  function pause(value){
    if(paused===value) return
    paused=value
    checking(value)
  }
  function send(type,id){
    if(channel.readyState==='open') channel.send(JSON.stringify({type,id}))
  }
  function probe(){
    if(channel.bufferedAmount) return
    pending.set(++sequence,Date.now())
    send('ping',sequence)
  }
  function receive({data}){
    if(typeof data!=='string'||data.length>100) return
    let message
    try{message=JSON.parse(data)}catch{return}
    if(!Number.isSafeInteger(message?.id)) return
    if(message.type==='ping') return send('pong',message.id)
    if(message.type!=='pong'||!pending.has(message.id)) return
    const sent=pending.get(message.id)
    for(const id of pending.keys()) if(id<=message.id) pending.delete(id)
    if(Date.now()-sent>=2*interval) return
    missed=0
    lastReply=Date.now()
    pause(false)
  }
  function check(){
    pending.clear()
    pause(true)
    probe()
  }
  function resume(){
    if(!document.hidden&&Date.now()-lastReply>=2*interval) check()
  }
  // Count actual timer turns so a sleeping tab gets a chance to recheck.
  const timer=setInterval(()=>{
    if(++missed>=6) return timeout()
    if(Date.now()-lastReply>=2*interval) pause(true)
    probe()
  },interval)
  channel.addEventListener('message',receive)
  document.addEventListener('visibilitychange',resume)
  return {check,stop(){
    clearInterval(timer)
    channel.removeEventListener('message',receive)
    document.removeEventListener('visibilitychange',resume)
  }}
}

export function connect(code,events){
  // Older tabs cannot echo the probe ID. Require both tabs to update.
  const approval='verified:jeerovan-v9'
  const ws=code?new WebSocket(service+'/v1/join','jv.'+code):new WebSocket(service+'/v1/create')
  let pc,channels,ended=false,confirmed=false,peerConfirmed=false,ready=false,verifying=false
  let timer,health,openCount=0
  function deadline(ms,reason){
    clearTimeout(timer)
    timer=setTimeout(()=>close(reason),ms)
  }
  function close(reason){
    if(ended) return
    ended=true
    clearTimeout(timer)
    health?.stop()
    ws.close()
    if(channels) for(const channel of Object.values(channels)) channel.close()
    pc?.close()
    events.end(reason)
  }
  function start(){
    if(ready||ended||!confirmed||!peerConfirmed) return
    clearTimeout(timer)
    ready=true
    events.ready(channels,pc)
    health=monitor(channels.media,events.checking,()=>close(closed))
    if(pc.iceConnectionState==='disconnected') health.check()
  }
  function confirm(){
    if(ended||!verifying||confirmed) return
    if(!allOpen()) return close(closed)
    confirmed=true
    for(const channel of Object.values(channels)) channel.send(approval)
    start()
  }
  function allOpen(){
    return channels&&Object.values(channels).every(channel=>channel.readyState==='open')
  }
  async function opened(){
    if(ended||++openCount!==Object.keys(channels).length) return
    ws.close()
    try{
      const digits=await verification(pc)
      if(ended) return
      verifying=true
      deadline(120000,'Verification timed out. Create a new invitation.')
      events.verify(digits)
    }catch{close(failed)}
  }
  function stream(name,id){
    const channel=pc.createDataChannel(name,{ordered:true,negotiated:true,id})
    channel.binaryType='arraybuffer'
    channel.onclose=channel.onerror=()=>close(verifying?closed:failed)
    channel.onopen=opened
    // Messages are ordered within a stream only. Prefix each with the
    // device approval so the first update can never overtake it.
    channel.addEventListener('message',event=>{
      event.stopImmediatePropagation()
      if(event.data!==approval) return close('Update both tabs and create a new invitation.')
      peerConfirmed=true
      start()
    },{once:true})
    channel.onmessage=()=>close(failed)
    return channel
  }
  function prepare(){
    events.pairing()
    deadline(25000,failed)
    pc=new RTCPeerConnection({bundlePolicy:'max-bundle',iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
    channels={
      transfer:stream('files',0),clipboard:stream('clipboard',1),
      whiteboard:stream('whiteboard',2),media:stream('media',3),translator:stream('translator',4)
    }
    pc.oniceconnectionstatechange=()=>{
      if(pc.iceConnectionState==='failed') close(ready?closed:failed)
      if(!ended&&pc.iceConnectionState==='disconnected') health?.check()
    }
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed') close(ready?closed:failed)
    }
  }
  async function describe(description){
    await pc.setLocalDescription(description)
    await gather(pc)
    if(!ended) ws.send(JSON.stringify(pc.localDescription))
  }
  async function signal(message){
    if(ended) return
    switch(message.type){
      case 'invite':
        deadline(message.seconds*1000,errors[4408])
        return events.invite(message.code,message.seconds)
      case 'joined': return prepare()
      case 'paired':
        prepare()
        return describe(await pc.createOffer())
      case 'offer':
      case 'answer':
        if(/\btyp\s+relay\b/i.test(message.sdp)) return close(failed)
        await pc.setRemoteDescription(message)
        if(message.type==='offer') return describe(await pc.createAnswer())
        return
      default: close(failed)
    }
  }
  deadline(12000,'Pairing service unavailable. Please try again.')
  let queue=Promise.resolve()
  ws.onmessage=({data})=>{
    queue=queue.then(()=>signal(JSON.parse(data))).catch(()=>close(failed))
  }
  ws.onclose=e=>{
    // A normal close after the exchange is intentional, even while ICE connects.
    if(e.code!==1000&&!allOpen()) close(errors[e.code]||'Pairing service unavailable. Check your connection and try again.')
  }
  return {confirm,close}
}
