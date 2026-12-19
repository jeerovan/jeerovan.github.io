// Build a pinned catalog from the provider snapshots (assets/vendor/README.md).
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const input=process.argv[2]
const read=file=>fs.readFileSync(path.join(input,file))
const json=file=>JSON.parse(read(file+'.json'))
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const root=path.join(__dirname,'../assets/js/translator')
const sources={},piper={}
function hf(id,sha,file) {
  return 'https://huggingface.co/'+id+'/resolve/'+sha+'/'+file
}
function row(name,url,file) {
  const data=read(file)
  return [name,data.length,hash(data),url]
}
// The Firefox CDN rejects browser page requests. Use the pinned mirror only
// for byte-identical files. Otherwise use the official compressed export.
const mirror=json('mirror')
const registry=json('registry')
const keyMap={lex:'lexicalShortlist',srcvocab:'srcVocab',trgvocab:'trgVocab'}
function direction(id,files) {
  const rows=files.map(({fileType,attachment:a})=>{
    const matches=mirror.siblings.filter(f=>f.lfs?.sha256===a.hash && f.size===a.size)
    const match=matches.find(f=>f.rfilename.startsWith(id+'/')) || matches[0]
    return match && [id+'-'+fileType,a.size,a.hash,hf(mirror.id,mirror.sha,match.rfilename)]
  })
  if(rows.every(Boolean)) return rows
  const candidates=registry.models[id.replace('zh-Hans','zh')]
  const modelHash=files.find(f=>f.fileType==='model').attachment.hash
  const release=candidates.find(m=>m.files.model.uncompressedHash===modelHash) ||
    candidates.find(m=>m.releaseStatus==='Release') || candidates.at(-1)
  const bucket=new URL(registry.baseUrl).pathname.slice(1)
  return files.map(({fileType})=>{
    const key=keyMap[fileType] || fileType
    const url='https://storage.googleapis.com/storage/v1/b/'+bucket+'/o/'+encodeURIComponent(release.files[key].path)+'?alt=media'
    const file=id+'-'+fileType+'.gz'
    const plain=require('node:zlib').gunzipSync(read(file))
    if(fileType==='model' && hash(plain)!==release.files.model.uncompressedHash) throw Error(file)
    return [...row(id+'-'+fileType,url,file),true]
  })
}
const records=json('firefox').data.filter(r=>/^\d+\.\d+$/.test(r.version))
const names=[...new Set(records.filter(r=>r.fromLang==='en').map(r=>r.toLang))].sort()
for(const lang of names) {
  if(lang==='hi') continue // Already shipped as smaller, gzip-compressed files.
  for(const [src,dst] of [['en',lang],[lang,'en']]) {
    const id=src+'-'+dst
    const versions=records.filter(r=>r.fromLang===src && r.toLang===dst)
    const current=Math.max(...versions.map(r=>Number(r.version)))
    const files=versions.filter(r=>Number(r.version)===current).sort((a,b)=>a.fileType.localeCompare(b.fileType))
    const types=files.map(f=>f.fileType).join(' ')
    if(!['lex model vocab','lex model srcvocab trgvocab'].includes(types)) throw Error('Unknown format '+id)
    sources[id]=direction(id,files)
  }
}

for(const lang of ['or','pa','bn','gu','kn','ml','mr','ta','te','ur']) {
  const {id,sha,siblings}=json('asr-'+lang)
  const file=siblings.find(r=>r.rfilename==='model.int8.onnx')
  sources['stt-'+lang]=[['stt-'+lang,file.size,file.lfs.sha256,hf(id,sha,file.rfilename)],
    row('tokens-'+lang,hf(id,sha,'vocab.txt'),'asr-'+lang+'-vocab.txt')]
}

const {id,sha}=json('indic-translate-mini')
const {bytes,files}=json('mini/manifest')
for(const name of ['encoder.onnx','outproj.onnx','embed_q.npy','embed_scale.npy','decoder_side0.onnx','decoder_side1.onnx']) {
  const pack=name.startsWith('decoder')?name.includes('side0')?'toEnglish':'fromEnglish':'indic'
  if(hash(read('mini/'+name))!==files[name]) throw Error(name)
  ;(sources[pack]??=[]).push([name,bytes[name],files[name],hf(id,sha,name)])
}
const ids=read('mini/slice_ids.npy')
for(let i=0;i<16000;i++) if(ids.readBigInt64LE(128+i*8)!==BigInt(i)) throw Error('Output vocabulary changed')
for(const file of ['spm.vocab','masks.json']) sources.indic.push(row(file,hf(id,sha,'tokenizer/'+file),'mini/'+file))

const base='https://cdn.jsdelivr.net/npm/@echogarden/espeak-ng-emscripten@0.3.5/'
sources.world=['espeak-ng.js','espeak-ng.data'].map(file=>row('full-'+file,base+file,'full-'+file))
const models=json('pipermeta')
const voices=json('piper/voices')
for(const key of [
  "de_DE-thorsten-medium",
  "es_ES-davefx-medium",
  "es_MX-ald-medium",
  "fr_FR-siwis-medium",
  "it_IT-paola-medium",
  "pt_BR-faber-medium",
  "nl_NL-pim-medium",
  "pl_PL-gosia-medium",
  "bg_BG-dimitar-medium",
  "ca_ES-upc_ona-medium",
  "cs_CZ-jirka-medium",
  "da_DK-talesyntese-medium",
  "el_GR-rapunzelina-medium",
  "eu_ES-antton-medium",
  "fa_IR-ganji-medium",
  "fi_FI-harri-medium",
  "hu_HU-anna-medium",
  "lv_LV-aivars-medium",
  "no_NO-talesyntese-medium",
  "ro_RO-mihai-medium",
  "uk_UA-lada-medium",
  "vi_VN-vais1000-medium",
  "sk_SK-lili-medium",
  "sl_SI-artur-medium",
  "sv_SE-nst-medium",
  "sq_AL-edon-medium"
]) {
  const voice=voices[key],cfg=json('piper/'+key)
  const lang=voice.language.family==='no'?'nb':voice.language.family
  const name=Object.keys(voice.files).find(f=>f.endsWith('.onnx'))
  const blob=models.siblings.find(f=>f.rfilename===name)
  if(!names.includes(lang) || voice.num_speakers!==1 || (cfg.phoneme_type && cfg.phoneme_type!=='espeak')) throw Error(key)
  const pack='piper-'+lang+'-'+voice.name
  piper[pack]=[lang,voice.name,voice.language.code.replace('_','-'),hf(models.id,models.sha,name.slice(0,name.lastIndexOf('/')+1)+'MODEL_CARD')]
  sources[pack]=[[pack,blob.size,blob.lfs.sha256,hf(models.id,models.sha,name)],
    row(pack+'-config',hf(models.id,models.sha,name+'.json'),'piper/'+key+'.json')]
}

const lines=['// Generated by scripts/pack-languages.cjs','export const pairs='+JSON.stringify(names),
  'export const piper={',...Object.entries(piper).map(([id,info])=>'  '+JSON.stringify(id)+':'+JSON.stringify(info)+','),'}','export const sources={']
for(const [id,files] of Object.entries(sources)) {
  lines.push('  '+JSON.stringify(id)+':[')
  for(const entry of files) lines.push('    '+JSON.stringify(entry)+',')
  lines.push('  ],')
}
fs.writeFileSync(path.join(root,'catalog-data.mjs'),[...lines,'}',''].join('\n'))
console.log(names.length+' English pairs, '+Object.keys(piper).length+' international voices')
