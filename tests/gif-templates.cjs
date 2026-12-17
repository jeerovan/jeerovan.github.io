// Run with the same Edge, FFmpeg and Playwright setup as gif.cjs.
const {chromium}=require('playwright-core')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const server=require('./server.cjs')
const dir=path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})

function animation(ext,options,size='96x64',rate=4) {
  const target=path.join(dir,'motion.'+ext)
  const inputs=['red','lime'].flatMap(c=>['-f','lavfi','-i','color=c='+c+':s='+size+':r='+rate+':d=0.5'])
  execFileSync('ffmpeg',['-v','error','-y',...inputs,'-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0',...options,target])
  return fs.readFileSync(target)
}
async function run(browser) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('request',r=>{
    if(r.url().startsWith('http') && (new URL(r.url()).origin!==base || r.method()!=='GET')) errors.push(r.url())
  })
  const click=s=>page.click(s)
  const dialog='#gif-template-preview'
  const ok='#gif-import-apply'
  const status=dialog+' [role=status]'
  const file=async (buffer,expected=true,name='misleading.bin')=>{
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('[data-import-template]:visible')])
    await chooser.setFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(buffer)})
    await page.waitForSelector(ok+':enabled,'+status+'[data-kind=error]')
    assert.equal(await page.isEnabled(ok),expected,await page.textContent(status))
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  const save=async selector=>{
    const [d]=await Promise.all([page.waitForEvent('download'),click(selector)])
    return fs.readFileSync(await d.path())
  }
  const reset=()=>click('#gif-reset')
  const pixel=async t=>{
    await page.fill('#gif-position',String(t))
    return page.locator('.gif-monitor canvas').evaluate(c=>[...c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data])
  }
  await page.goto(base+'/gif-maker/')
  for(const bad of ['unsupported','{bad JSON','<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.org/1.png"/></svg>']) {
    await file(bad,false,'picture.png')
    await click('#gif-import-cancel')
  }
  await file('<svg width="60" height="50" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="50" fill="red"/></svg>')
  await click(ok)
  assert((await pixel(0))[0]>200)
  await click('.gif-motion summary')
  const prop=name=>'#gif-text [data-prop='+name+']'
  assert(await page.isHidden('#gif-text textarea'))
  for(const k of ['speed','amount','color','accent','thickness','aspect','ease']) assert(await page.isHidden(prop(k)),k)
  assert(await page.isVisible(prop('crop')))
  assert.equal(await page.locator(prop('effect')+' option[value=glow]').count(),0)
  await page.selectOption(prop('effect'),'bounce')
  assert(await page.isVisible(prop('speed')))
  await reset()
  console.log('Unsupported input, SVG safety, sniffing and capability controls passed.')
  for (const type of ['png','jpeg','webp']) {
    const encoded=await page.evaluate(type=>{
      const c=document.createElement('canvas')
      const ctx=c.getContext('2d')
      ctx.fillStyle='red'
      ctx.fillRect(0,0,c.width,c.height)
      return c.toDataURL('image/'+type).split(',')[1]
    },type)
    await file(Buffer.from(encoded,'base64'))
    assert(await page.isHidden('#gif-import-play'))
    assert.equal(await page.locator('.import-fields input').count(),0)
    await click(ok)
    assert((await pixel(0))[0]>180)
    await reset()
  }
  const media=[
    ['GIF',animation('gif',[])],
    ['APNG',animation('apng',['-plays','0','-f','apng'])],
    ['Animated WebP',animation('webp',['-c:v','libwebp_anim','-loop','0'])],
    ['MP4',animation('mp4',['-c:v','libx264','-pix_fmt','yuv420p'])]
  ]
  for(const [format,buffer] of media) {
    await file(buffer)
    assert((await page.textContent('#gif-import-title')).startsWith(format))
    await click(ok)
    const last=+await page.getAttribute('#gif-position','max')
    assert(last>0)
    assert((await pixel(0))[0]>190,format+' start')
    assert((await pixel(last))[1]>190,format+' end')
    if (await page.isHidden(prop('speed'))) await click('.gif-motion summary')
    assert(await page.isVisible(prop('speed')))
    await click('#gif-create')
    await page.waitForSelector('#gif-result:visible')
    assert((await save('#gif-download')).length>100)
    if(format==='GIF') {
      const template=await save('#gif-save-layer')
      await reset()
      await file(template)
      await click(ok)
      assert((await pixel(0))[0]>190 && (await pixel(last))[1]>190)
    }
    await reset()
    console.log(format+' overlay preview and export passed.')
  }
  // Three decoded overlays exceed the pixel budget. Only two are in use.
  const large=animation('gif',[],'600x600',24)
  await click('#gif-blank')
  for(let i=0;i<3;i++) {
    await file(large)
    await click(ok)
    assert(await page.isHidden(dialog),await page.textContent(status))
    if (i===0) await click('#gif-text [data-delete]')
  }
  await click('#gif-undo')
  assert.equal(await page.locator('.track-name').count(),1)
  assert((await pixel(0))[0]>190)
  await click('#gif-redo')
  assert.equal(await page.locator('.track-name').count(),2)
  await reset()
  await click('#gif-blank')
  await click('.gif-presets button:has-text("Neon glow")')
  await page.fill('#gif-text textarea','Editable')
  await file(media[0][1])
  await click(ok)
  const portable=await save('#gif-save-layers')
  const project=await save('#gif-save')
  assert(!portable.includes(Buffer.from('Blank canvas')))
  await reset()
  // The last two bytes of this binary length form one UTF-8 character.
  const headerSize=0xc280,originalSize=portable.readUInt32BE()
  const padded=Buffer.concat([portable.subarray(0,4+originalSize),Buffer.alloc(headerSize-originalSize,32),
    portable.subarray(4+originalSize)])
  padded.writeUInt32BE(headerSize)
  for (const source of [padded,portable,project]) {
    await click('#gif-blank')
    await file(source)
    assert(await page.isHidden('.import-fields'))
    await click(ok)
    assert.equal(await page.locator('.track-name').count(),2)
    await click('.track-name:has-text("Editable")')
    assert.equal(await page.inputValue('#gif-text textarea'),'Editable')
    assert.equal(await page.locator(prop('effect')+' option[value=glow]').count(),1)
    assert.equal(await page.inputValue(prop('effect')),'glow')
    assert(await page.isHidden(prop('crop')))
    await click('#gif-undo')
    assert(await page.isHidden('#gif-text'))
    await click('#gif-redo')
    assert.equal(await page.locator('.track-name').count(),2)
    await reset()
  }
  console.log('Native layers, media remapping, editable text, project sources, template export and undo passed.')
  const fixed=k=>({a:0,k})
  const ks={a:fixed([0,0]),p:fixed([48,32]),s:fixed([100,100]),o:fixed(100),r:fixed(0)}
  const vector={v:'5.10.0',ip:0,op:10,fr:10,w:96,h:64,assets:[],layers:[
    {ty:4,ind:1,ip:0,op:10,st:0,sr:1,ks,shapes:[
      {ty:'rc',d:1,s:fixed([80,50]),p:fixed([0,0]),r:fixed(1)},
      {ty:'fl',c:fixed([1,0,0,1]),o:fixed(100),r:1}
    ]}
  ]}
  await file(JSON.stringify({...vector,assets:[{p:'https://example.org/photo.png'}]}),false)
  await click('#gif-import-cancel')
  const message={...vector,fonts:{list:[{fName:'Arial',fFamily:'Arial',fStyle:'Regular',ascent:72}]},layers:[
    {ty:5,ind:1,ip:0,op:10,st:0,sr:1,ks,t:{
      d:{k:[{t:0,s:{t:'Hi',f:'Arial',s:20,j:2,tr:0,lh:24,ls:0,fc:[1,1,1]}}]},
      p:{},m:{g:1,a:fixed([0,0])},a:[]}}]}
  await file(JSON.stringify(message))
  assert.equal(await page.inputValue('.import-fields input[type=text]'),'Hi')
  await page.fill('.import-fields input[type=text]','Test')
  await click('#gif-import-refresh')
  await page.waitForSelector(ok+':enabled')
  await click(ok)
  assert(await page.isHidden('#gif-text textarea'))
  assert(await page.locator('.gif-monitor canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v)))
  await reset()
  const {zip}=await import('../assets/js/favicon/zip.js')
  const archive=zip({'manifest.json':JSON.stringify({version:'2',animations:[{id:'vector'}]}),'a/vector.json':JSON.stringify(vector)})
  for (const source of [JSON.stringify(vector),Buffer.from(await archive.arrayBuffer())]) {
    await file(source)
    await page.screenshot({path:path.join(dir,'lottie.png')})
    assert.equal(await page.locator('.import-fields input').count(),1)
    await page.locator('.import-fields input[type=color]').evaluate(el=>{
      el.value='#00ff00'
      el.dispatchEvent(new Event('input',{bubbles:true}))
    })
    assert(await page.isDisabled(ok))
    await click('#gif-import-refresh')
    await click(ok)
    assert((await pixel(0))[1]>180)
    await reset()
  }
  console.log('Local Lottie JSON, dotLottie, static color editing and blocked linked assets passed.')
  assert.deepEqual(errors,[])
}
chromium.launch({channel:'msedge',args:['--no-proxy-server']}).then(async browser=>{
  try { await run(browser) } finally { await browser.close(); server.close() }
})
