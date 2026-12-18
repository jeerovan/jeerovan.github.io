const fs = require('node:fs')
const path = require('node:path')
const {spawn} = require('node:child_process')
const readline = require('node:readline')
const {chromium} = require('playwright-core')
const server = require('./server.cjs')
const dir = path.resolve(process.argv[2])
const files = new Map()
const photos = ['desk.JPG','receipt.jpg'].filter(name=>fs.existsSync(path.join(dir,name)))
for (const name of photos) files.set('/bench/'+name,path.join(dir,name))
const serve = server.listeners('request')[0]
server.removeListener('request',serve)
server.on('request',(req,res)=>{
  if (!files.has(req.url)) return serve(req,res)
  res.writeHead(200, {'Content-Type':'image/jpeg'})
  res.end(fs.readFileSync(files.get(req.url)))
})

// Count private bytes across just this test instance of Edge, including WASM.
async function sampler(browser) {
  if (process.platform!=='win32') return ()=>null
  const cdp=await browser.newBrowserCDPSession()
  const proc=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
    while ($null -ne ($line=[Console]::ReadLine())) {
      $ids=$line.Split(",") -as [int[]]
      $sizes=(Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object -Property PrivateMemorySize64 -Sum).Sum
      [Console]::WriteLine([long]$sizes)
    }
  `],{windowsHide:true})
  const lines=readline.createInterface({input:proc.stdout})[Symbol.asyncIterator]()
  const sample=async()=>{
    const {processInfo}=await cdp.send('SystemInfo.getProcessInfo')
    proc.stdin.write(processInfo.map(p=>p.id).join(',')+'\n')
    return Math.round(Number((await lines.next()).value)/1048576)
  }
  const baseline=await sample()
  let peak=baseline,busy=false
  const timer=setInterval(async()=>{
    if(busy) return
    busy=true
    try {peak=Math.max(peak,await sample())} catch {} finally {busy=false}
  },200)
  return ()=>{
    clearInterval(timer)
    proc.stdin.end()
    return {baseline,peak,delta:peak-baseline}
  }
}

async function run(){
  const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
  let stop
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    const p=await browser.newPage()
    p.on('pageerror',e=>console.error(e.message.slice(0,200)))
    p.on('console',msg=>{if(msg.type()==='error') console.error(msg.text().slice(0,150))})
    await p.goto('http://127.0.0.1:'+server.address().port+'/')
    stop=await sampler(browser)
    const results=await p.evaluate(async photos=>(await import('/tests/ocr-samples.mjs')).benchmark(photos),photos)
    const memory=stop()
    stop=null
    fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify({version:browser.version(),memory,results},null,2))
    console.log(browser.version(),memory)
    for(const {lang,load,cases} of results) console.log(lang,load,cases.map(c=>c.id+' '+(c.fields||c.wer+'%')+' '+c.ms+'ms').join(', '))
  }finally{
    stop?.()
    await browser.close()
    server.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
