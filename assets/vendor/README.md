# Local browser dependencies

## QR generation

The generator loads a local browser bundle of [qrcode 1.5.4](https://www.npmjs.com/package/qrcode/v/1.5.4) and dijkstrajs 1.0.3 on demand. The [encoder license](qrcode-1.5.4/LICENSE) and [dijkstrajs license](qrcode-1.5.4/LICENSE-dijkstrajs.md) accompany it. To rebuild in a scratch directory, install these exact versions with esbuild 0.25.12 and run `esbuild node_modules/qrcode/lib/core/qrcode.js --bundle --format=esm --platform=browser --minify --outfile=encoder.mjs`. Copy the output into `assets/vendor/qrcode-1.5.4/` and rerun the round-trip tests.

## QR decoding

The QR scanner loads [jsQR 1.4.0](https://github.com/cozmo/jsQR) in a same-origin worker for each scan. The unmodified `dist/jsQR.js` and [Apache 2.0 license](jsqr-1.4.0/LICENSE) are copied from the [npm package](https://registry.npmjs.org/jsqr/-/jsqr-1.4.0.tgz). No decoder runs on page load.

Package integrity: `sha512-dxLob7q65Xg2DvstYkRpkYtmKm2sPJ9oFhrhmudT1dZvNFFTlroai3AWSpLey/w5vMcLBXRgOJsbXpdN9HzU/A==`

## HEIC and HEIF

The browser tries a native image element and bitmap decoder first. Only if both fail for a validated still HEIF container does a local module worker import [libheif-js 1.23.7](https://registry.npmjs.org/libheif-js/-/libheif-js-1.23.7.tgz). It uses libheif 1.23.7 and releases the worker after each decode. It never fetches a remote codec.

The package's unmodified `libheif-wasm/libheif-bundle.mjs` (2,035,181 bytes, embedded WebAssembly), `LICENSE` and `libheif-wasm/LICENSE` (saved as `LICENSE-libheif`) are in `libheif-js-1.23.7/`. See the [LGPL license](libheif-js-1.23.7/LICENSE), [upstream notices](libheif-js-1.23.7/LICENSE-libheif), [wrapper source and build scripts](https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212) and [libheif source](https://github.com/strukturag/libheif/tree/v1.23.7). To replace or rebuild the module, keep the same ES module interface or update the import in `assets/js/image/heif-worker.js` and rerun the HEIF checks.

Package integrity: `sha512-jX25Uc3WYfIG3w3FJAMOIsW+H1mbnjcTA9S0E+a272o4WKQNgUBXMhWpPFijvwzHU2D0nKVuNx0zJY4qYk0dwg==`

## PDF dependencies

These files are served as static assets. Image editing does not load either package. The PDF editor loads the reader when a document is opened or verified. It loads the writer on demand for PDF export or scan inspection. Photo printing works without either package.

| npm tarball | Copied files | Bytes on disk |
| --- | --- | ---: |
| [pdfjs-dist 6.5.438](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz) | `build/pdf.min.mjs` and `build/pdf.worker.min.mjs` at the version folder root, `LICENSE` (Apache-2.0), `standard_fonts/`, `cmaps/`, `iccs/`, `wasm/*fallback.js` and `wasm/LICENSE*` | 4,229,256 |
| [pdf-lib 1.17.1](https://registry.npmjs.org/pdf-lib/-/pdf-lib-1.17.1.tgz) | `dist/pdf-lib.esm.min.js` at the version folder root and `LICENSE.md` (MIT) | 524,487 |

The PDF.js module is 474,284 bytes and its worker is 1,271,915 bytes before HTTP compression. Support resources are requested on demand. The reader uses `useWasm: false`. JS decoder fallbacks are present. Complex codec, color profile and font coverage still need qualification.

## Reproduction and upgrades

The npm integrity values for this snapshot are

```
pdfjs-dist  sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==
pdf-lib     sha512-V/mpyJAoTsN4cnP31vc0wfNA1+p20evqqnap0KLoRUN0Yk/p3wN52DOEsL4oBFcLdb76hlpKPtzJIgo67j/XLw==
```

Install the exact packages in a scratch directory using npm with `--ignore-scripts`. Check the package lock integrity and notices. Copy the files listed above, keeping the reader and worker together. For upgrades, review API and license changes, update versioned paths in `assets/js/pdf/reader.js` and `tests/preservation.js`, record the new versions, sizes and integrity values, and rerun [browser and preservation checks](../../tests/README.md). Verify deployed module MIME types and decoder requests before cutover.
