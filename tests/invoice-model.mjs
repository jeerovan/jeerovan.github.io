import assert from 'node:assert/strict'
import {blank,item,calculate,validate,words} from '../assets/js/invoice/model.mjs'
const invoice=(values,lines)=>({...blank(),...values,items:lines.map(line=>({...item(),...line}))})
const check=(values,lines)=>calculate(invoice(values,lines))
assert.equal(check({},[{price:'.10'},{price:'.20'}]).total,30)
for (const [currency,amount] of [['INR',1001],['USD',1001],['KWD',10005],['JPY',10]]) {
  assert.equal(check({currency},[{qty:'1.5',price:'6.67'}]).total,amount)
}
const a=check({tax:'split',rate:'18',discount:'10',paid:'100',shipping:'5',chargeRate:'0'},
  [{price:'100',qty:'2',discount:'10',discountMode:'fixed'}])
assert.deepEqual([a.subtotal,a.base,a.tax,a.total,a.balance],[19000,17600,3078,20678,10678])
assert.deepEqual(a.rows.slice(4,6),[['CGST',1539],['SGST',1539]])
assert.equal(a.status,'Partially paid')
const b=check({tax:'igst',rate:'18',pricing:'Inclusive'},[{price:'118'},{price:'105',rate:'5'}])
assert.deepEqual([b.base,b.tax,b.total],[20000,2300,22300])
assert.equal(check({tax:'vat',rate:'12',round:'Whole'},[{price:'20'}]).total,2200)
assert.equal(check({tax:'none',rate:'18',paid:'2'},[{price:'2'}]).status,'Paid')
assert.equal(check({kind:'receipt',paid:'20'},[{price:'2'}]).paid,200)
assert.equal(check({due:'2020-01-01'},[{price:'2'}]).status,'Overdue')
assert.match(words(123456789,'INR'),/twelve lakh thirty-four thousand five hundred sixty-seven rupees and eighty-nine paise/)
assert.throws(()=>check({paid:'11'},[{price:'10'}]))
assert.throws(()=>check({discount:'101'},[{price:'1'}]))
assert.throws(()=>check({},[{price:'1e3'}]))
assert.throws(()=>validate(blank()))
for(let i=0;i<=100;i++) {
  const r=check({tax:'split',rate:'18',discount:String(i)},[{price:'.03'},{price:'.05',rate:'5'},{price:'123.45'}])
  assert.equal(r.cut,r.lines.reduce((n,l)=>n+l.portion,0))
  assert.equal(r.total,r.subtotal-r.cut+r.tax)
  assert.equal(r.total,r.lines.reduce((n,l)=>n+l.total,0))
}
console.log('Invoice calculations, allocations, currency precision, words and validation passed.')
