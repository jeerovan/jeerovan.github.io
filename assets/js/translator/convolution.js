// The pinned IndicConformer exports use signed ConvInteger kernels. The
// browser runtime accepts unsigned kernels. Shift both weights and zero point
// by 127, keeping every (weight - zero point) unchanged. Only mutate the
// worker's verified copy. Protobuf field lengths and cached bytes stay intact.
function* fields(bytes) {
  let i=0
  function integer() {
    let value=0
    for(let shift=0;shift<=63 && i<bytes.length;shift+=7) {
      const b=bytes[i++]
      value+=(b&127)*2**shift
      if(b<128) return value
    }
    throw Error('Invalid ONNX integer')
  }
  while(i<bytes.length) {
    const key=integer(),type=key&7
    if(type===0) {
      const start=i
      integer()
      yield [key>>3,bytes.subarray(start,i)]
    } else {
      const length=type===2?integer():type===1?8:4
      if(i+length>bytes.length) throw Error('Invalid ONNX field')
      yield [key>>3,bytes.subarray(i,i+length)]
      i+=length
    }
  }
}

export function unsignedConvolution(bytes) {
  const graph=[...fields(bytes)].find(([n])=>n===7)[1]
  const decoder=new TextDecoder()
  const tensors=new Map(),targets=new Map()
  for(const [field,raw] of fields(graph)) {
    if(field===1) {
      const node=[...fields(raw)]
      if(decoder.decode(node.find(([n])=>n===4)?.[1])!=='ConvInteger') continue
      const inputs=node.filter(([n])=>n===1)
      targets.set(decoder.decode(inputs[1][1]),9) // raw weights
      targets.set(decoder.decode(inputs[3][1]),5) // packed zero point
    } else if(field===5) {
      const tensor=new Map(fields(raw))
      tensors.set(decoder.decode(tensor.get(8)),tensor)
    }
  }
  for(const [name,field] of targets) {
    const tensor=tensors.get(name),type=tensor?.get(2),data=tensor?.get(field)
    if(type?.[0]!==3 || !data || (field===5 && (data.length!==1 || data[0]!==0)) || data.includes(128))
      throw Error('Unsupported convolution weights')
    type[0]=2
    for(let i=0;i<data.length;i++) data[i]+=127
  }
  return bytes
}
