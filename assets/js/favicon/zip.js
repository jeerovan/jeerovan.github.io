// PNGs are already compressed. Store this small, fixed set of files in a ZIP
// without a compression library or any service outside the browser.
const table = Uint32Array.from({length:256},(_,byte) => {
  for (let i=0; i<8; i++) byte = (byte >>> 1) ^ ((byte & 1) ? 0xedb88320 : 0)
  return byte
})

export function crc32(data) {
  let crc = 0xffffffff
  for (const byte of data) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255]
  return ~crc >>> 0
}

export function zip(files) {
  const encoder = new TextEncoder()
  const parts = [], directory = []
  let offset = 0, size = 0
  for (const [name,content] of Object.entries(files)) {
    const path = encoder.encode(name)
    const data = typeof content === 'string' ? encoder.encode(content) : content
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0,0x04034b50,true)
    local.setUint16(4,20,true)
    local.setUint16(6,0x800,true) // UTF-8
    local.setUint16(12,0x21,true) // DOS epoch
    local.setUint32(14,crc32(data),true)
    local.setUint32(18,data.length,true)
    local.setUint32(22,data.length,true)
    local.setUint16(26,path.length,true)
    parts.push(local,path,data)

    const record = new DataView(new ArrayBuffer(46))
    record.setUint32(0,0x02014b50,true)
    record.setUint16(4,20,true)
    new Uint8Array(record.buffer,6,26).set(new Uint8Array(local.buffer,4))
    record.setUint32(42,offset,true)
    directory.push(record,path)
    offset += 30 + path.length + data.length
    size += 46 + path.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true)
  end.setUint16(8,directory.length/2,true)
  end.setUint16(10,directory.length/2,true)
  end.setUint32(12,size,true)
  end.setUint32(16,offset,true)
  return new Blob([...parts,...directory,end],{type:'application/zip'})
}
