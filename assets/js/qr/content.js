import {records} from './batch.js'

const types = {
  text:'Link or text', wifi:'Wi-Fi', contact:'Contact card', whatsapp:'WhatsApp',
  review:'Google Reviews', email:'Email', phone:'Phone', sms:'SMS', location:'Location', event:'Calendar event',
  batch:'Batch list or CSV',upi:'UPI payment (beta)'
}
const forms = {
  upi:`<label>UPI ID<input name="vpa" placeholder="name@bank" autocapitalize="off" spellcheck="false" autocomplete="off"></label>
    <label>Payee name<input name="payee" maxlength="60" autocomplete="off"></label>
    <label>Amount in INR (optional)<input name="amount" inputmode="decimal" placeholder="0.00"></label>
    <label>Payment note (optional)<input name="note" maxlength="50"></label>
    <p>Personal payment QR. This tool cannot verify a UPI ID or confirm payment. Check the recipient and amount in your payment app before sharing. Never enter your PIN.</p>`,
  batch:`<label>One message or link per line<textarea rows="5" name="list" placeholder="https://example.com/one&#10;https://example.com/two"></textarea></label>
    <label>Import CSV or TXT<input type="file" accept=".txt,.csv,text/plain,text/csv" id="qr-csv"></label>
    <p>Up to 200 codes. Start CSV files with <strong>name,text</strong> for filenames and printed labels. Quote values containing commas.</p>`,
  text:`<label>Link or text to encode<textarea name="text" rows="2" spellcheck="false" dir="auto" placeholder="Paste a link or type a message"></textarea></label>`,
  wifi:`<label>Network name<input name="ssid" maxlength="32" autocapitalize="off"></label>
    <label>Security<select name="security"><option value="WPA">WPA / WPA2</option><option>WEP</option><option value="nopass">Open network</option></select></label>
    <div id="wifi-secret"><label>Password<input name="password" type="password" autocomplete="new-password"></label>
    <label class="check"><input type="checkbox" name="reveal">Show password</label></div>
    <label class="check"><input type="checkbox" name="hidden">Hidden network</label>
    <p>Anyone with the QR code can read these credentials. Use a guest network when sharing.</p>`,
  contact:`<label>Full name<input name="full"></label><label>Company<input name="org"></label>
    <label>Job title<input name="title"></label><label>Mobile<input name="mobile" type="tel"></label>
    <label>Work phone<input name="work" type="tel"></label><label>Email<input name="mail" type="email"></label>
    <label>Website<input name="url" type="url" placeholder="https://"></label><label>Address<input name="address"></label>`,
  whatsapp:`<label>Number with country code<input name="phone" type="tel" placeholder="+91 98765 43210"></label>
    <label>Prefilled message (optional)<textarea name="body" rows="2"></textarea></label>`,
  review:`<label>Google review link<input type="url" name="url" placeholder="https://g.page/r/…/review"></label>
    <p>In your Google Business Profile, choose Ask for reviews and copy the link.</p>
    <label>Business name (optional)<input name="business" maxlength="32"></label>`,
  email:`<label>Email address<input type="email" name="mail"></label><label>Subject<input name="subject"></label>
    <label>Message<textarea name="body" rows="3"></textarea></label>`,
  phone:`<label>Phone number<input name="phone" type="tel"></label>`,
  sms:`<label>Phone number<input name="phone" type="tel"></label>
    <label>Message<textarea name="body" rows="3"></textarea></label>`,
  location:`<label>Place, address or coordinates<input name="place" placeholder="18.5204, 73.8567"></label>
    <p>Opens a Google Maps search when scanned.</p>`,
  event:`<label>Event name<input name="title"></label>
    <label>Starts<input name="start" type="datetime-local"></label>
    <label>Ends<input name="end" type="datetime-local"></label>
    <label>Location<input name="place"></label><label>Description<textarea name="body" rows="2"></textarea></label>
    <p>Times use your device time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>`
}

function requireValue(ok,reason) {
  if (!ok) throw new Error(reason)
}
const escape = s=>s.replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,'\\n')
const wifi = s=>s.replace(/[\\;,":]/g,'\\$&')
const encode = encodeURIComponent
const lines = entries=>entries.filter(Boolean).join('\r\n')
function number(s) {
  const clean = s.replace(/[\s().-]/g,'')
  requireValue(/^\+?\d{3,15}$/.test(clean),'Enter a valid phone number.')
  return clean
}
function email(mail) {
  requireValue(/^[^\s@?&#]+@[^\s@?&#]+$/.test(mail),'Enter a valid email address.')
  return mail
}
function web(s) {
  let url
  try { url = new URL(s) } catch { /* Show one consistent URL error. */ }
  requireValue(url && /^https?:$/.test(url.protocol) && !url.username && !url.password,'Enter a full http or https URL.')
  return url
}
const utc = date=>date.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'

export function payload(type,v) {
  switch (type) {
    case 'upi': {
      requireValue(/^[a-z0-9][a-z0-9._-]{1,254}@[a-z0-9][a-z0-9.-]{1,63}$/i.test(v.vpa),'Enter a UPI ID such as name@bank.')
      requireValue(v.payee,'Enter the payee name.')
      requireValue(!v.amount || (/^\d{1,9}(?:\.\d{1,2})?$/.test(v.amount) && Number(v.amount)>0),
        'Enter a positive INR amount with up to two decimal places.')
      return 'upi://pay?pa='+v.vpa+'&pn='+encode(v.payee)+(v.amount?'&am='+Number(v.amount).toFixed(2):'')+
        '&cu=INR'+(v.note?'&tn='+encode(v.note):'')
    }
    case 'text': return v.text
    case 'wifi': {
      requireValue(v.ssid && new TextEncoder().encode(v.ssid).length<=32,'Enter a network name of up to 32 bytes.')
      const locked = v.security!=='nopass'
      requireValue(!locked || v.password,'Enter the Wi-Fi password.')
      return 'WIFI:T:'+v.security+';S:'+wifi(v.ssid)+';'+(locked?'P:'+wifi(v.password)+';':'')+(v.hidden?'H:true;':'')+';'
    }
    case 'contact': {
      requireValue(v.full,'Enter the contact’s full name.')
      const names = v.full.split(/\s+/)
      const last = names.length>1 ? names.pop() : ''
      return lines(['BEGIN:VCARD','VERSION:3.0','N:'+escape(last)+';'+escape(names.join(' '))+';;;','FN:'+escape(v.full),
        v.org && 'ORG:'+escape(v.org),v.title && 'TITLE:'+escape(v.title),
        v.mobile && 'TEL;TYPE=CELL:'+number(v.mobile),v.work && 'TEL;TYPE=WORK:'+number(v.work),
        v.mail && 'EMAIL:'+escape(email(v.mail)),v.url && 'URL:'+web(v.url).href,
        v.address && 'ADR:;;'+escape(v.address)+';;;;','END:VCARD'])
    }
    case 'whatsapp': {
      const phone = number(v.phone).replace(/^\+/,'')
      requireValue(/^[1-9]\d{6,14}$/.test(phone),'Include the country code with no leading zero.')
      return 'https://wa.me/'+phone+(v.body?'?text='+encode(v.body):'')
    }
    case 'review': {
      const url = web(v.url)
      requireValue(url.protocol==='https:' && /(^|\.)(google\.com|g\.page|goo\.gl|google\.co\.in)$/.test(url.hostname),
        'Paste the secure review link from your Google Business Profile.')
      return v.url
    }
    case 'email': {
      const query = [v.subject && 'subject='+encode(v.subject),v.body && 'body='+encode(v.body)].filter(Boolean)
      return 'mailto:'+email(v.mail)+(query.length?'?'+query.join('&'):'')
    }
    case 'phone': return 'tel:'+number(v.phone)
    case 'sms': return 'sms:'+number(v.phone)+(v.body?'?body='+encode(v.body):'')
    case 'location':
      requireValue(v.place,'Enter a place, address or coordinates.')
      return 'https://www.google.com/maps/search/?api=1&query='+encode(v.place)
    case 'event': {
      const start = new Date(v.start), end = new Date(v.end)
      requireValue(v.title && start<end,'Enter an event name and an end time after the start.')
      return lines(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Jeerovan//QR//EN','BEGIN:VEVENT',
        'UID:'+v.uid+'@jeerovan.github.io','DTSTAMP:'+utc(v.created),'DTSTART:'+utc(start),'DTEND:'+utc(end),
        'SUMMARY:'+escape(v.title),v.place && 'LOCATION:'+escape(v.place),v.body && 'DESCRIPTION:'+escape(v.body),
        'END:VEVENT','END:VCALENDAR'])
    }
    default: throw new Error('Choose a QR type.')
  }
}

export function content(root,update,load) {
  root.innerHTML = `<label>Content<select id="qr-type">${Object.entries(types).map(([key,name])=>
    `<option value="${key}">${name}</option>`).join('')}</select></label>
    <div id="qr-fields"></div>`
  const type = root.querySelector('select'), fields = root.querySelector('#qr-fields')
  let event
  function show(key='text',value='') {
    type.value = key
    fields.innerHTML = forms[key]
    if (key==='batch') {
      const picker = fields.querySelector('input'), list = fields.querySelector('textarea')
      picker.onchange = ()=>{
        const file = picker.files[0]
        picker.value = ''
        if (file) load('Reading list…',async signal=>{
          requireValue(file.size<=512000,'Choose a smaller list (up to 512 KB).')
          const text = await file.text()
          signal.throwIfAborted()
          list.value = text
        })
      }
    }
    if (key==='text') fields.querySelector('textarea').value = value
    if (key==='event') event = {created:new Date(),uid:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
  }
  show()
  type.onchange = ()=>{ show(type.value); update() }
  fields.oninput = e=>{
    if (e.target.type==='file') return
    if (type.value==='wifi') {
      fields.querySelector('#wifi-secret').hidden = fields.querySelector('select').value==='nopass'
      fields.querySelector('[name=password]').type = fields.querySelector('[name=reveal]').checked ? 'text' : 'password'
      if (e.target.name==='reveal') return
    }
    update(240)
  }
  return {
    show,
    read() {
      const v = {}
      for (const f of fields.querySelectorAll('input,textarea,select')) {
        v[f.name] = f.type==='checkbox' ? f.checked :
          ['ssid','password','text','body','list'].includes(f.name) ? f.value : f.value.trim()
      }
      if (type.value==='batch') return {type:'batch',items:records(v.list)}
      return {type:type.value,items:[{name:'',text:payload(type.value,{...event,...v})}],business:v.business}
    }
  }
}
