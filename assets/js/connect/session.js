// Only pairing uses Cloudflare. The application gets an ordered RTCDataChannel
// once both people have checked the DTLS fingerprints on their screens.
export const preview=['http://127.0.0.1:8080','http://localhost:8080'].includes(location.origin)
const service=preview
  ?'wss://jeerovan-dev.tojeevansingh.workers.dev'
  :'wss://jeerovan.tojeevansingh.workers.dev'
const failed='Could not establish a direct connection. Try the same Wi-Fi network or another network, then create a new invitation.'
const closed='The other device disconnected. Create a new invitation to reconnect.'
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

export function connect(code,events){
  const ws=code?new WebSocket(service+'/v1/join','jv.'+code):new WebSocket(service+'/v1/create')
  let pc,channel,ended=false,confirmed=false,peerConfirmed=false,ready=false,verifying=false
  let timer
  function deadline(ms,reason){
    clearTimeout(timer)
    timer=setTimeout(()=>close(reason),ms)
  }
  function close(reason){
    if(ended) return
    ended=true
    clearTimeout(timer)
    ws.close()
    channel?.close()
    pc?.close()
    events.end(reason)
  }
  function start(){
    if(ready||ended||!confirmed||!peerConfirmed) return
    clearTimeout(timer)
    ready=true
    channel.onmessage=null
    events.ready(channel)
  }
  function confirm(){
    if(ended||!verifying||confirmed) return
    if(channel.readyState!=='open') return close(closed)
    confirmed=true
    channel.send('verified')
    start()
  }
  function prepare(){
    events.pairing()
    deadline(25000,failed)
    pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
    channel=pc.createDataChannel('jeerovan-v1',{ordered:true,negotiated:true,id:0})
    channel.binaryType='arraybuffer'
    channel.onclose=channel.onerror=()=>close(verifying?closed:failed)
    pc.oniceconnectionstatechange=()=>{
      if(pc.iceConnectionState==='failed') close(ready?closed:failed)
      if(ready&&pc.iceConnectionState==='disconnected') deadline(15000,closed)
      if(ready&&['connected','completed'].includes(pc.iceConnectionState)) clearTimeout(timer)
    }
    channel.onmessage=({data})=>{
      if(data!=='verified'||peerConfirmed) return close(failed)
      peerConfirmed=true
      start()
    }
    channel.onopen=async()=>{
      ws.close()
      try{
        const digits=await verification(pc)
        if(ended) return
        verifying=true
        deadline(120000,'Verification timed out. Create a new invitation.')
        events.verify(digits)
      }catch{close(failed)}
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
    if(e.code!==1000&&channel?.readyState!=='open') close(errors[e.code]||'Pairing service unavailable. Check your connection and try again.')
  }
  return {confirm,close}
}
