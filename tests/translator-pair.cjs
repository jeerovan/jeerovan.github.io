// Start tests/server.cjs on 8080. Use real WebRTC and bundled Hindi/English models.
// Substitute local speech devices to avoid physical capture and playback.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const path='/voice-and-text-translator/'
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>button(p,name).click()
const field=p=>p.getByLabel('Your message',{exact:true})
const lang=p=>p.getByLabel('Your language',{exact:true})
const log=p=>p.locator('.tr-shared [role=log]')
const open=async(p,href)=>{
  await p.locator('.back').click()
  await p.locator('.choice[href="'+href+'"]').click()
}
function speechDevices(){
  const Native=RTCPeerConnection
  window.pcs=[]
  window.sent=[]
  window.RTCPeerConnection=class extends Native{
    constructor(...args){super(...args);pcs.push(this)}
    createDataChannel(name,options){
      const stream=super.createDataChannel(name,options)
      if(name==='translator'){
        const send=stream.send.bind(stream)
        stream.send=data=>{sent.push(data);send(data)}
      }
      return stream
    }
  }
  window.spoken=[]
  window.listening=0
  Object.defineProperty(window,'Translator',{value:undefined})
  class Mic {
    static async available(){return 'available'}
    start(){
      if(!this.processLocally) throw Error('local only')
      window.listening++
      this.onstart()
      if(!window.hold) this.onresult({results:[[{transcript:'I need water.'}]]})
    }
    abort(){window.listening--}
  }
  Mic.prototype.processLocally=false
  Object.defineProperty(window,'SpeechRecognition',{value:Mic})
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  speechSynthesis.getVoices=()=>['en-IN','hi-IN'].map(lang=>({name:lang,lang,localService:true}))
  speechSynthesis.speak=item=>{spoken.push(item.text);item.onend()}
  localStorage.setItem('jeerovan-hindi-voice','device')
  localStorage.setItem('jeerovan-voice-en','device')
}
async function run(browser){
  const errors=[],sockets=[]
  async function device(width){
    const p=await browser.newPage({viewport:{width,height:760}})
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('websocket',s=>sockets.push(s))
    await p.addInitScript(speechDevices)
    return p
  }
  const a=await device(1100),b=await device(320)
  await a.goto('http://127.0.0.1:8080'+path)
  await a.getByLabel('Hindi text').fill('private offline draft')
  await click(a,'Pair devices')
  await click(a,'Create invitation')
  await b.goto(await a.locator('.invite-link:visible').inputValue())
  await button(b,'Join').waitFor()
  const cards=b.locator('.translator .pair .data-grid .pair-card')
  assert.ok((await cards.nth(1).boundingBox()).y>(await cards.first().boundingBox()).y,'Stack phone pairing cards')
  await click(b,'Join')
  const digits=p=>p.locator('.digits:visible').innerText({timeout:35000})
  assert.equal(await digits(a),await digits(b))
  await click(a,'Codes match')
  assert.equal(await lang(a).count(),0)
  await click(b,'Codes match')
  await a.locator('.tr-partner').getByText('English',{exact:true}).waitFor()
  await b.locator('.tr-partner').getByText('Hindi',{exact:true}).waitFor()
  assert.equal(await lang(a).inputValue(),'hi')
  assert.equal(await lang(b).inputValue(),'en')
  assert.equal(await field(a).inputValue(),'')
  for(const p of [a,b]){
    assert.equal(await p.locator('.tr-panel:visible').count(),1)
    assert.equal(await p.locator('.translator [data-action=mic]:visible').count(),1)
    assert.equal(await p.evaluate(()=>listening),0)
  }
  await field(a).fill('मुझे पानी चाहिए।')
  await field(b).fill('Where is the nearest train station?')
  await a.getByLabel('Speak replies').check()
  for(const p of [a,b]) await click(p,'Translate and send')
  await Promise.all([a,b].map(p=>p.getByRole('dialog').getByRole('button',{name:'Download'}).click()))
  await log(a).locator('.received').filter({hasText:'स्टेशन'}).waitFor({timeout:60000})
  await log(b).locator('.received').filter({hasText:'water'}).waitFor({timeout:60000})
  assert.equal(await b.evaluate(()=>spoken.length),0)
  await click(b,'Play English')
  await b.waitForFunction(()=>spoken.some(text=>text.includes('water')))
  assert.ok(await b.evaluate(()=>sent.every(s=>!s.includes('Where is'))))
  assert.ok(await a.evaluate(()=>sent.every(s=>!s.includes('private offline')&&!s.includes('मुझे पानी'))))
  console.log('Paired invitation, isolated controls, real simultaneous two-way translations and local playback passed')
  await click(b,'Settings')
  await b.getByLabel('Review speech before translating').check()
  assert.equal(await b.locator('.tr-voice').count(),1)
  await click(b,'Done')
  await field(a).fill('draft')
  await click(b,'Speak English')
  await b.waitForFunction(()=>document.querySelector('.tr-shared textarea').value==='I need water.')
  assert.equal(await log(a).locator('.received').count(),1)
  const spoken=await a.evaluate(()=>window.spoken.length)
  await click(b,'Translate and send')
  await log(a).locator('.received').nth(1).waitFor()
  await a.waitForFunction(n=>window.spoken.length>n,spoken)
  assert.equal(await field(a).inputValue(),'draft')
  await click(b,'Settings')
  await b.getByLabel('Review speech before translating').uncheck()
  await click(b,'Done')
  await click(b,'Speak English and send')
  await log(a).locator('.received').nth(2).waitFor()
  assert.equal(await b.evaluate(()=>listening),0)
  await lang(a).selectOption('es')
  await b.locator('.tr-partner').getByText('Spanish',{exact:true}).waitFor()
  assert.equal(await lang(b).inputValue(),'en')
  await field(b).fill('Do not send to a new language')
  await click(b,'Translate and send')
  await b.locator('.tr-download[open]').waitFor()
  await lang(a).selectOption('en')
  await b.locator('.tr-download').waitFor({state:'hidden'})
  await b.locator('.tr-partner').getByText('English',{exact:true}).waitFor()
  assert.equal(await field(b).inputValue(),'Do not send to a new language')
  await field(b).fill('<img src=x> Hello 👋')
  await click(b,'Translate and send')
  await log(a).getByText('<img src=x> Hello 👋',{exact:true}).waitFor()
  assert.equal(await log(a).locator('img').count(),0)
  await click(a,'Clear messages on this device')
  assert.equal(await log(a).textContent(),'')
  await log(b).getByText('<img src=x> Hello 👋',{exact:true}).waitFor()
  for(const [width,height] of [[320,640],[390,844],[812,375]]){
    await b.setViewportSize({width,height})
    assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await b.setViewportSize({width:320,height:760})
  console.log('Mic review, automatic replies, draft protection, independent language changes and cancellation passed')
  await click(a,'Use one device')
  assert.equal(await a.getByLabel('Hindi text').inputValue(),'private offline draft')
  await b.waitForFunction(()=>document.querySelector('.tr-shared [data-action=mic]').disabled)
  await click(a,'Translate together')
  await b.locator('.tr-partner').getByText('English',{exact:true}).waitFor()
  await b.evaluate(()=>{window.hold=true})
  await click(b,'Speak English and send')
  await b.waitForFunction(()=>listening===1)
  await open(a,'/shared-clipboard/')
  await b.waitForFunction(()=>listening===0)
  await open(a,path)
  await b.locator('.tr-partner').getByText('English',{exact:true}).waitFor()
  await open(b,'/private-video-call/')
  await open(b,path)
  await a.locator('.tr-partner').getByText('English',{exact:true}).waitFor()
  await click(b,'Disconnect')
  for(const p of [a,b]){
    await button(p,'Face to face').waitFor()
    await p.getByText('Disconnected. Translator is back in one-device mode.').waitFor()
    assert.equal(await p.locator('.tr-shared').count(),0)
    assert.equal(await p.evaluate(()=>pcs.length),1)
  }
  assert.equal(sockets.length,2)
  const c=await device(390),d=await device(800)
  await c.goto('http://127.0.0.1:8080/shared-clipboard/')
  await click(c,'Create invitation')
  await d.goto(await c.locator('.invite-link:visible').inputValue())
  await click(d,'Join')
  assert.equal(await digits(c),await digits(d))
  await click(c,'Codes match')
  await click(d,'Codes match')
  await button(c,'Disconnect').waitFor()
  await open(c,path)
  await field(c).waitFor()
  assert.ok(await button(c,'Speak Hindi and send').isDisabled())
  await open(d,path)
  await c.locator('.tr-partner').getByText('English',{exact:true}).waitFor()
  await lang(d).selectOption('hi')
  await c.locator('.tr-partner').getByText('Hindi',{exact:true}).waitFor()
  await field(c).fill('नमस्ते')
  await click(c,'Translate and send')
  await log(d).getByText('नमस्ते',{exact:true}).waitFor()
  await click(c,'Disconnect')
  assert.equal(sockets.length,4)
  assert.deepEqual(errors,[])
  console.log('Single-device fallback, cross-tool connection reuse and disconnect cleanup passed')
}
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--mute-audio']})
  try{await run(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
