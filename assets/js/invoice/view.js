import {pages} from '../shared/pages.mjs'
import {kinds,taxes,designs,currencies} from './model.mjs'
import {limits,choices} from './files.js'
import {imageAccept} from '../image/codec.js'

const input=(k,title,type='text',placeholder='')=>`<label data-label="${k}">${title}<input data-key="${k}" type="${type}" maxlength="${limits[k] || 120}" placeholder="${placeholder}"></label>`
const num=(k,title,hint='0')=>`<label data-label="${k}">${title}<input data-key="${k}" inputmode="decimal" maxlength="20" placeholder="${hint}"></label>`
const area=(k,title,rows=2)=>`<label data-label="${k}">${title}<textarea rows="${rows}" maxlength="${limits[k] || 120}" data-key="${k}"></textarea></label>`
function select(k,title,options=choices(k)) {
  const pairs=Array.isArray(options) ? options.map(o=>[o,o]) : Object.entries(options)
  return `<label data-label="${k}"><span>${title}</span><select data-key="${k}">${pairs.map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select></label>`
}
const fields=(...cols)=>`<div class="bill-fields">${cols.join('')}</div>`
const discount=()=>fields(num('discount','Discount'),select('discountMode','Discount type',{'%':'Percent','fixed':'Fixed amount'}))
const action=(key,title,cls='')=>`<button type="button" class="${cls}" data-act="${key}">${title}</button>`
const file=(k,accept)=>`<input type="file" data-file="${k}" hidden accept="${accept}">`
const group=(heading,content,open=false)=>`<details ${open?'open':''}><summary>${heading}</summary>${content}</details>`
const reuse=(key,label)=>`<label hidden class="bill-reuse">Reuse ${label}<select data-reuse="${key}"></select></label>`

export function itemView() {
  return `<div class="row spread"><strong data-index></strong><div class="row">
    ${action('clone','Copy') }${action('remove','Remove')}</div></div>
    ${area('description','Item description')}
    ${fields(num('qty','Quantity','1'),input('unit','Unit','text','e.g. hours'),num('price','Unit price'))}
    ${fields(num('rate','Tax %','Default'),input('code','HSN / SAC'))}
    ${group('Item discount',discount())}
    <div class="row spread"><span class="bill-line-note"></span><strong data-amount></strong></div>`
}
export function view() {
  return `<h1>${pages.invoice.heading}</h1><p>${pages.invoice.description}</p>
    <div class="row bill-bar">
      ${action('new','New') }${action('duplicate','Duplicate') }${action('open','Open file') }${file('open','.jeerobill,.json')}
      ${action('save','Save file') }${action('library','Library') }${action('jump','Preview')}
    </div>
    <details id="bill-library" hidden>
      <summary>Saved on this device</summary>
      <p>Saving here keeps a copy in this browser, including contact details, logos and signatures. Anyone using this browser profile can access it. Back up important records before clearing browser data.</p>
      <div class="row">${action('remember','Save on device','primary') }${action('backup','Back up') }${action('restore','Restore') }${file('restore','.json') }${action('erase','Clear library')}</div>
      <div id="bill-records"></div>
    </details>
    <div class="bill-grid">
    <div id="bill-form">
      <div class="bill-setup">
        ${fields(select('kind','Document',kinds),input('number','Number'))}
        ${fields(input('date','Issue date','date'),input('due','Due date','date'),select('currency','Currency',currencies))}
        <div class="row">${action('convert','Convert to invoice')}</div>
      </div>
      ${group('Business & recipient',`
        ${reuse('seller','business and branding')}
        ${input('seller','Business name')}
        ${area('sellerInfo','Business address and contact')}
        <div class="row bill-file">${action('logo','Add logo') }${file('logo',imageAccept) }${action('no-logo','Remove logo')}</div>
        <div id="bill-palette" class="row"></div>
        ${reuse('buyer','customer')}
        ${input('buyer','Customer name')}
        ${area('buyerInfo','Customer address and contact')}
        ${area('ship','Ship to (if different)')}
        ${fields(input('reference','Reference'),input('order','PO number'))}`,true)}
      ${group('Items & services',`
        ${reuse('item','a product or service')}
        <div id="bill-items"></div>
        ${action('add','+ Add item')}
        <div class="row spread bill-sub"><strong>Subtotal</strong><strong id="bill-subtotal"></strong></div>`,true)}
      ${group('Taxes, discounts & charges',`
        ${select('tax','Tax system',taxes)}
        <div id="bill-taxes">
          ${input('taxName','Tax name')}
          ${fields(num('rate','Default tax %'),select('pricing','Prices'))}
          <p id="bill-split">Enter the combined rate. CGST and SGST split the total tax equally, with any extra minor unit added to SGST.</p>
          ${fields(input('sellerTax','Business tax ID'),input('buyerTax','Customer tax ID'))}
          ${input('place','Place of supply')}
          <p>Use the rates that apply to your transaction. Check the final breakdown before issuing.</p>
        </div>
        ${discount()}
        <p>The document discount applies after item discounts and before charges.</p>
        ${fields(num('shipping','Shipping'),num('extra','Other charges'),num('chargeRate','Charges tax %','Default'))}
        ${select('round','Round total',{Exact:'Keep decimals',Whole:'Nearest whole unit'})}`)}
      ${group('Payment & QR code',`
        ${num('paid','Amount paid')}
        ${fields(input('method','Payment method'),input('transaction','Transaction ID'))}
        ${area('bank','Bank details and instructions')}
        ${select('qr','Payment QR code')}
        ${input('vpa','UPI ID','text','name@bank')}
        ${input('link','Payment link','url','https://')}
        <p id="bill-qr-note">Check the destination and amount before sharing. Payment status uses the amount you enter.</p>`)}
      ${group('Notes & signature',`
        ${area('terms','Terms and conditions',3)}
        ${area('notes','Notes',3)}
        <div class="row bill-file">${action('signature','Upload signature') }${file('signature',imageAccept) }${action('use','Use current signature') }${action('no-signature','Remove signature')}</div>
        <p>Create a signature in <a href="/signature-maker/">Signature Maker</a>, return here and choose Use current signature.</p>`)}
      ${group('Template & appearance',`
        ${fields(select('template','Template',designs),select('paper','Page size'))}
        ${fields(input('accent','Accent color','color'),select('font','Font'))}
        ${fields(select('dateStyle','Date format'),select('words','Amount in words'))}
        ${input('watermark','Watermark')}
        ${input('footer','Footer')}`)}
    </div>
    <aside id="bill-preview" aria-label="Document preview">
      <div class="row spread"><h2>Preview</h2><strong id="bill-state"></strong>${action('zoom','Enlarge')}</div>
      <div class="bill-stage"><canvas aria-label="Live document preview"></canvas></div>
      <div class="row spread bill-pages">${action('prev','Previous')}<span></span>${action('next','Next')}</div>
      <div class="row spread bill-balance" aria-live="polite"><span></span><strong></strong></div>
      <details class="bill-totals"><summary>View breakdown</summary><div></div></details>
      <p id="bill-error" role="alert"></p>
      <div class="row bill-exports">
        ${action('pdf','Download PDF','primary') }${action('print','Print') }${action('png','PNG') }${action('csv','CSV') }${action('send','Open in PDF')}
      </div>
      ${action('back','Back to editor')}
    </aside></div>
    <dialog id="bill-zoom" aria-label="Enlarged preview">
      <div class="row spread">${action('smaller','Zoom out') }${action('larger','Zoom in') }${action('close','Close')}</div>
      <div class="bill-zoom-stage"><canvas></canvas></div>
      <div class="row spread">${action('previous','Previous')}<span></span>${action('following','Next')}</div>
    </dialog>
    <p role="status" id="bill-status"></p>`
}
