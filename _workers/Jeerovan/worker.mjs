import {DurableObject} from 'cloudflare:workers'

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const lifetime=300
const deny=status=>new Response(null,{status})
function upgrade(client,protocol){
  const headers=protocol?{'Sec-WebSocket-Protocol':protocol}:{}
  return new Response(null,{status:101,webSocket:client,headers})
}
function reject(code,protocol){
  const [client,socket]=Object.values(new WebSocketPair())
  socket.accept()
  socket.close(code)
  return upgrade(client,protocol)
}

export default {
  async fetch(request,env){
    if(!env.ORIGINS.split(' ').includes(request.headers.get('Origin'))) return deny(403)
    const {pathname}=new URL(request.url)
    if(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket') return deny(400)
    const create=pathname==='/v1/create'
    const protocol=request.headers.get('Sec-WebSocket-Protocol')
    if(!create && pathname!=='/v1/join') return deny(404)
    if(create?protocol!==null:!/^jv\.[A-HJ-NP-Z2-9]{12}$/.test(protocol)) return deny(400)
    const key=request.headers.get('CF-Connecting-IP')||'local'
    if(!(await env['Jeerovan-Client'].limit({key})).success ||
       !(await env['Jeerovan-Traffic'].limit({key:'rooms'})).success) return reject(4429,protocol)
    const code=create?Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>alphabet[n%32]).join(''):protocol.slice(3)
    // The invitation stays out of request URLs. Only the Worker can create a room.
    const room=env['Jeerovan-Rooms'].getByName(code)
    return room.fetch(request,{headers:{Upgrade:'websocket','X-Code':code}})
  }
}

export class Room extends DurableObject {
  async fetch(request){
    const create=new URL(request.url).pathname==='/v1/create'
    const code=request.headers.get('X-Code')
    const peers=this.ctx.getWebSockets()
    const host=peers[0]
    const state=host?.deserializeAttachment()
    if(create){
      if(peers.length) return reject(4404)
      await this.ctx.storage.setAlarm(Date.now()+lifetime*1000)
    }else if(peers.length!==1||state.step!=='waiting'||state.until<=Date.now()){
      return reject(4404,'jv.'+code)
    }
    const [client,socket]=Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(socket)
    if(create){
      socket.serializeAttachment({step:'waiting',until:Date.now()+lifetime*1000})
      socket.send(JSON.stringify({type:'invite',code,seconds:lifetime}))
    }else{
      host.serializeAttachment({...state,step:'offer'})
      socket.serializeAttachment({...state,step:'paired'})
      socket.send('{"type":"joined"}')
      host.send('{"type":"paired"}')
    }
    return upgrade(client,create?null:'jv.'+code)
  }

  // Only one data-channel offer and one answer pass through this room.
  // ICE candidates are gathered into each description before it is sent.
  webSocketMessage(socket,data){
    const {step,until}=socket.deserializeAttachment()
    if(Date.now()>=until) return this.finish(4408)
    if(typeof data!=='string'||data.length>16384||!['offer','answer'].includes(step)) return this.finish(4400)
    let message
    try{message=JSON.parse(data)}catch{return this.finish(4400)}
    const sdp=message?.sdp
    if(message?.type!==step||typeof sdp!=='string'||!sdp.startsWith('v=0\r\n')||
       !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp)||
       (sdp.match(/^m=/gm)||[]).length!==1||/\btyp\s+relay\b/i.test(sdp)) return this.finish(4400)
    const peer=this.ctx.getWebSockets().find(item=>item!==socket)
    if(!peer) return this.finish(4401)
    peer.send(JSON.stringify({type:step,sdp}))
    if(step==='answer') return this.finish(1000)
    socket.serializeAttachment({step:'sent',until})
    peer.serializeAttachment({step:'answer',until})
  }
  webSocketClose(){return this.finish(4401)}
  webSocketError(){return this.finish(4401)}
  alarm(){return this.finish(4408)}
  finish(code){
    for(const socket of this.ctx.getWebSockets()){
      socket.serializeAttachment({step:'closed'})
      socket.close(code)
    }
    return this.ctx.storage.deleteAlarm()
  }
}
