// ZXing's one-dimensional readers are already bundled for barcode print verification.
import {BitArray,EAN13Reader,EAN8Reader} from '../../vendor/barcode/codec.mjs'

const readers=[new EAN13Reader(),new EAN8Reader()]
function line(pixels) {
  let low=255,high=0
  for(const n of pixels) {
    low=Math.min(low,n)
    high=Math.max(high,n)
  }
  if(high-low<30) return
  const bits=new BitArray(pixels.length+64)
  const threshold=(high+low)/2
  for(let i=0;i<pixels.length;i++) if(pixels[i]<threshold) bits.set(32+i)
  for(let pass=0;pass<2;pass++) {
    for(const reader of readers) {
      try {return reader.decodeRow(0,bits,null).getText()} catch { /* Try the other format or orientation. */ }
    }
    bits.reverse()
  }
}

function scan({width:w,height:h,data},deep) {
  for(const slope of deep?[0,-.24,.24,-.52,.52,-.85,.85]:[0]) {
    for(const vertical of [false,true]) {
      const width=vertical?h:w,height=vertical?w:h
      const pixels=new Uint8Array(width)
      const count=deep?25:9
      for(let i=0;i<count;i++) {
        const center=height*(.5+(i%2?1:-1)*Math.ceil(i/2)/count)
        for(let x=0;x<width;x++) {
          const y=Math.floor(center+(x-width/2)*slope)
          const j=4*(vertical?x*w+y:y*w+x)
          pixels[x]=y<0||y>=height?255:(data[j]+2*data[j+1]+data[j+2])>>2
        }
        const code=line(pixels)
        if(code) return code
      }
    }
  }
  return null
}
self.onmessage=e=>self.postMessage(scan(e.data.pixels,e.data.deep))
