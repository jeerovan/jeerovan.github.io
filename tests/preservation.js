// Deliberately restricted to the fixed synthetic fixture. No user file input or release path.
import {PDFDocument,PDFName,degrees} from '../assets/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'
import {openPdf,renderPage} from '../assets/js/pdf/reader.js'

const signal = new AbortController().signal
const fixture = await (await fetch('./baseline/review.pdf')).blob()

async function copy(numbers) {
  const src = await PDFDocument.load(await fixture.arrayBuffer())
  const dst = await PDFDocument.create({updateMetadata:false})
  const pages = src.getPages()
  const links = []
  // Strip source references before copying so the page copier cannot follow them into an omitted page.
  for (const n of numbers) {
    const list = pages[n-1].node.Annots()
    for (let i=0; i < (list?.size() || 0); i++) {
      const annot = list.lookup(i)
      const dest = annot.lookup(PDFName.of('Dest'))
      if (!dest) continue
      const target = numbers.indexOf(pages.findIndex(p=>p.ref === dest.get(0)) + 1)
      if (target < 0) throw new Error('Missing target')
      if (dest.get(1).toString() !== '/Fit') throw new Error('Unsupported destination')
      links.push({from:numbers.indexOf(n),index:i,target})
      annot.delete(PDFName.of('Dest'))
    }
  }
  const copied = await dst.copyPages(src,numbers.map(n=>n-1))
  copied.forEach((p,i)=>{
    if (numbers[i] === 5) p.setRotation(degrees((p.getRotation().angle + 90)%360))
    dst.addPage(p)
  })
  for (const link of links) {
    copied[link.from].node.Annots().lookup(link.index).set(PDFName.of('Dest'),
      dst.context.obj([copied[link.target].ref,'Fit']))
  }
  return new Blob([await dst.save()],{type:'application/pdf'})
}

async function inspect(doc,number,turns) {
  const page = await doc.getPage(number)
  const text = (await page.getTextContent()).items.map(item=>[item.str,item.transform])
  const canvas = await renderPage(doc,{number,turns},signal)
  const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))]
  canvas.width = 0
  return JSON.stringify([page.view,(page.rotate+turns*90)%360,text,hash])
}

export async function preservation(check) {
  let blocked = false
  try {await copy([1])} catch (e) {blocked = e.message === 'Missing target'}
  check('Split losing the internal link is refused',blocked)
  const input = await openPdf(fixture,signal)
  // Place the scan first to exercise renumbering the destination from page 2 to page 3.
  const plan = [5,1,2]
  const blob = await copy(plan)
  const output = await openPdf(blob,signal)
  try {
    check('Output page count',output.numPages===plan.length)
    for (const [i,n] of plan.entries()) {
      check('Page ' + n + ' geometry, rotation, text positions and pixels',
        await inspect(input,n,n===5 ? 1 : 0) === await inspect(output,i+1,0))
    }
    const [internal] = await (await output.getPage(2)).getAnnotations()
    check('Remapped destination',await output.getPageIndex(internal.dest[0]) === 2)
    const [external] = await (await output.getPage(3)).getAnnotations()
    check('External URI preserved',external.url==='https://example.org/')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'preservation.pdf'
    link.textContent = 'Inspect synthetic copy'
    document.querySelector('main').append(link)
  } finally {
    await input.loadingTask.destroy()
    await output.loadingTask.destroy()
  }
}
