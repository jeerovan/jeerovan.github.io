# PDF dependencies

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
