const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const server=require('./server.cjs')
const dir=process.argv[2]
const file=name=>path.resolve(dir,name)
const {execFileSync}=require('node:child_process')
const ff=(...args)=>execFileSync('ffmpeg',['-loglevel','error','-y',...args],{maxBuffer:32*1024*1024})

async function test(key,route,files,action) {
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const requests=[],errors=[]
  const page=await browser.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.method()!=='GET' || r.postData()) errors.push(r.url())})
  page.on('dialog',d=>d.accept())
  await page.context().route(/^https?:/,r=>{
    const url=r.request().url()
    if(url.startsWith(base+'/')) return r.continue()
    if(!files.has(url)) {errors.push(url);return r.abort()}
    requests.push(url)
    return r.fulfill({path:file(files.get(url)),headers:{'Access-Control-Allow-Origin':'*'}})
  })
  const base='http://127.0.0.1:'+server.address().port
  const root=page.locator('.'+key),get=id=>root.locator('[data-local="'+id+'"]')
  const click=id=>get(id).click(),status=root.locator('[role=status]')
  const consent=()=>root.locator('dialog [value=ok]').click()
  async function idle(allowError=false) {
    await get('cancel').waitFor({state:'hidden',timeout:180000})
    if(!allowError) assert.notEqual(await status.getAttribute('data-kind'),'error',await status.innerText())
    assert.deepEqual(errors,[])
  }
  async function open(name,allowError=false) {
    await root.locator('input[type=file]').setInputFiles(typeof name==='string'?file(name):name)
    await idle(allowError)
  }
  async function layout(width) {
    await page.setViewportSize({width,height:850})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
    await root.screenshot({path:file(key+width+'.png')})
  }
  async function save(id,name) {
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:60000}),click(id)])
    await d.saveAs(file(name))
    return fs.readFileSync(file(name))
  }
  try {
    await page.goto(base+route)
    await root.locator('[data-pick]').waitFor()
    await action({page,root,get,click,open,save,layout,idle,consent,requests,status})
    assert.deepEqual(errors,[])
  } catch(e) {
    console.error(errors,await page.locator('[role=status]:visible,dialog:visible').allInnerTexts())
    throw e
  } finally {await browser.close();server.close()}
}
module.exports={file,ff,test}
