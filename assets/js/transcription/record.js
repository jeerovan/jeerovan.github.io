import {clock} from './model.mjs'

export async function record(get,signal) {
  const stream=await navigator.mediaDevices.getUserMedia({audio:true})
  let timer,recorder,stop
  try {
    signal.throwIfAborted()
    recorder=new MediaRecorder(stream)
    const chunks=[]
    const started=performance.now()
    let size=0
    const update=()=>get('elapsed').textContent='Recording · '+clock((performance.now()-started)/1000)
    stop=()=>{if(recorder.state!=='inactive') recorder.stop()}
    const done=new Promise((resolve,reject)=>{
      recorder.ondataavailable=({data})=>{
        if(data.size) chunks.push(data)
        size+=data.size
        if(size>=128*1024*1024) stop()
      }
      recorder.onerror=()=>reject(Error('The microphone stopped working. Try recording again.'))
      recorder.onstop=resolve
      signal.addEventListener('abort',stop,{once:true})
      recorder.start(1000)
    })
    timer=setInterval(update,500)
    update()
    get('stop').disabled=false
    get('stop').onclick=stop
    await done
    signal.throwIfAborted()
    const type=chunks[0]?.type || recorder.mimeType
    const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm'
    return new File(chunks,['Recording.'+ext],{type})
  } finally {
    clearInterval(timer)
    stream.getTracks().forEach(track=>track.stop())
    if(get('stop').onclick===stop) get('stop').onclick=null
  }
}
