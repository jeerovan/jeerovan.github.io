import {waveHeader} from '../audio/wave.mjs'

export const types=['Rain','Ocean','Fireplace','Birdsong','Breeze','Thunder','White noise','Brown noise']
export const scenes={
  Sleep:[['Rain',55],['Brown noise',23],['Thunder',20]],
  Focus:[['Breeze',30],['Fireplace',55]],
  Relax:[['Ocean',62],['Birdsong',38]]
}

// Synthesize an independent, repeatable sound bed per stereo channel. Blend the
// tail into the head so the noise and slow filters never jump at the loop point.
export function generate(name) {
  const rate=24000,length=rate*14,blend=rate/2
  const sound=new AudioBuffer({numberOfChannels:2,length,sampleRate:rate})
  for(let ch=0;ch<2;ch++) {
    const wave=new Float32Array(length+blend)
    let seed=7927+types.indexOf(name)*253+ch
    function random() {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      return seed/4294967296
    }
    let bass=0,mid=0,rumble=0,spark=0
    for(let i=0;i<wave.length;i++) {
      const n=2*random()-1,t=i/rate
      bass+=.025*(n-bass)
      mid+=.32*(n-mid)
      rumble+=.003*(bass-rumble)
      const swell=.5+.5*Math.cos(.9*t+.28*Math.sin(2.7*t))
      switch(name) {
        case 'Rain':
          wave[i]=.23*mid+.047*n+.31*bass
          break
        case 'Ocean':
          wave[i]=(.32+.68*swell)*(1.75*bass+.21*mid*swell)
          break
        case 'Breeze':
          wave[i]=(bass-rumble)*(.65+.7*swell)+.035*mid
          break
        case 'Thunder': {
          const hit=(t+2)%7
          wave[i]=Math.min(1,hit*20)*Math.exp(-hit*1.25)*(6*rumble+1.25*bass+.1*mid)
          break
        }
        case 'Fireplace':
          spark=random()<.0008 ? .3+random()*.58 : spark*.992
          wave[i]=.53*bass+.04*mid+spark*n
          break
        case 'White noise':wave[i]=.16*n;break
        case 'Brown noise':wave[i]=3*rumble+.43*bass;break
        case 'Birdsong':wave[i]=bass*.13;break
      }
    }
    if(name==='Birdsong'||name==='Rain') {
      const bird=name==='Birdsong'
      for(let k=0;k<(bird?19:320);k++) {
        const start=Math.floor(random()*(length-rate*.45))
        const span=Math.floor(rate*(bird ? .12+.23*random() : .018+.04*random()))
        const freq=(bird?1800:450)+random()*1400
        let phase=0
        for(let j=0;j<span;j++) {
          const u=j/span
          phase+=2*Math.PI*(freq+(bird?550*Math.sin(u*5):350*u))/rate
          wave[start+j]+=(bird ? .15 : .048)*Math.sin(phase)*Math.sin(Math.PI*u)**2
        }
      }
    }
    const data=sound.getChannelData(ch)
    for(let i=0;i<length;i++) {
      const mix=Math.min(1,i/blend)
      data[i]=Math.tanh(i<blend?wave[i]*mix+wave[length+i]*(1-mix):wave[i])
    }
  }
  return sound
}

function attach(ctx,target,layer) {
  const node=ctx.createBufferSource(),gain=ctx.createGain()
  node.buffer=layer.buffer
  node.loop=true
  gain.gain.value=layer.volume/100
  node.connect(gain).connect(target)
  node.start()
  return {node,gain}
}
export function engine() {
  let context,output
  const nodes=new Map()
  function add(layer) {
    if(context) nodes.set(layer,attach(context,output,layer))
  }
  function remove(layer) {
    const pair=nodes.get(layer)
    if(!pair) return
    pair.node.stop()
    pair.gain.disconnect()
    nodes.delete(layer)
  }
  return {
    add,remove,
    level(layer) {
      const pair=nodes.get(layer)
      if(pair) pair.gain.gain.setTargetAtTime(layer.volume/100,context.currentTime,.015)
    },
    async play(layers) {
      if(!context) {
        context=new AudioContext()
        output=context.createDynamicsCompressor()
        output.connect(context.destination)
        layers.forEach(add)
      }
      await context.resume()
    },
    pause(){return context?.suspend()},
    close(){
      nodes.clear()
      context?.close().catch(()=>{})
      context=output=null
    }
  }
}

export async function render(layers,seconds) {
  const ctx=new OfflineAudioContext(2,44100*seconds,44100)
  const output=ctx.createDynamicsCompressor(),fade=ctx.createGain()
  output.connect(fade).connect(ctx.destination)
  fade.gain.setValueAtTime(1,seconds-.15)
  fade.gain.linearRampToValueAtTime(0,seconds)
  for(const l of layers) attach(ctx,output,l)
  return ctx.startRendering()
}
export function waveFile(buffer) {
  const pcm=new Int16Array(buffer.length*2)
  for(let c=0;c<2;c++) {
    const channel=buffer.getChannelData(c)
    for(let i=0;i<channel.length;i++) pcm[i*2+c]=Math.round(Math.max(-1,Math.min(1,channel[i]))*32767)
  }
  return new File([waveHeader(buffer.length,2,buffer.sampleRate),pcm],'Ambient mix.wav',{type:'audio/wav'})
}
