// Run against the pinned scratch install in assets/vendor/README.md.
// Bundle only Word readers, layout and PDF writing. No remote font provider.
const fs=require('node:fs'),path=require('node:path')
const modules=path.resolve(process.argv[2],'node_modules')
const out=path.resolve(__dirname,'../assets/vendor/word-1.38.0')
const source=path.join(modules,'reamkit/dist/esm')
const esbuild=require(path.join(modules,'esbuild'))
const versions={reamkit:'1.38.0',fflate:'0.8.4','fast-xml-parser':'5.12.1','fast-xml-builder':'1.3.2','@nodable/entities':'3.1.0',
  anynum:'1.0.1',strnum:'2.5.1','xml-naming':'0.3.1','path-expression-matcher':'1.6.2','is-unsafe':'2.0.3'}
if(esbuild.version!=='0.27.4') throw Error('Use esbuild 0.27.4')
const build=esbuild.buildSync({
  stdin:{contents:`
    export {docxReader} from './word/docx-reader.js'
    export {docReader} from './word/doc/doc-reader.js'
    export {flowAsTypeset,flowRenderOptions} from './core/converter/project.js'
    export {FontRegistry} from './core/font/font-registry.js'
    export {renderStyledPdf} from './pdf/styled-page-renderer.js'
  `,resolveDir:source},bundle:true,minify:true,format:'esm',platform:'browser',target:'es2022',
  write:false,metafile:true,legalComments:'inline',charset:'utf8'
})
const packages=new Set()
for(const input of Object.keys(build.metafile.inputs)) {
  if(input==='<stdin>') continue
  const parts=path.relative(modules,path.resolve(input)).split(path.sep)
  const name=parts[0].startsWith('@')?parts.slice(0,2).join('/'):parts[0]
  if(!versions[name]) throw Error('Review additional package '+name)
  packages.add(name)
}
const licenses=[]
for(const name of [...packages].sort()) {
  const dir=path.join(modules,name)
  const {version,license}=require(path.join(dir,'package.json'))
  if(version!==versions[name]||license!=='MIT') throw Error('Check license and version for '+name)
  const notice=name==='@nodable/entities'?path.join(modules,'../nodable-LICENSE'):path.join(dir,'LICENSE')
  licenses.push(name+' '+version+'\n'+fs.readFileSync(notice,'utf8').trim())
}
fs.mkdirSync(out,{recursive:true})
fs.writeFileSync(path.join(out,'word.min.js'),build.outputFiles[0].contents)
fs.writeFileSync(path.join(out,'LICENSES.txt'),licenses.join('\n\n')+'\n')
console.log('Word engine',build.outputFiles[0].contents.length,'bytes from',...packages)
