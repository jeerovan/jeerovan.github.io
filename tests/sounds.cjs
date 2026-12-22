const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const server=require('./server.cjs')
async function run(browser,base) {
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(/^https:/,route=>route.abort())
  const button=name=>page.getByRole('button',{name,exact:true})
  const layout=async()=>{
    for(const width of [320,390,1100]) {
      await page.setViewportSize({width,height:844})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
    }
  }
  await page.goto(base+'/')
  await page.locator('.choice[href="/sound-library/"]').click()
  await button('Sleep').click()
  const tracks=page.locator('.sound-layer')
  assert(await tracks.count()>=2)
  await button('Play mix').click()
  await button('Pause mix').waitFor()
  await tracks.first().getByRole('slider').press('Home')
  assert.equal(await tracks.first().getByRole('slider').inputValue(),'0')
  await button('Pause mix').click()
  await button('Save settings').click()
  await button('Clear').click()
  assert.equal(await tracks.count(),0)
  await button('Restore saved').click()
  assert.equal(await tracks.first().getByRole('slider').inputValue(),'0')
  await page.selectOption('.mix-timer','5')
  await button('Play mix').click()
  await page.evaluate(()=>{
    const now=Date.now
    Date.now=()=>now()+301000
    document.dispatchEvent(new Event('visibilitychange'))
    Date.now=now
  })
  await page.getByText('Sleep timer finished.').waitFor()
  assert.equal(await page.inputValue('.mix-timer'),'0')
  await page.selectOption('.mix-length','10')
  const [d]=await Promise.all([page.waitForEvent('download'),button('Download WAV').click()])
  const wave=require('node:fs').readFileSync(await d.path())
  assert.equal(wave.length,44+44100*4*10)
  assert(wave.subarray(10000).some(v=>v!==0))
  await page.fill('.sound-query','rain')
  await button('Search').click()
  await page.getByText(/Sound search is unavailable/).waitFor()
  await page.route('https://api.openverse.org/**',route=>{
    const clip={license:'cc0',source:'freesound',title:'Bells',creator:'Test',
      url:'https://cdn.freesound.org/previews/1/123.mp3',foreign_landing_url:'https://freesound.org/people/test/sounds/123/'}
    return route.fulfill({json:{results:[clip,{...clip,license:'by-nc'},{...clip,url:'http://example.com/bad.mp3'}]}})
  })
  await page.route('https://cdn.freesound.org/**',route=>route.fulfill({body:wave,contentType:'audio/wav'}))
  await button('Search').click()
  // Hold a real, decodable fixture halfway through the response. Edge can only
  // add the layer once the test releases the remaining audio.
  await page.evaluate(()=>{
    const request=window.fetch
    let known=false
    window.fetch=async(url,options)=>{
      const response=await request(url,options)
      if(!String(url).startsWith('https://cdn.freesound.org/')) return response
      const data=new Uint8Array(await response.arrayBuffer())
      const headers={'Content-Type':'audio/wav'}
      if(known) headers['Content-Length']=data.length
      known=true
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(data.subarray(0,data.length/2))
          options.signal.addEventListener('abort',()=>controller.error(options.signal.reason),{once:true})
          window.finishTransfer=()=>{
            controller.enqueue(data.subarray(data.length/2))
            controller.close()
          }
        }
      }),{headers})
    }
  })
  const progress=page.locator('.sound-results progress')
  const notice=page.locator('.sound-results [role=status]')
  const before=await tracks.count()
  await button('Add to mix').click()
  await notice.filter({hasText:/882\.02 KB/}).waitFor()
  assert.equal(await progress.getAttribute('value'),null)
  assert.equal(await tracks.count(),before)
  await button('Cancel').click()
  await page.locator('.sound-results progress:visible').waitFor({state:'hidden'})
  assert.equal(await tracks.count(),before)
  await button('Add to mix').click()
  await notice.filter({hasText:/50%/}).waitFor()
  assert.equal(await progress.evaluate(el=>el.position),.5)
  assert(await button('Add to mix').isDisabled())
  assert.equal(await tracks.count(),before)
  await layout()
  await page.evaluate(()=>window.finishTransfer())
  await tracks.filter({hasText:'Bells'}).waitFor()
  await notice.filter({hasText:/Added to mix/}).waitFor()
  assert(!await progress.isVisible())
  assert(await button('Add to mix').isEnabled())
  assert.equal(await tracks.count(),before+1)
  await button('Download MP3').click()
  await notice.filter({hasText:/50%/}).waitFor()
  const [download]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>window.finishTransfer())])
  assert.equal(download.suggestedFilename(),'Bells.mp3')
  assert.equal(require('node:fs').statSync(await download.path()).size,wave.length)
  assert.equal(await tracks.count(),before+1)
  await page.route('https://cdn.freesound.org/**',r=>r.abort())
  await button('Add to mix').click()
  await notice.filter({hasText:/Preview unavailable/}).waitFor()
  assert(!await progress.isVisible())
  assert(await button('Add to mix').isEnabled())
  assert.equal(await tracks.count(),before+1)
  console.log('Per-result download progress with and without total size, cancellation and retry passed')
  assert.equal(await page.locator('.sound-results strong').count(),1)
  await page.setInputFiles('.sounds input[type=file]',{name:'local.wav',mimeType:'audio/wav',buffer:wave})
  await tracks.filter({hasText:'local.wav'}).waitFor()
  await layout()
  console.log('Offline presets, volume, playback, WAV content, local import, outage and mobile layouts passed')
  await button('Open in Audio Cutter').click()
  await page.locator('#au-name').filter({hasText:'Ambient mix'}).waitFor()
  await page.goBack()
  await button('Use in Video Maker').click()
  await page.getByText(/Ambient mix ready/).waitFor()
  await page.locator('#vm-example').click()
  await page.locator('[data-panel=sound]').click()
  await page.locator('#vm-track').filter({hasText:'Ambient mix'}).waitFor()
  console.log('Audio and video editor handoffs passed')
  assert.deepEqual(errors,[])
}
;(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch({channel:'msedge'})
  try {await run(browser,'http://127.0.0.1:'+server.address().port)}
  finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
