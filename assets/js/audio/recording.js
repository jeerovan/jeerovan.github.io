import {rate,frames} from './timeline.mjs'

const MiB=1024*1024
export function budget() {
  return ((navigator.deviceMemory<=4 || matchMedia('(pointer:coarse)').matches)?160:512)*MiB
}
function duration(file,signal) {
  return new Promise(resolve=>{
    const media=new Audio()
    const url=URL.createObjectURL(file)
    const finish=()=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',finish)
      media.onloadedmetadata=media.onerror=null
      const seconds=media.duration
      media.removeAttribute('src')
      media.load()
      URL.revokeObjectURL(url)
      resolve(seconds)
    }
    const timer=setTimeout(finish,3500)
    signal.addEventListener('abort',finish,{once:true})
    media.onloadedmetadata=media.onerror=finish
    media.preload='metadata'
    media.src=url
  })
}

export async function decode(file,signal,limit=budget()) {
  const tooLarge='This recording needs too much memory. Choose a shorter file or try on a desktop.'
  if(!file.size) throw Error('This file is empty. Choose an audio recording.')
  if(file.size>budget()/2 || limit<=0) throw Error(tooLarge)
  const seconds=await duration(file,signal)
  signal.throwIfAborted()
  if(Number.isFinite(seconds) && seconds*rate*8>limit) throw Error(tooLarge)
  const data=await file.arrayBuffer()
  signal.throwIfAborted()
  let audio
  try {
    const decoder=new OfflineAudioContext(2,1,rate)
    audio=await decoder.decodeAudioData(data)
  } catch {
    throw Error('Could not read this recording. Try a playable MP3 or WAV file.')
  }
  signal.throwIfAborted()
  if(audio.numberOfChannels>2) throw Error('Choose a mono or stereo recording.')
  if(audio.length*audio.numberOfChannels*4>limit) throw Error(tooLarge)
  if(audio.length<frames(.01)) throw Error('Choose audio at least 10 ms long.')
  return audio
}

// A small original phrase lets visitors try the editor without a file.
export function example() {
  const buffer=new AudioBuffer({numberOfChannels:1,length:frames(12),sampleRate:rate})
  const data=buffer.getChannelData(0)
  const notes=[0,4,7,12,11,7,4,2,5,9,12,16,14,9,7,5,4,7,11,14,12,7,4,0]
  notes.forEach((note,i)=>{
    const omega=2*Math.PI*261.63*2**(note/12)
    for(let j=0;j<frames(.5);j++) {
      const t=j/rate,amp=Math.min(1,t*160)*Math.exp(-7*t)*Math.min(1,(.5-t)*40)
      data[frames(i*.5)+j]=amp*(.58*Math.sin(omega*t)+.18*Math.sin(2*omega*t)+.09*Math.sin(3*omega*t))
    }
  })
  return buffer
}
