// Keep expensive image analysis off the UI thread. One worker per scan.
importScripts('../../vendor/jsqr-1.4.0/jsQR.js')

self.onmessage = ({data:{data,width,height}}) => {
  const code = self.jsQR(data,width,height,{inversionAttempts:'attemptBoth'})
  self.postMessage(code ? code.data : null)
}
