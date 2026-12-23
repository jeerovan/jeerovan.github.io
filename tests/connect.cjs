// Start tests/server.cjs on port 8080. Use --remote for the disposable Worker.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const endpoint=process.argv.includes('--remote')?'wss://jeerovan-dev.tojeevansingh.workers.dev':'ws://127.0.0.1:8787'

async function run(browser){
  const page=await browser.newPage()
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())})
  await page.goto('http://127.0.0.1:8080/')
  const result=await page.evaluate(async url=>{
    const wait=socket=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No response from signaling service')),10000)
      socket.onmessage=e=>{clearTimeout(timer);resolve(JSON.parse(e.data))}
      socket.onclose=e=>{clearTimeout(timer);resolve({closed:e.code})}
    })
    const host=new WebSocket(url+'/v1/create')
    const invite=await wait(host)
    if(!invite.code) return invite
    const join=()=>new WebSocket(url+'/v1/join','jv.'+invite.code)
    const peer=wait(host)
    const guest=join()
    const joined=await wait(guest)
    const paired=await peer
    const third=await wait(join())
    const ended=wait(guest)
    host.close()
    const left=await ended
    const reused=await wait(join())
    return {invite,joined,paired,third,left,reused}
  },endpoint)
  assert.equal(result.invite?.type,'invite',JSON.stringify(result))
  assert.equal(result.invite.seconds,300)
  assert.match(result.invite.code,/^[A-HJ-NP-Z2-9]{12}$/)
  assert.equal(result.paired.type,'paired')
  assert.equal(result.joined.type,'joined')
  assert.equal(result.third.closed,4404)
  assert.equal(result.left.closed,4401)
  assert.equal(result.reused.closed,4404)
  console.log('Two-device room, third-device rejection, disconnect and invite reuse passed')
  const invalid=await page.evaluate(async url=>{
    const ws=new WebSocket(url+'/v1/create')
    ws.onmessage=()=>ws.send('{"type":"file","name":"not permitted"}')
    return new Promise(resolve=>{ws.onclose=e=>resolve(e.code)})
  },endpoint)
  assert.equal(invalid,4400)
  console.log('Non-signaling messages are rejected')
  if(!process.argv.includes('--expiry')) return
  const expired=await page.evaluate(async url=>{
    const ws=new WebSocket(url+'/v1/create')
    const {code}=await new Promise(resolve=>ws.onmessage=e=>resolve(JSON.parse(e.data)))
    const start=Date.now()
    const close=await new Promise(resolve=>ws.onclose=e=>resolve(e.code))
    const elapsed=Date.now()-start
    const guest=new WebSocket(url+'/v1/join','jv.'+code)
    const reused=await new Promise(resolve=>guest.onclose=e=>resolve(e.code))
    return {close,elapsed,reused}
  },endpoint)
  assert.ok(expired.elapsed>=298000&&expired.elapsed<325000)
  assert.equal(expired.close,4408)
  assert.equal(expired.reused,4404)
  console.log('Five-minute room expiry and delayed join rejection passed')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge'})
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
