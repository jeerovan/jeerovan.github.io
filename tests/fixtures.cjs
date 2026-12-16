// Synthetic inputs only. Generate outside the published tree.
const { PDFDocument, PDFName, degrees, rgb } = require('pdf-lib')
const { createHash } = require('node:crypto')
const { writeFileSync, mkdirSync } = require('node:fs')
const path = require('node:path')

module.exports = async function fixtures(page, dir) {
  mkdirSync(dir, { recursive: true })
  const hashes = {}
  function save(name, data) {
    writeFileSync(path.join(dir, name), data)
    hashes[name] = createHash('sha256').update(data).digest('hex')
  }
  const names = ['highlights-' + 'long-name-'.repeat(9) + '.jpg', 'alpha.png', 'hills.png', 'large.jpg', 'scan.jpg']
  for (const [i, name] of names.entries()) {
    const data = await page.evaluate(i => {
      const canvas = document.createElement('canvas')
      canvas.width = i === 3 ? 5000 : i === 4 ? 400 : 1200
      canvas.height = i === 3 ? 3200 : i === 4 ? 600 : 800
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = i === 4 ? 'white' : i === 2 ? '#ffce84' : '#96c5c0'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = 'white'
      ctx.beginPath()
      ctx.arc(760, 260, 120, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#18514a'
      if (i === 4) {
        ctx.font = '24px Helvetica, Arial'
        ctx.fillText('Scan 5', 42, 100)
      } else {
        ctx.beginPath()
        ctx.moveTo(0, 640)
        ctx.lineTo(450, 220)
        ctx.lineTo(1200, 800)
        ctx.lineTo(0, 800)
        ctx.fill()
        if (i === 1) ctx.clearRect(0, 0, 160, 160)
      }
      return canvas.toDataURL(i === 1 || i === 2 ? 'image/png' : 'image/jpeg').split(',')[1]
    }, i)
    save(name, Buffer.from(data, 'base64'))
  }
  const jpeg = require('node:fs').readFileSync(path.join(dir, names[0]))
  const exif = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000','hex')
  save('portrait.jpg', Buffer.concat([jpeg.subarray(0,2), exif, jpeg.subarray(2)]))
  const doc = await PDFDocument.create({ updateMetadata: false })
  const pages = Array.from({length:12}, () => doc.addPage([400,600]))
  const scan = await doc.embedJpg(new Uint8Array(require('node:fs').readFileSync(path.join(dir, names[4]))))
  for (const [i, p] of pages.entries()) {
    const n = i + 1
    if (n === 3) continue
    if (n === 5) {
      p.drawImage(scan, {x:0, y:0, width:400, height:600})
      p.drawText('Scan 5', {x:42, y:500, opacity:0, size:24})
      p.setRotation(degrees(90))
      continue
    }
    const title = n < 3 ? 'Electricity bill' : n < 7 ? 'Appliance invoice' : n < 11 ? 'Insurance renewal' : 'School circular'
    p.drawText(title + ' / ' + n, {x:40, y:500, size:22, color:rgb(.12,.33,.28)})
  }
  const link = (p, action) => p.node.set(PDFName.of('Annots'), doc.context.obj([
    doc.context.register(doc.context.obj({
      Type:'Annot', Subtype:'Link', Rect:[40,495,240,528], ...action
    }))
  ]))
  link(pages[0], {Dest:[pages[1].ref,'Fit']})
  link(pages[1], {A:{S:'URI', URI:require('pdf-lib').PDFString.of('https://example.org/')}})
  save('review.pdf', await doc.save())
  doc.getForm().createTextField('Sample').addToPage(pages[0])
  save('form.pdf', await doc.save())
  // This tests the signature flag, not cryptographic validation.
  doc.catalog.lookup(PDFName.of('AcroForm')).set(PDFName.of('SigFlags'),doc.context.obj(3))
  save('signature-flag.pdf', await doc.save())
  save('broken.pdf', Buffer.from('%PDF-1.7\ninvalid'))
  writeFileSync(path.join(dir,'sha256.json'), JSON.stringify(hashes,null,2))
  return names.map(name => path.join(dir,name))
}
