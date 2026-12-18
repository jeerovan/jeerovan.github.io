// Rebuild only when updating the local barcode dependencies. See assets/vendor/README.md.
const path=require('node:path')
const fs=require('node:fs')
const esbuild=require('esbuild')
const modules=path.resolve(process.argv[2],'node_modules')
const out=path.join(__dirname,'../assets/vendor/barcode')
const packages={'jsbarcode':'3.12.3','@zxing/library':'0.21.3','ts-custom-error':'3.3.1'}
for(const [name,version] of Object.entries(packages)) {
  if(require(path.join(modules,name,'package.json')).version!==version) throw Error('Expected '+name+' '+version)
}
const result=esbuild.buildSync({
  stdin:{resolveDir:path.dirname(modules),contents:`
    export {default as CODE128} from 'jsbarcode/src/barcodes/CODE128/CODE128_AUTO.js'
    export {default as EAN13} from 'jsbarcode/src/barcodes/EAN_UPC/EAN13.js'
    export {default as EAN8} from 'jsbarcode/src/barcodes/EAN_UPC/EAN8.js'
    export {default as UPC} from 'jsbarcode/src/barcodes/EAN_UPC/UPC.js'
    export {default as BitArray} from '@zxing/library/es2015/core/common/BitArray.js'
    export {default as Code128Reader} from '@zxing/library/es2015/core/oned/Code128Reader.js'
    export {default as EAN13Reader} from '@zxing/library/es2015/core/oned/EAN13Reader.js'
    export {default as EAN8Reader} from '@zxing/library/es2015/core/oned/EAN8Reader.js'
  `},
  banner:{js:'// JsBarcode 3.12.3 (MIT) and ZXing 0.21.3 (Apache-2.0), bundled and minified. See adjacent licenses.'},
  format:'esm',platform:'browser',target:'es2020',bundle:true,minify:true,metafile:true,write:false
})
for(const source of Object.keys(result.metafile.inputs)) {
  if(source!=='<stdin>' && !/node_modules\/(jsbarcode|@zxing\/library|ts-custom-error)\//.test(source)) throw Error('Unexpected input '+source)
}
fs.mkdirSync(out,{recursive:true})
fs.writeFileSync(path.join(out,'codec.mjs'),result.outputFiles[0].contents)
fs.copyFileSync(path.join(modules,'jsbarcode/MIT-LICENSE.txt'),path.join(out,'JsBarcode-LICENSE.txt'))
fs.copyFileSync(path.join(modules,'@zxing/library/LICENSE'),path.join(out,'ZXing-LICENSE.txt'))
fs.copyFileSync(path.join(modules,'ts-custom-error/LICENSE'),path.join(out,'ts-custom-error-LICENSE.txt'))
