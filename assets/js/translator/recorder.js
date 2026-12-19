// Send short mono blocks, keeping silence detection off the UI thread.
class PhraseRecorder extends AudioWorkletProcessor {
  constructor() {
    super()
    this.block=new Float32Array(2048)
    this.pos=0
    this.frames=0
    this.voice=0
    this.quiet=0
    this.port.onmessage=()=>this.finish()
  }
  finish() {
    if(this.done) return
    this.done=true
    if(this.pos) this.port.postMessage(this.block.slice(0,this.pos))
    this.port.postMessage({done:true,heard:this.voice>=sampleRate*.12})
  }
  process(inputs) {
    if(this.done) return false
    const samples=inputs[0]?.[0]
    if(!samples) return true
    for(const value of samples) {
      this.block[this.pos++]=value
      if(this.pos!==this.block.length) continue
      let energy=0
      for(const v of this.block) energy+=v*v
      this.frames+=this.pos
      if(Math.sqrt(energy/this.pos)>.012) {
        this.voice+=this.pos
        this.quiet=0
      } else this.quiet+=this.pos
      this.port.postMessage(this.block,[this.block.buffer])
      this.block=new Float32Array(2048)
      this.pos=0
      if(this.frames>=sampleRate*15 || this.quiet>=sampleRate*(this.voice>=sampleRate*.12?1.25:7)) {
        this.finish()
        return false
      }
    }
    return true
  }
}
registerProcessor('phrase-recorder',PhraseRecorder)
