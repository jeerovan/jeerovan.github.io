// Greedy inference for the int8 Indic Translate Mini bundle. Each decoder
// supports every language on its side, and uses a per-target vocabulary mask.
const tags={en:3,pa:10,as:13,or:14}
const decoder=new TextDecoder()
const encoder=new TextEncoder()

function tokenizer(vocab) {
  const tokens=[],lookup=new Map()
  let longest=1
  for(const line of vocab.trimEnd().split('\n')) {
    const [word,score]=line.split('\t')
    const id=tokens.push(word)-1
    if(id>=319) {
      lookup.set(word,[id,Number(score)])
      longest=Math.max(longest,word.length)
    }
  }
  function encode(input) {
    const text='▁'+input.normalize('NFC').trim().replace(/\s+/g,'▁').replace(/[০-৯੦-੯୦-୯]/g,c=>String((c.charCodeAt(0)&15)-6))
    const scores=new Float32Array(text.length+1).fill(-Infinity)
    const previous=[],pieces=[]
    scores[0]=0
    for(let i=0;i<text.length;i++) {
      if(scores[i]===-Infinity) continue
      const after=i+(text.codePointAt(i)>65535?2:1)
      for(let end=after;end<=Math.min(text.length,i+longest);end++) {
        const word=text.slice(i,end)
        const piece=lookup.get(word)
        if(!piece && end!==after) continue
        const score=Math.fround(scores[i]+(piece?.[1]??-30))
        if(score>scores[end]) {
          scores[end]=score
          previous[end]=i
          pieces[end]=piece?[piece[0]]:Array.from(encoder.encode(word),v=>63+v)
        }
      }
    }
    const ids=[]
    for(let i=text.length;i>0;i=previous[i]) ids.push(pieces[i])
    return ids.reverse().flat()
  }
  function decode(ids) {
    const raw=[]
    for(const id of ids) {
      if(id>=63 && id<319) raw.push(id-63)
      else if(id>=319) raw.push(...encoder.encode(tokens[id]))
    }
    return decoder.decode(new Uint8Array(raw)).replaceAll('▁',' ').trim()
  }
  return {encode,decode}
}

export async function translator(assets,files,pack) {
  const ort=await files.runtime()
  const session=name=>ort.InferenceSession.create(new Uint8Array(assets[name]))
  const enc=await session('encoder.onnx')
  const dec=await session(pack==='toEnglish'?'decoder_side0.onnx':'decoder_side1.onnx')
  const out=await session('outproj.onnx')
  const {encode,decode}=tokenizer(files.text('spm.vocab'))
  const masks=files.json('masks.json').langs
  const table=new Int8Array(assets['embed_q.npy'],128)
  const scale=new Float32Array(assets['embed_scale.npy'],128)
  const tensor=(array,...shape)=>new ort.Tensor('float32',array,shape)
  function embed(ids) {
    const array=new Float32Array(ids.length*512)
    ids.forEach((id,i)=>{
      for(let j=0;j<512;j++) array[i*512+j]=table[id*512+j]*scale[id]
    })
    return tensor(array,1,ids.length,512)
  }
  function positions(start,length) {
    const cos=new Float32Array(length*64),sin=new Float32Array(length*64)
    for(let i=0;i<cos.length;i++) {
      const angle=(start+Math.floor(i/64))*10000**(-(i%32)/32)
      cos[i]=Math.cos(angle)
      sin[i]=Math.sin(angle)
    }
    return {rope_cos:tensor(cos,length,64),rope_sin:tensor(sin,length,64)}
  }
  async function sentence(text,to) {
    const tag=tags[to]
    const ids=[tag,...encode(text),2]
    const mask=new ort.Tensor('bool',new Uint8Array(ids.length).fill(1),[1,ids.length])
    const memory=await enc.run({x:embed(ids),src_key_mask:mask,...positions(0,ids.length)})
    const state={src_key_mask:mask}
    const keys=['k_0','v_0','k_1','v_1']
    for(const key of keys) {
      state['past_'+key]=tensor(new Float32Array(),1,2,0,64)
      state['cross_'+key]=memory['cross_'+key]
    }
    const result=[]
    for(let i=0;i<Math.min(600,ids.length*4+16);i++) {
      const step=await dec.run({...state,x:embed([result.at(-1)??tag]),...positions(i,1)})
      for(const key of keys) state['past_'+key]=step['present_'+key]
      const logits=Object.values(await out.run({h:step.h}))[0].data
      let best=2
      for(const [first,last] of masks[to].ranges) {
        // Reserved placeholders are never introduced by this frontend.
        for(let j=Math.max(63,first);j<=last;j++) if(logits[j]>logits[best]) best=j
      }
      if(best===2) return decode(result)
      result.push(best)
    }
    throw Error('Translation did not finish. Try a shorter phrase.')
  }
  return async({text,to})=>{
    const result=[]
    for(const part of text.trim().split(/(?<=[.!?।॥])\s+/)) result.push(await sentence(part,to))
    return result.join(' ')
  }
}
