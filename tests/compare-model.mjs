import assert from 'node:assert/strict'
import {compare,merge,applyChange,normalize,editSource,validate,readText} from '../assets/js/compare/model.mjs'
import {matches} from '../assets/js/compare/matches.mjs'
import {report} from '../assets/js/compare/report.mjs'

function check(a,b,options={}) {
  const {changes,rows}=compare(a,b,options)
  assert.equal(rows.flatMap(r=>r.parts.map(p=>p.old)).join(''),a)
  assert.equal(rows.flatMap(r=>r.parts.map(p=>p.next)).join(''),b)
  assert.equal(merge(a,changes,changes.map(()=>-1)),a)
  if(!options.case && !options.space && !options.blank && !options.ending) {
    assert.equal(merge(a,changes,changes.map(()=>1)),b)
    assert.equal(changes.length===0,a===b)
    assert.equal(changes.reduceRight((s,c)=>applyChange(s,c,true),a),b)
    assert.equal(changes.reduceRight((s,c)=>applyChange(s,c,false),b),a)
  }
  for(const c of changes) {
    assert.equal(a.slice(c.x,c.x+c.old.length),c.old)
    assert.equal(b.slice(c.y,c.y+c.next.length),c.next)
  }
  return changes
}

const changes=check('A red kite flies fast.','A blue kite flies high.')
assert.deepEqual(changes.map(c=>c.old),['red','fast'])
assert.equal(merge('A red kite flies fast.',changes,[1,-1]),'A blue kite flies fast.')
assert.equal(check('a','a\nb').length,1)
assert.equal(check('a\nb','a').length,1)
assert.equal(merge('A',check('A','A\nB\nC'),[0,1]),'A\nC')
assert.equal(merge('A\nB\nC',check('A\nB\nC','A'),[1,0]),'A\nC')
assert.equal(merge('A',check('A','A\n\nC',{ending:true,blank:true}),[1]),'A\nC')
assert.equal(merge('A',check('A','A\r\nB\r\nC',{level:'line'}),[1,0]),'A\r\nB')
assert.equal(check('abc','abC',{level:'character'})[0].old,'c')
assert.equal(check('a b c','a e c',{level:'line'})[0].old,'a b c')
assert.equal(check('a\r\nb\nc\rd','a\nb\r\nc\nd').length,3)
assert.equal(check('a\r\nb\n','a\nb',{ending:true}).length,0)
assert.equal(merge('old\r\n',check('old\r\n','new\n',{ending:true,level:'line'}),[1]),'new\r\n')
assert.equal(check('a\r\nb','a\nb',{space:true}).length,1)
assert.equal(check('Hi\tthere','Hithere',{space:true}).length,0)
assert.equal(check('A\n  \n\nB','A\nB',{blank:true}).length,0)
assert.equal(check('  \nabc','\nABC',{case:true,blank:true}).length,0)
assert.equal(check('नमस्ते 👩🏽‍💻','नमस्ते 👨‍💻',{level:'character'})[0].old,'👩🏽‍💻')
const long='This is a long sentence. '.repeat(1750)
assert.equal(check(long+'red '+long,long+'blue '+long)[0].old,'red')
assert.equal(editSource('one\r\ntwo\nthree\rfour','one\ntwo!\nthree\nfour'),'one\r\ntwo!\nthree\rfour')
assert.equal(editSource('a\r\nb','a\nb\nc'),'a\r\nb\r\nc')
assert.throws(()=>validate('a\0b'))
assert.throws(()=>validate('x\n'.repeat(20001)))
assert.throws(()=>validate('🍏'.repeat(250001)))
assert.equal(await readText(new Blob([Uint8Array.from([255,254,104,0,105,0])])),'hi')
await assert.rejects(readText(new Blob([new Uint8Array([0xff,0x11])])))
const sample=compare('context\nold','context\nnew')
assert(!report(sample,{level:'word'},[1],true).includes('context'))
assert(report(sample,{level:'word'},[1],false).includes('context'))
let seed=549
const rand=n=>((seed=(seed*16807)%2147483647)%n)
const random=()=>Array.from({length:rand(40)},()=>['a','Ø','!','👩🏽‍💻','\n','\r',' ','b','\t','1'][rand(10)]).join('')
for(let i=0;i<1000;i++) {
  const a=random(),b=random()
  check(a,b,{level:['word','line','character'][i%3]})
  check(a,b,{case:i%2,space:i%3,ending:i%5,blank:i%7})
  assert.equal(normalize(editSource(a,normalize(b))),normalize(b))
  const x=Array.from(a),y=Array.from(b)
  const dp=Array.from({length:x.length+1},()=>new Uint16Array(y.length+1))
  x.forEach((v,k)=>y.forEach((w,l)=>dp[k+1][l+1]=v===w?dp[k][l]+1:Math.max(dp[k+1][l],dp[k][l+1])))
  const path=matches(x,y,{left:100000})
  assert.equal(path.length,dp[x.length][y.length])
  path.forEach(([k,l])=>assert.equal(x[k],y[l]))
}
const big=Array.from({length:1400},(_,i)=>'Line '+i).join('\n')
check(big,big.replace(/Line (\d*[02468])\b/g,'Replaced $1'),{level:'line'})
console.log('1,000 randomized comparisons, exact merges, file decoding, Unicode, limits, filters and reports passed')
