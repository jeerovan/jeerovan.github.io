// The recorder sends mono PCM to the page and leaves its audio output silent.
class VoiceInput extends AudioWorkletProcessor {
  constructor() {
    super()
    this.running=true
    this.paused=false
    this.chunk=new Int16Array(sampleRate)
    this.position=this.used=this.peak=0
    this.port.onmessage=({data})=>{
      if(data==='stop') this.finish()
      else {
        this.paused=data==='pause'
        if(this.paused) this.flush()
        this.port.postMessage({paused:this.paused,position:this.position})
      }
    }
  }
  flush() {
    if(!this.used) return
    const pcm=this.chunk.slice(0,this.used)
    this.used=0
    this.port.postMessage({pcm,position:this.position},[pcm.buffer])
  }
  finish() {
    this.flush()
    this.running=false
    this.port.postMessage({done:true})
  }
  process([channels]) {
    if(!this.running||this.paused||!channels[0]) return this.running
    const input=channels[0]
    for(let i=0;i<input.length;i++) {
      const sample=Math.max(-32768,Math.min(32767,Math.round(input[i]*32768)))
      this.chunk[this.used++]=sample
      this.peak=Math.max(this.peak,Math.abs(sample))
      this.position++
      if(this.position%(sampleRate/20)===0) {
        this.port.postMessage({peak:this.peak,position:this.position})
        this.peak=0
      }
      if(this.used===this.chunk.length) this.flush()
      if(this.position>=5400*sampleRate) {this.finish();break}
    }
    return this.running
  }
}
registerProcessor('voice-input',VoiceInput)
