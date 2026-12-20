// Assemble packets on their native timeline before resampling. Resampling
// individual packets can double or drop a sample at each packet boundary.
// An integer-second origin keeps adjacent windows on the same sample grid.
export async function windowSamples(media,start,end,signal,rate,channels) {
  const first=Math.floor(start/rate),offset=start-first*rate
  const context=new OfflineAudioContext(channels,offset+end-start,rate)
  const last=Math.min(media.duration,end/rate)
  let source
  function schedule() {
    if(!source) return
    const node=context.createBufferSource()
    node.buffer=source
    node.connect(context.destination)
    node.start()
  }
  for await(const {buffer,timestamp} of media.parts(Math.max(0,first),last)) {
    signal.throwIfAborted()
    const {sampleRate,numberOfChannels}=buffer
    const position=Math.round((timestamp-media.origin-first)*sampleRate)
    if(position+buffer.length<=0) continue
    if(sampleRate!==source?.sampleRate || numberOfChannels!==source.numberOfChannels) {
      schedule()
      source=context.createBuffer(numberOfChannels,Math.ceil(context.length*sampleRate/rate),sampleRate)
    }
    if(position>=source.length) break
    for(let c=0;c<numberOfChannels;c++)
      source.copyToChannel(buffer.getChannelData(c).subarray(Math.max(0,-position)),c,Math.max(0,position))
  }
  schedule()
  const audio=await context.startRendering()
  signal.throwIfAborted()
  return Array.from({length:channels},(_,c)=>audio.getChannelData(c).slice(offset))
}
