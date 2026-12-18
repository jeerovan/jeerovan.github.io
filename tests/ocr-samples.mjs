import {findDocument} from '../assets/js/image/document-edges.js'
import {recognizer,layout} from '../assets/js/ocr/engine.js'
import {improveContrast} from '../assets/js/ocr/prepare.js'
import {rectify} from '../assets/js/image/perspective.js'
import {openPdf,renderPage} from '../assets/js/pdf/reader.js'
import {PDFDocument} from '../assets/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'

const samples={
  eng:[
    'The public library opens at nine every morning.',
    'Bring your membership card to borrow a book.',
    'Return all books before the end of the month.',
    'Free reading classes are held on Monday and Friday.',
    'Call the front desk for more information.',
    'Reference 4072     Total 1,248.75'
  ],
  hin:[
    'नगर पुस्तकालय हर दिन सुबह नौ बजे खुलता है।',
    'किताब लेने के लिए अपना पहचान पत्र साथ लाएँ।',
    'सभी पुस्तकें महीने के अंत तक वापस कर दें।',
    'सोमवार और शुक्रवार को कक्षाएँ चलती हैं।',
    'अधिक जानकारी के लिए कार्यालय में संपर्क करें।',
    'पंजीकरण संख्या 4072     कुल राशि 1,248.75'
  ],
  mar:[
    'शहरातील वाचनालय दररोज सकाळी नऊ वाजता उघडते.',
    'पुस्तक घेण्यासाठी आपले ओळखपत्र सोबत आणा.',
    'सर्व पुस्तके महिन्याच्या शेवटी परत करा.',
    'सोमवारी आणि शुक्रवारी मोफत वर्ग असतात.',
    'अधिक माहितीसाठी कार्यालयात संपर्क साधा.',
    'नोंदणी क्रमांक 4072     एकूण रक्कम 1,248.75'
  ],
  ben:[
    'শহরের পাঠাগার প্রতিদিন সকাল নয়টায় খোলে।',
    'বই নিতে হলে আপনার পরিচয়পত্র সঙ্গে আনুন।',
    'মাসের শেষে সমস্ত বই ফেরত দিন।',
    'সোমবার ও শুক্রবার বিনামূল্যে পড়ার ক্লাস হয়।',
    'আরও তথ্যের জন্য অফিসে যোগাযোগ করুন।',
    'নিবন্ধন নম্বর 4072     মোট টাকা 1,248.75'
  ],
  tam:[
    'நகர நூலகம் தினமும் காலை ஒன்பது மணிக்கு திறக்கும்.',
    'புத்தகம் பெற அடையாள அட்டை கொண்டு வரவும்.',
    'மாத இறுதியில் எல்லா நூல்களையும் திருப்பி தரவும்.',
    'திங்கள் மற்றும் வெள்ளிக்கிழமை இலவச வகுப்புகள் உண்டு.',
    'மேலும் அறிய அலுவலகத்தை தொடர்பு கொள்ளவும்.',
    'பதிவு எண் 4072     மொத்த தொகை 1,248.75'
  ]
}
samples['eng+hin']=samples.eng.slice(0,3).concat(samples.hin.slice(3))
const photos={
  'desk.JPG':{
    points:[[.033,.197],[.631,.121],[.965,.644],[.329,.855]],
    fields:['equitable relief','general provisions','entire agreement','successors and assigns','severability','governing law','consent to personal jurisdiction']
  },
  'receipt.jpg':{
    points:[[.22,.302],[.646,.285],[.752,.778],[.273,.831]],
    fields:'4.99 4.99 4.99 4.99 2.19 11.99 18.80 3.39 6.49 5.04 8.99 14.49 9.99 101.33'.split(' ')
  }
}
const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height})
const normalize=s=>s.normalize('NFC').trim().replace(/\s+/g,' ')
const jpeg=source=>new Promise(resolve=>source.toBlob(resolve,'image/jpeg',.72))
const signal=new AbortController().signal

function errorRate(a,b) {
  const row=Array.from({length:b.length+1},(_,i)=>i)
  for(const x of a){
    let prev=row[0]++
    for(let i=1;i<=b.length;i++) {
      const old=row[i]
      row[i]=Math.min(old+1,row[i-1]+1,prev+Number(x!==b[i-1]))
      prev=old
    }
  }
  return Math.round(row[b.length]*1000/a.length)/10
}

export function printPage(lang){
  const c=canvas(1560,620),ctx=c.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,c.width,c.height)
  ctx.font='42px "Nirmala UI", Arial, sans-serif'
  ctx.fillStyle='#151515'
  samples[lang].forEach((line,i)=>ctx.fillText(line,64,95+84*i,1430))
  return c
}

async function scan(c){
  const pdf=await PDFDocument.create()
  const image=await pdf.embedJpg(await (await jpeg(c)).arrayBuffer())
  const width=c.width/2,height=c.height/2
  pdf.addPage([width,height]).drawImage(image,{x:0,y:0,width,height})
  const doc=await openPdf(new File([await pdf.save()],'scan.pdf',{type:'application/pdf'}),signal,{textOnly:true})
  try {return await renderPage(doc,{number:1,turns:0},signal,2200,false,3)}
  finally {await doc.loadingTask.destroy()}
}

async function tilt(c){
  const dest=canvas(1800,960),ctx=dest.getContext('2d')
  ctx.fillStyle='#363535'
  ctx.fillRect(0,0,dest.width,dest.height)
  ctx.translate(90,275)
  ctx.rotate(-.12)
  ctx.drawImage(c,0,0)
  const shadow=ctx.createLinearGradient(0,0,c.width,c.height)
  shadow.addColorStop(0,'#000a')
  shadow.addColorStop(1,'#0000')
  ctx.fillStyle=shadow
  ctx.fillRect(0,0,c.width,c.height)
  return dest
}

export async function benchmark(names){
  const base=location.origin+'/bench'
  const results=[]
  for (const [lang,lines] of Object.entries(samples)){
    const start=performance.now()
    const worker=recognizer(lang,signal)
    await worker.start()
    const cases=[]
    results.push({lang,load:Math.round(performance.now()-start),cases})
    async function measure(id,source,points,fields,enhance=false) {
      const t=performance.now()
      const input=points?await rectify(source,{points,ratio:null},signal,{maxEdge:2400}):source
      if(enhance) improveContrast(input)
      const data=await worker.read(input)
      data.text=layout(data).text
      const record={id,ms:Math.round(performance.now()-t),confidence:data.confidence,text:data.text,points}
      const actual=normalize(data.text)
      if(fields) {
        const words=actual.toLowerCase().replace(/[^\p{L}\d.]+/gu,' ')
        const prices=actual.match(/\d+\.\d{2}\b/g)||[]
        const hits=fields.filter(f=>{
          if(!f.includes('.')) return words.includes(f)
          const i=prices.indexOf(f)
          return i>=0 && prices.splice(i,1).length
        })
        record.fields=hits.length+'/'+fields.length
      } else {
        const expected=normalize(lines.join(' '))
        record.wer=errorRate(expected.split(' '),actual.split(' '))
        record.cer=errorRate([...expected],[...actual])
        record.visibleWer=errorRate(expected.split(' '),actual.replace(/\u200c/g,'').split(' '))
      }
      cases.push(record)
      if(points) input.width=0
    }
    const c=printPage(lang)
    await measure('print',c)
    const raster=await scan(c)
    await measure('pdf',raster)
    raster.width=0
    const tilted=await tilt(c)
    await measure('tilt',tilted)
    await measure('auto',tilted,findDocument(tilted))
    await measure('lit',tilted,findDocument(tilted),null,true)
    c.width=tilted.width=0
    if(lang==='eng') for(const name of names){
      const img=new Image()
      img.src=base+'/'+name
      await img.decode()
      const source=canvas(img.width,img.height)
      source.getContext('2d').drawImage(img,0,0)
      const {fields,points}=photos[name]
      await measure(name,source,null,fields)
      await measure(name+' auto',source,findDocument(source),fields)
      await measure(name+' manual',source,points,fields)
      await measure(name+' lit',source,findDocument(source),fields,true)
      source.width=0
    }
    worker.close()
  }
  return results
}
