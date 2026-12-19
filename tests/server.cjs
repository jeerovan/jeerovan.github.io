// Loopback only. Run from the repository root.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml'}
types['.xml'] = 'application/xml; charset=utf-8'
types['.txt'] = 'text/plain; charset=utf-8'
types['.ico'] = 'image/x-icon'
types['.png'] = 'image/png'
types['.woff2'] = 'font/woff2'
const server = http.createServer((req,res) => {
  const url = new URL(req.url,'http://localhost')
  if (/^\/(?:sample-large-image\.jpg|sample-digitally-signed\.pdf|to-buggers\.mp4|[^/]*\.hei[cf])$/i.test(url.pathname)) return res.writeHead(404).end()
  if (['/image','/pdf','/collage-maker','/favicon','/qr-scanner','/qr-generator','/word-counter','/color-picker','/gif-maker','/signature-maker','/invoice-generator','/meme-generator','/barcode-generator','/audio-cutter','/resume-builder','/video-maker','/text-compare','/ocr','/translator','/pdf-and-image-converter','/tests'].includes(url.pathname)) {
    return res.writeHead(301,{Location:url.pathname+'/'}).end()
  }
  const filename = path.resolve('.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''))
  if (!filename.startsWith(process.cwd()+path.sep) || url.pathname.includes('/.')) return res.writeHead(403).end()
  fs.readFile(filename,(err,data) => {
    if (err) return res.writeHead(404).end()
    res.writeHead(200, {'Content-Type':types[path.extname(filename)] || 'application/octet-stream'})
    res.end(data)
  })
})
if (require.main === module) server.listen(8080,'127.0.0.1')
module.exports = server
