import {GifReader} from '../../vendor/omggif-1.0.10/omggif.js'

self.onmessage=async ({data:file})=>{
  try {
    const gif=new GifReader(new Uint8Array(await file.arrayBuffer()))
    const count=gif.numFrames(), {width,height}=gif
    if (!count || !width || !height || width*height>16000000) throw new Error('Unsupported GIF dimensions.')
    if (count>240 || width*height*count>60000000) throw new Error('Choose a smaller GIF with up to 240 frames and 60 million total pixels.')
    const pixels=new Uint8ClampedArray(width*height*4)
    const scale=Math.min(1,1024/Math.max(width,height),Math.sqrt(24000000/(width*height*count)))
    const w=Math.max(1,Math.floor(width*scale)),h=Math.max(1,Math.floor(height*scale))
    for (let i=0;i<count;i++) {
      const info=gif.frameInfo(i)
      if (info.width+info.x>width || info.height+info.y>height) throw new Error('Invalid GIF frame.')
      const previous=info.disposal===3 ? pixels.slice() : null
      gif.decodeAndBlitFrameRGBA(i,pixels)
      const output=new Uint32Array(w*h)
      const source=new Uint32Array(pixels.buffer)
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        output[y*w+x]=source[Math.floor((y+.5)*height/h)*width+Math.floor((x+.5)*width/w)]
      }
      self.postMessage({w,h,output,delay:Math.max(20,info.delay*10),count,once:gif.loopCount()===null},[output.buffer])
      if (previous) pixels.set(previous)
      if (info.disposal===2) {
        for (let y=info.y;y<info.y+info.height;y++) source.fill(0,y*width+info.x,y*width+info.x+info.width)
      }
    }
  } catch (error) { self.postMessage({error:error.message || 'Unable to open this GIF.'}) }
}
