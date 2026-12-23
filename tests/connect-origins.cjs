// Checks the live origin restrictions without publishing the UI or sending files.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const production='https://jeerovan.github.io'
const preview='http://127.0.0.1:8080'
const base='tojeevansingh.workers.dev'

async function verify(browser,name,allowed,denied){
  const origin='https://'+name+'.'+base
  const page=await browser.newPage()
  for(const other of [undefined,'null',denied,'http://jeerovan.github.io','https://jeerovan.github.io.example.org']){
    const response=await page.request.get(origin+'/v1/create',{headers:other?{Origin:other}:{}})
    assert.equal(response.status(),403)
  }
  for(const site of [denied,allowed]){
    await page.goto(site+'/',{waitUntil:'domcontentloaded'})
    assert.equal(new URL(page.url()).origin,site)
    const result=await page.evaluate(async address=>{
      const socket=new WebSocket(address)
      return new Promise(resolve=>{
        const timer=setTimeout(()=>{socket.close();resolve('timeout')},12000)
        socket.onmessage=e=>{clearTimeout(timer);resolve(JSON.parse(e.data).type);socket.close()}
        socket.onclose=e=>{clearTimeout(timer);resolve(e.code)}
      })
    },origin.replace('https:','wss:')+'/v1/create')
    assert.equal(result,site===allowed?'invite':1006,site+' on '+name)
  }
  await page.close()
  console.log(name+': accepted only the designated browser origin, other origins rejected')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge'})
  try{
    await verify(browser,'jeerovan-dev',preview,production)
    if(process.argv.includes('--production')) await verify(browser,'jeerovan',production,preview)
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
