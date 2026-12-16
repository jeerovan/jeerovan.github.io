// One decode per worker. Terminating releases the WebAssembly heap as well as the source.
import createDecoder from '../../vendor/libheif-js-1.23.7/libheif-bundle.mjs'

self.onmessage = async ({data}) => {
  try {
    const lib = await createDecoder()
    const decoder = new lib.HeifDecoder()
    const images = decoder.decode(new Uint8Array(data))
    if (images.length !== 1) throw new Error('Expected a single image')
    const image = images[0]
    const width = image.get_width()
    const height = image.get_height()
    if (width < 1 || height < 1 || width * height > 50000000) {
      self.postMessage({error:'This HEIC exceeds the fallback decoder limit. Export a smaller JPEG or PNG.'})
      return
    }
    const pixels = new ImageData(width,height)
    const result = await new Promise(resolve => image.display(pixels,resolve))
    if (!result) throw new Error('Decode failed')
    self.postMessage({pixels},[pixels.data.buffer])
  } catch {
    self.postMessage({error:'Cannot decode this HEIC. Try a still JPEG or PNG copy.'})
  }
}
