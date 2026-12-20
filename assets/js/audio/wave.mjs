export function waveHeader(samples,channels,rate) {
  const header=new DataView(new ArrayBuffer(44))
  const write=(i,s)=>{for(let n=0;n<s.length;n++) header.setUint8(i+n,s.charCodeAt(n))}
  const size=samples*channels*2
  write(0,'RIFF')
  header.setUint32(4,36+size,true)
  write(8,'WAVEfmt ')
  header.setUint32(16,16,true)
  header.setUint16(20,1,true)
  header.setUint16(22,channels,true)
  header.setUint32(24,rate,true)
  header.setUint32(28,rate*channels*2,true)
  header.setUint16(32,channels*2,true)
  header.setUint16(34,16,true)
  write(36,'data')
  header.setUint32(40,size,true)
  return header.buffer
}
