import {GIFEncoder,quantize,applyPalette} from '../../vendor/gifenc-1.0.3/gifenc.esm.js'

const gif = GIFEncoder()
self.onmessage = ({data})=>{
  const {pixels,width,height,delay,repeat,colors,last,transparent} = data
  const palette = quantize(pixels,colors-Number(transparent),{format:'rgb444'})
  const index = applyPalette(pixels,palette,'rgb444')
  if (transparent) {
    palette.unshift([0,0,0])
    for (let i=0;i<index.length;i++) index[i]=pixels[i*4+3]<128 ? 0 : index[i]+1
  }
  gif.writeFrame(index,width,height,{palette,delay,repeat,transparent,transparentIndex:0,dispose:transparent ? 2 : 1})
  if (last) gif.finish()
  const bytes = gif.bytesView()
  if (last) self.postMessage({bytes},[bytes.buffer])
  else self.postMessage({size:bytes.length})
}
