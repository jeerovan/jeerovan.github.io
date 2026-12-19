// Local Edge regression tests for shared correction and both export paths.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const server=require('./server.cjs')
const dir=path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})
const file=name=>path.join(dir,name)

async function test(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:1366,height:930},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('request',r=>{
    if(new URL(r.url()).origin!==base || r.method()!=='GET') errors.push(r.method()+' '+r.url().slice(0,100))
  })
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(12000)
  const $=s=>page.locator(s)
  const click=s=>$(s).click()
  const control=k=>$('[data-pc="'+k+'"]')
  let synthetic=true
  const shot=name=>page.screenshot({path:file(name+'.png')})
  const idle=()=>page.waitForFunction(()=>!document.querySelector('#page-count').closest('fieldset').disabled)
  const pageEdit=async sel=>{await click(sel);await idle()}
  const save=async (sel,name)=>{
    const [dl]=await Promise.all([page.waitForEvent('download'),click(sel)])
    await dl.saveAs(file(name))
    return fs.readFileSync(file(name))
  }
  const find=async id=>{
    await click(id)
    await control('find').click()
    assert.match(await control('status').textContent(),/Suggested/)
    await $('.pc-result canvas').waitFor()
  }
  const apply=async()=>{
    await control('apply').click()
    await $('.pc-dialog').waitFor({state:'detached'})
    await idle()
  }
  const result=async()=>{
    await click('#generate')
    await page.waitForFunction(()=>document.querySelector('#abort-output').hidden)
    assert.match(await $('#documents [role=status]').textContent(),/^1 of 1 files verified/,await $('#outputs').textContent())
  }
  const uploadPhoto=async input=>{
    await page.evaluate(async selector=>{
      const c=Object.assign(document.createElement('canvas'),{width:800,height:600})
      const ctx=c.getContext('2d')
      ctx.fillStyle='#232829'
      ctx.fillRect(0,0,800,600)
      ctx.beginPath()
      ctx.moveTo(120,60)
      ctx.lineTo(680,120)
      ctx.lineTo(740,540)
      ctx.lineTo(70,500)
      ctx.closePath()
      ctx.fillStyle='white'
      ctx.fill()
      ctx.clip()
      for(const [color,x,y] of [['red',0,0],['lime',580,0],['blue',0,395],['orange',580,395]]) {
        ctx.fillStyle=color
        ctx.fillRect(x,y,220,210)
      }
      ctx.fillStyle='#194a42'
      ctx.font='bold 42px Georgia'
      ctx.rotate(.08)
      ctx.fillText('Field notes',300,224)
      ctx.fillRect(235,260,375,7)
      ctx.fillRect(235,302,275,6)
      const blob=await new Promise(resolve=>c.toBlob(resolve))
      const transfer=new DataTransfer()
      transfer.items.add(new File([blob],'paper.png',{type:blob.type}))
      const picker=document.querySelector(selector)
      picker.files=transfer.files
      picker.dispatchEvent(new Event('change',{bubbles:true}))
    },input)
  }
  const inspect=buffer=>page.evaluate(async data=>{
    const blob=new Blob([Uint8Array.from(atob(data),s=>s.charCodeAt(0))])
    const img=await createImageBitmap(blob)
    const c=Object.assign(document.createElement('canvas'),{width:img.width,height:img.height})
    const ctx=c.getContext('2d')
    ctx.drawImage(img,0,0)
    const colors=[[.08,.08],[.92,.08],[.92,.92],[.08,.92]].map(([x,y])=>
      Array.from(ctx.getImageData(c.width*x,c.height*y,1,1).data).slice(0,3))
    return {w:c.width,h:c.height,colors}
  },buffer.toString('base64'))

  try {
    await page.goto(base+'/image-editor/')
    const geometry=await page.evaluate(async()=>{
      const {orient,validCorners,fullFrame,projection,rectify}=await import('/assets/js/image/perspective.js')
      const points=[[.12,.07],[.91,.15],[.95,.98],[.03,.9]]
      const [a,b,c,d,e,f,g,h]=projection(points)
      const mapped=fullFrame().map(([u,v])=>[(a*u+b*v+c)/(g*u+h*v+1),(d*u+e*v+f)/(g*u+h*v+1)])
      const close=p=>p.every(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1])<1e-10)
      const turns=[0,1,2,3].every(i=>close(orient(orient({points,ratio:1.5},i),-i).points))
      const source=Object.assign(document.createElement('canvas'),{width:16,height:16})
      const ctx=source.getContext('2d')
      ctx.fillStyle='red'
      ctx.fillRect(0,0,8,16)
      const half=await rectify(source,{points:[[.03125,0],[.96875,0],[.96875,1],[.03125,1]]},new AbortController().signal)
      const rgba=Array.from(half.getContext('2d').getImageData(7,7,1,1).data)
      const controller=new AbortController()
      controller.abort()
      const canceled=await rectify(source,{points},controller.signal).catch(e=>e.name)
      return [close(mapped),turns,validCorners(points),validCorners([points[0],points[3],points[1],points[2]]),rgba,canceled]
    })
    assert.deepEqual(geometry,[true,true,true,false,[255,0,0,128],'AbortError'])
    console.log('Projective mapping, rotation, invalid corners, transparent sampling and cancellation passed')
    await uploadPhoto('.editor input[type=file]')
    await click('#fit')
    await $('#download').waitFor()
    await find('#image-perspective')
    await shot('desktop')
    const top=$('.pc-pin').first()
    const before=await top.getAttribute('aria-label')
    await top.press('Shift+ArrowRight')
    assert.notEqual(await top.getAttribute('aria-label'),before)
    const p=await top.boundingBox()
    await page.mouse.move(p.x+22,p.y+22)
    await page.mouse.down()
    await page.mouse.move(p.x+52,p.y+46,{steps:4})
    await $('.pc-lens').waitFor()
    await page.mouse.up()
    await page.keyboard.press('Escape')
    assert.ok(await $('#download').isVisible())
    await find('#image-perspective')
    await apply()
    assert.ok(await $('#download').isHidden())
    await click('#fit')
    const corrected=await inspect(await save('#download','corrected.png'))
    assert.ok(Math.abs(corrected.w-671)<9 && Math.abs(corrected.h-443)<9,JSON.stringify(corrected))
    assert.deepEqual(corrected.colors,[[255,0,0],[0,255,0],[255,165,0],[0,0,255]])
    await click('#rotate')
    await click('#fit')
    const rotated=await inspect(await save('#download','rotated.png'))
    assert.equal(rotated.h,corrected.w)
    assert.deepEqual(rotated.colors,[corrected.colors[3],...corrected.colors.slice(0,3)])
    await click('#image-perspective')
    await control('remove').click()
    assert.equal(await $('.editor [name=width]').inputValue(),'600')
    await click('#reset')
    // A corner can move while the longest opposite sides stay unchanged.
    // Never short-circuit to the original bytes in that case.
    await click('#image-perspective')
    for(let i=0;i<12;i++) await top.press('Shift+ArrowRight')
    for(let i=0;i<6;i++) await top.press('Shift+ArrowDown')
    await apply()
    await click('#fit')
    const sameSize=await inspect(await save('#download','same-size.png'))
    assert.deepEqual([sameSize.w,sameSize.h],[800,600])
    assert.deepEqual(sameSize.colors[0],[255,0,0])
    await click('#reset')
    await find('#image-perspective')
    for(const [width,height] of [[320,700],[390,844],[768,940],[640,320]]) {
      await page.setViewportSize({width,height})
      assert.ok(await $('.pc-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.offsetWidth<=innerWidth),'Dialog overflow '+width)
      if(width===390 || width===320) await shot('mobile'+width)
    }
    await page.setViewportSize({width:390,height:844})
    await control('reset').tap()
    const client=await page.context().newCDPSession(page)
    const pin=await top.boundingBox()
    const touch=async(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]})
    await touch('touchStart',pin.x+22,pin.y+22)
    await touch('touchMove',pin.x+62,pin.y+47)
    await touch('touchEnd')
    await client.detach()
    await page.waitForFunction(()=>parseFloat(document.querySelector('.pc-pin').style.left)>5)
    await control('find').tap()
    await control('ratio').selectOption({label:'Square'})
    await apply()
    assert.equal(await $('.editor [name=width]').inputValue(),await $('.editor [name=height]').inputValue())
    await click('#image-add-text')
    await click('#fit')
    await $('#download').waitFor()
    assert.ok(await $('#image-pdf').isVisible())
    console.log('Image adjustment, verified pixels, re-edit, reset, rotation, mobile sizes and text passed')
    await page.setViewportSize({width:1280,height:920})
    await page.goto(base+'/pdf-editor/')
    await uploadPhoto('#photo-files')
    await $('#page-view canvas').waitFor()
    await find('#page-perspective')
    await control('ratio').selectOption({label:'Square'})
    await apply()
    assert.match(await $('#page-state').textContent(),/Perspective corrected/)
    await $('#order').check()
    await result()
    const photoPDF=await save('#outputs button.primary','photo.pdf')
    assert.ok(photoPDF.length>500)
    await pageEdit('#undo')
    assert.equal(await $('#outputs section').count(),0)
    assert.ok(!await $('#order').isChecked())
    assert.doesNotMatch(await $('#page-state').textContent(),/Perspective corrected/)
    await click('#pages-pane summary')
    await $('#thumbnails canvas').first().waitFor()
    const pdf=await page.evaluate(async()=>{
      const {PDFDocument,PDFName,PDFString,rgb}=await import('/assets/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
      const doc=await PDFDocument.create()
      const first=doc.addPage([600,400])
      first.drawRectangle({x:48,y:35,width:500,height:310,color:rgb(.85,.92,.99)})
      first.drawText('First original',{x:140,y:200,size:32})
      const second=doc.addPage([360,600])
      second.drawText('Keep searchable',{x:40,y:290,size:24})
      second.node.set(PDFName.of('Annots'),doc.context.obj([
        doc.context.register(doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[40,290,150,310],Dest:[first.ref,'Fit']})),
        doc.context.register(doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[155,290,245,310],
          A:{S:'URI',URI:PDFString.of('https://example.org/')}}))
      ]))
      return Array.from(await doc.save())
    })
    await $('#pdf-file').setInputFiles({name:'mixed.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf)})
    await idle()
    await page.waitForFunction(()=>document.querySelector('#analysis-progress').textContent.includes('2 of 2'))
    await pageEdit('#turn')
    await click('#page-perspective')
    assert.match(await control('note').textContent(),/selectable text/)
    await control('ratio').selectOption({label:'Square'})
    await apply()
    await $('.loaded #page-view canvas').waitFor()
    const size=el=>[el.width,el.height]
    assert.deepEqual(await $('#page-view canvas').evaluate(size),[800,800])
    await page.waitForFunction(()=>{const c=document.querySelector('#thumbnails canvas');return c && c.width===c.height})
    await shot('mixed')
    await result()
    const output=await save('#outputs button.primary','mixed.pdf')
    const read=buffer=>page.evaluate(async data=>{
      const {openPdf}=await import('/assets/js/pdf/reader.js')
      const doc=await openPdf(new Blob([Uint8Array.from(atob(data),s=>s.charCodeAt(0))]),new AbortController().signal)
      const result=[]
      for(let i=1;i<=doc.numPages;i++) {
        const p=await doc.getPage(i)
        if(i===2) {
          const links=await p.getAnnotations()
          if(links.length!==2 || await doc.getPageIndex(links[0].dest[0])!==0 || links[1].url!=='https://example.org/') throw Error('Page links changed')
        }
        result.push([p.view[2],p.view[3],(await p.getTextContent()).items.map(t=>t.str).join('')])
      }
      await doc.loadingTask.destroy()
      return result
    },buffer.toString('base64'))
    assert.deepEqual(await read(output),[[600,600,''],[360,600,'Keep searchable']])
    const [a,b]= (await read(photoPDF))[0]
    assert.ok(Math.abs(a-b)<1e-5)
    await pageEdit('#next')
    await pageEdit('#prev')
    await pageEdit('#undo')
    assert.deepEqual(await $('#page-view canvas').evaluate(size),[800,1200])
    await pageEdit('#undo')
    await result()
    assert.deepEqual(await save('#outputs button.primary','undo.pdf'),Buffer.from(pdf))
    console.log('Photo PDFs, mixed page fidelity, thumbnails, navigation, undo and original bytes passed')
    await $('#pdf-file').setInputFiles(file('photo.pdf'))
    await idle()
    await click('#page-perspective')
    await control('ratio').selectOption({label:'A4 · portrait'})
    await apply()
    await result()
    const [[w,h]]=await read(await save('#outputs button.primary','one-scan.pdf'))
    assert.ok(Math.abs(w/h-1/Math.SQRT2)<.002)
    await page.locator('details').filter({has:$('#page-edge')}).locator('summary').click()
    await $('#page-edge').fill('400')
    const exported=await inspect(await save('#save-page','page.png'))
    assert.ok(Math.abs(exported.w/exported.h-1/Math.SQRT2)<.005)
    await click('#page-perspective')
    await control('remove').click()
    await idle()
    assert.doesNotMatch(await $('#page-state').textContent(),/Perspective corrected/)
    synthetic=false
    if(fs.existsSync('sample-digitally-signed.pdf')) {
      await $('#pdf-file').setInputFiles('sample-digitally-signed.pdf')
      await idle()
      assert.match(await $('.pdf-error').textContent(),/signature/i)
    }
    for(const name of ['sample-large-image.jpg','NVME.HEIC']) {
      if(!fs.existsSync(name)) continue
      await page.goto(base+'/image-editor/')
      await $('.editor input[type=file]').setInputFiles(name)
      await click('#image-perspective')
      await control('ratio').selectOption({label:'A4 · portrait'})
      await apply()
      await click('#fit')
      await $('#download').waitFor()
      const w=+await $('.editor [name=width]').inputValue(),h=+await $('.editor [name=height]').inputValue()
      assert.ok(w*h<=16777216 && w>1000 && Math.abs(w/h-1/Math.SQRT2)<.001)
      console.log(name,'verified at',w,h)
    }
    console.log('Single-page PDF correction, aspect ratio and PNG handoff passed')
    assert.deepEqual(errors,[])
  } catch(e) {
    if(synthetic) {
      await shot('failure')
      console.log(await page.locator('[role=alert]:visible, [role=status]:visible').allTextContents())
    }
    throw e
  }
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try {await test(browser)} finally {await browser.close();server.close()}
})
