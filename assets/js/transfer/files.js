// Reliable, ordered WebRTC channel. A receiver acknowledges only data it has
// consumed, so a slow disk also limits how far the sender can read ahead.
const packet=16*1024,block=256*1024,windowBytes=2*1024*1024
export const memoryLimit=256*1024*1024
export const total=files=>files.reduce((n,file)=>n+file.size,0)

function valid(files){
  return Array.isArray(files)&&files.length>0&&files.length<=64&&files.every(f=>
    typeof f?.name==='string'&&f.name.length>0&&f.name.length<=255&&
    Number.isSafeInteger(f.size)&&f.size>=0)&&Number.isSafeInteger(total(files))
}
function safeName(name){
  return name.replace(/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'_').trim()||'download'
}

export function transfers(channel,events){
  let job,queue=Promise.resolve(),queued=0,disposed=false
  function send(type,extra={},id=job.id){
    if(channel.readyState==='open') channel.send(JSON.stringify({type,id,...extra}))
  }
  function finish(message,results){
    const previous=job
    job=null
    if(previous?.writer) previous.writer.abort().catch(()=>{})
    events.end(message,results)
  }
  function cancel(message='Transfer cancelled.'){
    if(!job) return
    send('cancel')
    finish(message)
  }
  function offer(files){
    if(job||!valid(files)) return
    const id=Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,'0')).join('')
    job={id,state:'offered',files}
    send('offer',{files:files.map(({name,size})=>({name,size}))})
  }
  async function accept(handle){
    const current=job
    if(current?.state!=='incoming') return
    if(!handle&&total(current.files)>memoryLimit) return
    if(handle){
      const writer=await handle.createWritable()
      if(current!==job) return writer.abort()
      current.writer=writer
    }
    Object.assign(current,{state:'receiving',index:0,bytes:0,received:0,parts:[],results:[]})
    events.progress(0)
    send('accept')
  }
  async function pump(){
    const current=job
    if(current?.state!=='sending'||current.busy) return
    current.busy=true
    try{
      while(job===current&&current.index<current.files.length&&
          current.sent-current.ack<windowBytes&&channel.bufferedAmount<block*2){
        const file=current.files[current.index]
        if(current.offset<file.size){
          const data=await file.slice(current.offset,current.offset+block).arrayBuffer()
          if(job!==current) return
          if(!data.byteLength) throw new Error('File unavailable')
          for(let i=0;i<data.byteLength;i+=packet) channel.send(data.slice(i,i+packet))
          current.sent+=data.byteLength
          current.offset+=data.byteLength
        }
        if(current.offset===file.size){
          send('file')
          current.index++
          current.offset=0
        }
      }
    }catch{
      if(job===current) cancel('Could not read or send the file. Try choosing it again.')
    }finally{current.busy=false}
  }

  async function receive(data){
    const current=job
    if(data instanceof ArrayBuffer){
      if(current?.state!=='receiving') return // cancelled data already in flight
      const file=current.files[current.index]
      const size=data.byteLength
      if(!size||size>packet||current.bytes+size>file.size) return cancel('Unexpected file size.')
      if(current.writer) await current.writer.write(data)
      else current.parts.push(data)
      if(current!==job) return
      current.bytes+=size
      current.received+=size
      if(current.bytes%block===0||current.bytes===file.size){
        events.progress(current.received)
        send('ack',{bytes:current.received})
      }
      return
    }
    if(typeof data!=='string'||data.length>48000) return channel.close()
    const message=JSON.parse(data)
    const {type,id}=message
    if(typeof id!=='string'||id.length!==36) return channel.close()
    if(type==='offer'){
      if(current) return send('cancel',{},id)
      if(!valid(message.files)) return channel.close()
      const files=message.files.map(f=>({name:safeName(f.name),size:f.size}))
      job={id,files,state:'incoming'}
      return events.incoming(files)
    }
    if(!current||id!==current.id) return
    if(type==='cancel') return finish('The other device declined or cancelled the transfer.')
    if(type==='accept'&&current.state==='offered'){
      Object.assign(current,{state:'sending',sent:0,ack:0,offset:0,index:0})
      events.progress(0)
      pump()
      return
    }
    if(type==='ack'&&current.state==='sending'){
      if(!Number.isSafeInteger(message.bytes)||message.bytes<current.ack||message.bytes>current.sent) return channel.close()
      current.ack=message.bytes
      events.progress(current.ack)
      pump()
      return
    }
    if(type==='file'&&current.state==='receiving'){
      const file=current.files[current.index]
      if(current.bytes!==file.size) return cancel('Incomplete file. Try again.')
      if(current.writer){
        await current.writer.close()
        current.writer=null
        if(current!==job) return
      }else{
        current.results.push({name:file.name,blob:new Blob(current.parts,{type:'application/octet-stream'})})
      }
      current.parts=[]
      current.bytes=0
      if(++current.index===current.files.length){
        send('done')
        return finish(current.results.length?'Files received. Save them before closing or reloading this tab.':'File saved to disk.',current.results)
      }
      return
    }
    if(type==='done'&&current.state==='sending'&&current.index===current.files.length&&current.ack===current.sent){
      return finish('Transfer complete.')
    }
    channel.close()
  }
  channel.bufferedAmountLowThreshold=block
  channel.onbufferedamountlow=pump
  channel.onmessage=({data})=>{
    const size=typeof data==='string'?data.length:data.byteLength
    queued+=size
    if(queued>windowBytes*2) return channel.close()
    queue=queue.then(()=>{if(!disposed) return receive(data)}).catch(()=>cancel('Could not receive the files. Check storage and try again.'))
      .finally(()=>{queued-=size})
  }
  return {offer,accept,cancel,dispose(){
    disposed=true
    channel.onmessage=channel.onbufferedamountlow=null
    if(job) finish('Transfer interrupted.')
  }}
}
