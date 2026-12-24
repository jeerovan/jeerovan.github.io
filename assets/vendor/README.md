# Local browser dependencies

## Markdown, diagrams and charts

These editors load their own browser bundles on demand. To refresh a bundle, run `npm pack <package>@<version> --ignore-scripts` in a scratch directory, extract the package and copy the files below into its versioned folder. Retain the embedded notices and license files. Update import paths and run the editor tests before publishing.

| Package | Shipped files from the package |
| --- | --- |
| [markdown-it 15.2.1](https://registry.npmjs.org/markdown-it/-/markdown-it-15.2.1.tgz) | `dist/browser/markdown-it.esm.min.mjs`, `LICENSE` |
| [Mermaid 13.0.0](https://registry.npmjs.org/mermaid/-/mermaid-13.0.0.tgz) | `dist/mermaid.min.js`, `LICENSE` |
| [DOMPurify 3.5.2](https://registry.npmjs.org/dompurify/-/dompurify-3.5.2.tgz) | `dist/purify.min.js`, `LICENSE`, `LICENSE-MPL` |
| [Apache ECharts 6.1.0](https://registry.npmjs.org/echarts/-/echarts-6.1.0.tgz) | `dist/echarts.esm.min.js`, `LICENSE`, `NOTICE`, `licenses/` |

The Markdown renderer disables raw HTML and substitutes image descriptions. Mermaid previews run in a sandboxed frame with no network access for diagram resources. DOMPurify filters the SVG before it is displayed as an image. Keep the frame, restrictions and renderer together when upgrading.

## SQLite and Word conversion

The CSV Editor starts a dedicated worker for SQLite export. [sql.js 1.17.0](https://registry.npmjs.org/sql.js/-/sql.js-1.17.0.tgz) supplies the browser loader and WebAssembly runtime. Keep both files together in [sql.js-1.17.0](sql.js-1.17.0/) with the MIT license and authors. The database is created in memory and returned as a download.

Word to PDF loads a local bundle of the Word readers, layout engine and PDF writer from [Reamkit 1.38.0](https://registry.npmjs.org/reamkit/-/reamkit-1.38.0.tgz). It uses the four Liberation Sans faces in the PDF.js standard fonts directory. Font substitutions can affect pagination and glyph coverage. [LICENSES.txt](word-1.38.0/LICENSES.txt) covers the bundled modules.

To reproduce the assets from the repository root, use a fresh temporary directory. The entities package omits the license file, so the build reads it from the upstream project.

```powershell
$scratch = Join-Path $env:TEMP ('jeerovan-word-' + [guid]::NewGuid())
npm.cmd install --prefix $scratch --ignore-scripts --no-audit --no-fund --save-exact sql.js@1.17.0 reamkit@1.38.0 esbuild@0.27.4 fflate@0.8.4 fast-xml-parser@5.12.1 fast-xml-builder@1.3.2 '@nodable/entities@3.1.0' xml-naming@0.3.1 anynum@1.0.1 strnum@2.5.1 is-unsafe@2.0.3 path-expression-matcher@1.6.2
curl.exe -fsSL https://raw.githubusercontent.com/nodable/val-parsers/main/LICENSE -o "$scratch/nodable-LICENSE"
node scripts/build-word-engine.cjs $scratch
$sql = Join-Path $scratch 'node_modules/sql.js'
Copy-Item -LiteralPath "$sql/dist/sql-wasm-browser.js","$sql/dist/sql-wasm-browser.wasm","$sql/LICENSE","$sql/AUTHORS" -Destination assets/vendor/sql.js-1.17.0/
```

The npm tarball integrity values are `sha512-HNdo5+2eSTEm7iLcfXUd2mjZX3Oe+5mJ0uDgIpirS7gSLHhZIw9kWDWxNcDVeFGEIBxJlkgo525g0CZJoH8GgA==` for sql.js and `sha512-x+n1eM88pVmBLC4cEotVhshDVmyYmHs+B8vcyUB6YakzhAWS8X6yVBT/qNdhfoCrg8XghaUrY7RL2gBg1Z1vDA==` for Reamkit.

## Audio and photo enhancement

Voice Recorder reuses Noise Remover's RNNoise model and cache for optional cleanup. Removing the model in either utility clears the shared download. Recording, bookmarks, silence shortening and MP3 or WAV export work without it.

All three utilities ask before downloading models, verify fresh and cached files and expose separate cache removal controls. See [credits and licenses](enhancement/NOTICE.txt). Their models are downloaded from the pinned sources and stay out of the repository.

- Noise Remover uses [Shiguredo RNNoise WebAssembly 2025.1.5](https://www.npmjs.com/package/@shiguredo/rnnoise-wasm/v/2025.1.5) from jsDelivr, approximately 4.83 MB. The [manifest and processing loop](../js/noise/media.js) send ten-second windows of mono 48 kHz speech to a dedicated worker. The processor accounts for a two-frame delay measured with this build. Recheck timing before changing versions. Room tail reduction attenuates quiet decay, with a short hold after speech. Shortening pauses affects audio exports only.
- Image Upscaler uses the [General x4v3 ONNX export](https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/tree/0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231) of [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN). It processes overlapping RGB tiles at 4× and resizes the centers to the [requested output](../js/upscale/editor.js). The original alpha mask is reapplied at the output dimensions.
- Object Remover uses the [512-pixel quantized LaMa export](https://huggingface.co/g-ronimo/lama/tree/7be723c92809c3b52f1bc11c1c403081b5243656). The [fill operation](../js/remover/fill.js) uses a square crop with extra image context and composites through the selection mask. It estimates plausible content under the object.

Each photo tool requests its model and [ONNX Runtime Web 1.20.1](../js/shared/ort-files.mjs). The first downloads are approximately 16.19 MB for upscaling and 73.39 MB for inpainting. The dedicated caches let users remove either tool independently. Update hashes, file sizes and cache versions together.

## Vocal removal and audio separation

Vocal Remover and the optional background mix in Dubbing Studio use [Deezer Spleeter](https://github.com/deezer/spleeter). The authors describe the code and pretrained models as MIT licensed in [their paper](https://joss.theoj.org/papers/10.21105/joss.02154.pdf). The [Best-Practice ONNX conversion](https://huggingface.co/Best-Practice/spleeter-4stems-onnx/tree/486643021f18a4d057d282fff1d11b89a30e9887) uses the Apache 2.0 license. See [model credits](spleeter/NOTICE.txt), [MIT](spleeter/LICENSE-Deezer.txt) and [Apache 2.0](spleeter/LICENSE-Apache-2.0.txt).

The [manifest](../js/separation/files.mjs) pins four FP16 graphs and the shared ONNX Runtime Web build. Both output modes run all four graphs to form normalized masks. The worker uses 44.1 kHz stereo, 4096-sample periodic Hann windows, a 1024-sample hop and 512 frames. Above the 1024 trained frequency bins it extends each mask using that frame’s mean. Predictions overlap by 8192 samples to blend adjacent blocks.

The browser requests about 90.2 MB from Hugging Face and jsDelivr after consent. The tools share the `jeerovan-spleeter-1` cache. Remove models in Vocal Remover clears it for both tools. No recordings are stored in that cache. Update the file lengths, SHA-256 values and cache version together with the pinned revisions.

## Background removal

Image uses [U²-Netp](https://github.com/xuebinqin/U-2-Net) for general subjects and [MODNet](https://github.com/ZHKKKe/MODNet) for people. Their upstream repositories provide Apache 2.0 license files. See the [object model](https://huggingface.co/BritishWerewolf/U-2-Netp/tree/7112208dbac3a3642496c8d54e2f0f9bb3dc1dc8) and [portrait model](https://huggingface.co/Xenova/modnet/tree/fa2fa546052fba4c08921230a26cc69a333fca12) for the exact ONNX distributions. The object file matches [rembg’s release](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) byte for byte.

The [image model loader](../js/image/background-model.js) pins lengths, SHA-256 digests and revisions. Both models share the [ONNX Runtime Web 1.20.1 files](../js/shared/ort-files.mjs) in the background tool’s own removable cache. Translator uses the same runtime and verification code with independent storage. Rebuild the shared runtime manifest with the Mithi command below. Model files and runtime assets are requested from Hugging Face and jsDelivr after approval. No photos, user filenames or masks are sent with these requests.

The [worker](../js/image/subject-worker.js) produces a soft subject mask. It uses RGB channels with ImageNet normalization at 320 × 320 for U²-Netp. MODNet uses RGB scaled to −1 through 1, a 512-pixel long edge and dimensions rounded to multiples of 32. The mask can be adjusted at up to 1,400 pixels on the long edge. Compositing samples the original or perspective-corrected image up to Image’s existing editing limits. See [the Edge comparison](../../tests/background-results.md).

## Translator

Translator fetches the packs in [the manifest](../js/translator/files.mjs) on demand. The downloaded bytes are checked against their lengths and SHA-256 digests, including cached workers. Local `.bin` files contain gzip data so static hosts deliver them without changing the underlying files. Multilingual Whisper recognition uses the same verified assets and cache as Video Maker. The other packs have a separate removable cache. The browser can also use installed language services where it exposes on-device availability.

To rebuild, prepare the following inputs in a scratch directory outside the site and run `node scripts/pack-translator.cjs <directory>`. Review any digest changes before publishing.

* Extract `package/worker` from [@browsermt/bergamot-translator 0.4.9](https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz). The [Bergamot source](https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98) and [Mozilla models](https://github.com/mozilla/translations) use [MPL 2.0](translator/MPL-2.0.txt). The build adapts the worker to accept a verified WASM buffer and JS glue URL. The request protocol is version specific.
* Get the tiny release files from [Mozilla’s catalog](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json). Use snapshot `h1-2025_KoJuCNf_Q42R2Bz6j2jlOQ` for English to Hindi and `h1-2025_IcUQD-GbSJWB6WV08oDoEw` for Hindi to English. Under `models/<pair>/<snapshot>/exported/` save the compressed model, lexicalShortlist and vocab entries as `<pair>-<key>.gz`, using `en-hi` or `hi-en` as the pair. The [build script](../../scripts/pack-translator.cjs) copies these bytes unchanged.
* Extract `package/dist/vosk.js` from [vosk-browser 0.0.8](https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz). The script extracts the [browser worker](https://github.com/ccoreilly/vosk-browser/tree/adf09505c686e1be31dd3bcf1e1ab7604c27b4b9), removes debug serialization of samples and disables duplicate storage in IndexedDB. The [Hindi model](https://alphacephei.com/vosk/models/vosk-model-small-hi-0.22.zip) has SHA-256 `7c50a10866889f0ac21d912c20537a055a597ed09fc1d3e5bcd798f9f0017e48`. Repack it with bsdtar using `tar -czf vosk-hi.tar.gz @small-hi.zip`. Both the worker and model use [Apache 2.0](translator/Apache-2.0.txt).

### Mithi neural speech

Playback in the eleven Mithi languages defaults to Charvi from [Oomni Mithi v1 Edge](https://huggingface.co/Oomni/mithi-v1-edge/tree/7daa03162a35644293950c8db367d9690e9552ee), available under [Apache 2.0](translator/Apache-2.0.txt). The ten voices share one pack. The [pinned browser demo](https://huggingface.co/spaces/Oomni/mithi-v1-edge-demo/tree/dcdf741ae787846167245e7b6e78cc39735f689f) supplies the inference engine, phoneme conversion and [eSpeak NG](https://github.com/echogarden-project/espeak-ng-emscripten) pronunciation backend. The latter uses [GPL-3.0](https://huggingface.co/spaces/Oomni/mithi-v1-edge-demo/blob/dcdf741ae787846167245e7b6e78cc39735f689f/vendor/espeak/COPYING). Audio synthesis runs in [ONNX Runtime Web 1.20.1](https://github.com/microsoft/onnxruntime/tree/v1.20.1) (MIT). Download requests contain fixed asset URLs. A worker loads verified bytes locally. The language pair and voice identifiers can be saved on this device. No transcript is persisted.

The [speech text processor](../js/translator/hindi-text.mjs) adapts the Mithi frontend for JavaScript. It expands Hindi numbers and times, extracts phonemes and uses a filtered IndicBERT vocabulary for all ten Indic languages and English. This avoids loading Pyodide. To regenerate the [manifest](../js/translator/hindi-files.mjs) and dictionary, put the remote files specified in [the build script](../../scripts/pack-hindi.cjs) into a separate directory by basename. Include `spiece.model.gz` and `old2new.npy.gz` from the model's `onnx/` folder and extract `mithi_tts/vocab.json` from the demo's `mithi_py.zip` into the same directory, preserving its path. Run `node scripts/pack-hindi.cjs <directory>`. The generated `hindi-words.bin` contains the compressed phoneme vocabulary, selected word pieces, scores and remapped IDs. The browser downloads the remaining dependencies on approval.

### International language packs

The [language catalog](../js/translator/catalog-data.mjs) is generated by [pack-languages.cjs](../../scripts/pack-languages.cjs). Entries contain an asset name, exact byte count, SHA-256, URL and an optional gzip flag. All model requests go directly to their hosts after approval. The browser verifies the downloaded bytes and caches reusable dependencies. Recognizers, translators and voices run locally. Some pairs use two translation steps through English. Translation quality varies by direction.

* The [Mozilla release records](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models/records) specify directed Bergamot models and hashes. Where the entire direction matches the published checksums, the site uses [a pinned mirror of the Firefox models](https://huggingface.co/midudev/firefox-translations/tree/6f6acd72c26975a06a8e61b72d1fbacbd184c23f). Remaining directions use gzip exports from the [official catalog](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json), downloaded via Google Cloud Storage’s browser-compatible JSON API. Each uses the release’s own vocabulary and shortlist.
* [Indic Translate Mini](https://huggingface.co/sulabhkatiyar/indic-translate-mini) provides experimental translation for Assamese, Punjabi and Odia. Both directions share the encoder, embeddings, vocabulary, vocabulary masks and output projection. Its [license](https://huggingface.co/sulabhkatiyar/indic-translate-mini/blob/main/LICENSE) references the underlying corpora and their individual conditions. Check these terms for your use.
* The [IndicConformer exports](https://huggingface.co/OpenVoiceOS-Model-Exports/ai4bharat-indicconformer-or-onnx) supply separate quantized speech recognizers for ten languages. Each consumes 16 kHz audio via the local log-mel frontend. The worker converts signed convolution weights and their zero points together in memory for WebAssembly. The original verified files stay in the cache.
* [Piper](https://huggingface.co/rhasspy/piper-voices) supplies individually selectable single-speaker voice models. Each voice has its own model card linked from Settings. [eSpeak NG for Emscripten 0.3.5](https://www.npmjs.com/package/@echogarden/espeak-ng-emscripten/v/0.3.5) supplies the international pronunciation dictionaries and basic voices. Mithi and its basic voices use the smaller Mithi pronunciation pack.

To refresh the catalog, prepare a scratch directory with the following pinned inputs and run `node scripts/pack-languages.cjs <directory>`. To reproduce the current assets, use the revisions and URLs in the generated manifest. The public release registries are mutable, so review changes to file lists, versions, licenses and checksums before publishing.

1. Store the Mozilla records and catalog as `firefox.json` and `registry.json`, and the Hugging Face mirror metadata with file hashes as `mirror.json`. Store compressed exports using their manifest asset name plus `.gz`.
2. Use Hugging Face model API metadata with `?blobs=true` for `indic-translate-mini.json`, `asr-<code>.json` and `pipermeta.json`. Keep each recognizer’s vocabulary as `asr-<code>-vocab.txt`.
3. Put Indic Translate Mini’s manifest, referenced ONNX and NumPy files, `slice_ids.npy`, tokenizer vocabulary and masks in `mini/`. Place the Piper voice index in `piper/voices.json` and each selected model configuration in `piper/<key>.json`. Prefix the two international eSpeak files with `full-`.

## Printed text recognition

The OCR tool uses the unmodified browser worker from [Tesseract.js 7.0.0](https://github.com/naptha/tesseract.js) and the three LSTM-only builds from [tesseract.js-core 7.0.0](https://github.com/naptha/tesseract.js-core). See the [worker license](tesseract-7.0.0/LICENSE.md), [third-party notices](tesseract-7.0.0/worker.min.js.LICENSE.txt) and [core license](tesseract-7.0.0/LICENSE). The worker selects one WebAssembly build per session according to SIMD support. The worker protocol in `assets/js/ocr/engine.js` is version-specific.

To reproduce, install these exact packages with `npm install --ignore-scripts --save-exact` outside the website. Copy `dist/worker.min.js`, its notices, the licenses and `tesseract-core*-lstm.wasm.js`. Copy only `4.0.0_best_int/<code>.traineddata.gz` from each [language data package](https://github.com/naptha/tessdata). The npm wrappers list MIT. The upstream [Tesseract language models](https://github.com/tesseract-ocr/tessdata_best) are distributed under Apache 2.0. English, Hindi, Bengali, Marathi and Tamil use these local models.

The other 118 models come from the [pinned Apache 2.0 tessdata_fast repository](https://github.com/tesseract-ocr/tessdata_fast/tree/87416418657359cb625c412a48b6e1d6d41c29bd). OCR fetches selected models from `raw.githubusercontent.com` without cookies or a referrer. The host can see the requested language codes. Recognition and all document processing run on the device. Fetch checks the SHA-256 integrity value and can reuse cached responses. If the browser has evicted a model, it will need a connection to download it again.

For upgrades review all root `*.traineddata` files. Exclude the equation and orientation data (`equ` and `osd`) and the `frk` symlink to `deu_latf`. Script-wide packs are separate from the language list. Update the revision in `assets/js/ocr/packs.mjs` together with byte lengths and Base64 SHA-256 values of the raw remote files. Local entries have only a compressed byte length. Update names and aliases in `assets/js/ocr/languages.mjs` and run the [model audit](../../tests/README.md).

Searchable PDF export loads [bidi-js 1.0.3](https://www.npmjs.com/package/bidi-js/v/1.0.3) for lines containing right-to-left scripts. Copy `dist/bidi.min.mjs` and the [MIT license](bidi-js-1.0.3/LICENSE.txt) from the npm archive with integrity `sha512-RKshQI1R3YQ+n9YJz2QQ147P66ELpa1FQEg20Dk8oW9t2KgLbpDLLp9aGZ7y8WHSshDknG0bknqGw5/tyCs5tw==`.

The 573-byte invisible search font is the byte array from [Tesseract 5.5.2 pdf_ttf.h](https://github.com/tesseract-ocr/tesseract/blob/5.5.2/src/api/pdf_ttf.h), authored by Zdenko Podobny, copyright 2020 Google Inc., Apache 2.0. Extract the hexadecimal byte values in order as `pdf.ttf`. Its SHA-256 is `DBBBBA44717F3C6DFDB4AB8DD5D231BA16EF002D75CEDB820824CE6063C0A5EE`.

Npm archive integrity values

```
tesseract.js@7.0.0       sha512-exPBkd+z+wM1BuMkx/Bjv43OeLBxhL5kKWsz/9JY+DXcXdiBjiAch0V49QR3oAJqCaL5qURE0vx9Eo+G5YE7mA==
tesseract.js-core@7.0.0  sha512-WnNH518NzmbSq9zgTPeoF8c+xmilS8rFIl1YKbk/ptuuc7p6cLNELNuPAzcmsYw450ca6bLa8j3t0VAtq435Vw==
@tesseract.js-data/eng@1.0.0  sha512-mbTumm6KQPUHyzTPQaF3ObXYnx0SqqfV2nabqFVQBwD6Kl7PhGSLSzOlfFTWy0P3BjghaSKA2W9GB19Jk+ZcTg==
@tesseract.js-data/hin@1.0.0  sha512-MB6WY6g4SAtrs+Xuyz5JDDsLFCykCwIESV7M9KkyxF71bxBqhLa8e7GJi5yGa/Wl6V4nuC7LWX/EMdSyTINTvg==
@tesseract.js-data/mar@1.0.0  sha512-3B83EhpgASO72vWSCqVUWDscEeN5e1vGEEeVrm2HNvu7k7yG/zNK6LRy8T9XlBd5aT7S69vOoHPz7dBcEzXmyQ==
@tesseract.js-data/ben@1.0.0  sha512-KFbl8YlVGZnhlJmlM45j1Cndek8QCGMwXu8JNtE8c4oDgKCy8c1PviIWC5ih5hBGjMPHi6yBaR+Gr0FRda/pIg==
@tesseract.js-data/tam@1.0.0  sha512-WzseHnA88dfhrGZJ8DWHc2+o3l3L+yA/LTAGHPrpgIUD1I24kfd9dhQ+s8CvxLxa1awr7fdncUsQIqo0p+HRnQ==
```

## Video processing

Video Maker loads the unmodified [Mediabunny 1.66.8 module and source package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz) on demand. The TypeScript source is under `package/src` and is distributed under the [Mozilla Public License 2.0](mediabunny-1.66.8/LICENSE).

Run `npm pack --ignore-scripts mediabunny@1.66.8` in a temporary directory. Verify the archive against `sha512-/1FZuI/nWLOxvDSNTyTh5dYaVenQvAzfBm3c+jkVCiaPeuR1rSoEKS5plM8l8cJxp2TLD3BhNNtYVp4lHkh4Og==`. Extract and copy `package/dist/bundles/mediabunny.min.mjs` and `package/LICENSE` into `mediabunny-1.66.8/`. The 767,157-byte module has SHA-256 `E3792BDB58F6EA8DE3D74A30B380057661A7621447A54DF21090A0B3C8DA8D8B`.

### Optional automatic captions

The video editor downloads [Transformers.js 3.8.1](https://www.npmjs.com/package/@huggingface/transformers/v/3.8.1), its ONNX Runtime WebAssembly binary from jsDelivr and the [quantized Whisper Tiny model](https://huggingface.co/Xenova/whisper-tiny/tree/5332fcc35e32a33b86612b9a57a89be7906102b1) from Hugging Face only when the user chooses automatic captions. These nine files total 66,106,319 bytes before HTTP compression. They are separate from the site bundle.

`assets/js/video/speech-files.mjs` lists the source URLs, lengths and SHA-256 hashes. Check every file when updating either dependency, increment the cache version, then run the opt-in Edge test described in `tests/README.md`. The worker verifies fresh and cached bytes before loading them. Model downloads omit credentials and referrer. Only the model and runtime files go in the dedicated cache, which the user can remove in Text → Automatic captions.

## MP3 export

Audio Cutter loads [LAME](https://lame.sourceforge.io/) through the standalone ES module from [@breezystack/lamejs 1.2.7](https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) in a worker only for MP3 exports. To reproduce it, run `npm pack --ignore-scripts @breezystack/lamejs@1.2.7` in a temporary directory. Copy `package/dist/lamejs.js` to `lamejs-1.2.7/lamejs.js` and `package/LICENSE` to `lamejs-1.2.7/NOTICE.txt`. The [LGPL](https://www.gnu.org/licenses/lgpl-3.0.txt) and [GPL](https://www.gnu.org/licenses/gpl-3.0.txt) texts are included alongside the module.

## Barcode labels

`barcode/codec.mjs` contains JsBarcode 3.12.3 (MIT) for encoding and selected ZXing 0.21.3 readers (Apache-2.0) with ts-custom-error 3.3.1 (MIT). The build copies license files alongside the module. All processing runs locally.

To rebuild from the repository root with PowerShell, use a temporary folder outside the repository.

```powershell
$work = Join-Path $env:TEMP 'jeerovan-barcode'
npm.cmd install --prefix $work --ignore-scripts --no-save jsbarcode@3.12.3 @zxing/library@0.21.3 ts-custom-error@3.3.1 esbuild@0.25.12
$env:NODE_PATH = "$work\node_modules"
node scripts/build-barcode.cjs $work
```

## Meme captions

Anton is bundled under the SIL Open Font License 1.1. Run `npm pack --ignore-scripts @fontsource/anton@5.3.1` and copy `package/files/anton-latin-400-normal.woff2` and `package/LICENSE` to `anton-5.3.1/`.

## Signature fonts

Signature Maker loads the Latin 400 normal WOFF2 files locally when typing. For each of `great-vibes`, `dancing-script`, `caveat` and `sacramento`, run `npm pack --ignore-scripts @fontsource/<family>@5.3.1`. Copy `package/files/<family>-latin-400-normal.woff2` and `package/LICENSE` to `signature-fonts/<family>/`. All four fonts use the SIL Open Font License 1.1.

## Imported GIF templates

Vector Lottie previews use the expressions-free canvas module from [lottie-web 5.13.0](https://www.npmjs.com/package/lottie-web/v/5.13.0) with its [MIT license](lottie-web-5.13.0/LICENSE.md). Run `npm pack lottie-web@5.13.0 --ignore-scripts` in a scratch directory and verify SHA-256 `00f306a9b5669abf9622c418b549681d1b858e0b7fa7ea6adc0772ca57c3fd4f`. Copy `build/player/esm/lottie_light_canvas.min.js` and `LICENSE.md` into `assets/vendor/lottie-web-5.13.0/`. The player loads on demand after inspecting the vector data. Run the template import tests after changes.

## GIF encoding

Existing animations are opened in a worker with [omggif 1.0.10](https://www.npmjs.com/package/omggif/v/1.0.10). Its MIT notice is included in the source. Use `npm pack omggif@1.0.10 --ignore-scripts` (SHA-512 `LMJTtvgc/nugXj0Vcrrs68Mn2D1r0zf630VNtqtpI1FEO7e+O9FP4gqs9AcnBaSEeoHIPm28u6qgPR0oyEpGSw==`), extract omggif.js and replace the CommonJS footer with `export {GifReader}`.

The GIF Maker worker uses [gifenc 1.0.3](https://www.npmjs.com/package/gifenc/v/1.0.3) under its [MIT license](gifenc-1.0.3/LICENSE.md). Run `npm pack gifenc@1.0.3 --ignore-scripts` in a scratch directory. Verify `sha512-xdr6AdrfGBcfzncONUOlXMBuc5wJDtOueE3c5rdG0oNgtINLD+f2iFZltrBRZYzACRbKr+mSVU/x98zv2u3jmw==` and copy `dist/gifenc.esm.js` and `LICENSE.md` into `assets/vendor/gifenc-1.0.3/`. Run the GIF tests after changes.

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

## Résumé PDF font support

Résumé Builder loads [@pdf-lib/fontkit 1.1.1](https://registry.npmjs.org/@pdf-lib/fontkit/-/fontkit-1.1.1.tgz) only when exporting text beyond the standard PDF fonts. It embeds subsets of the Liberation Sans files distributed with PDF.js. The library is Andrew Dillon's MIT-licensed fork of Devon Govett's fontkit.

Run `npm install --prefix <temporary-directory> --ignore-scripts --no-save @pdf-lib/fontkit@1.1.1` and copy `dist/fontkit.umd.min.js` from the installed package to `fontkit-1.1.1/fontkit.js` (758,440 bytes). Keep the [upstream MIT license](https://github.com/foliojs/fontkit/blob/master/LICENSE) in `LICENSE.txt` and the pako dependency's MIT license in `PAKO-LICENSE.txt`.

## Reproduction and upgrades

The npm integrity values for this snapshot are

```
pdfjs-dist  sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==
pdf-lib     sha512-V/mpyJAoTsN4cnP31vc0wfNA1+p20evqqnap0KLoRUN0Yk/p3wN52DOEsL4oBFcLdb76hlpKPtzJIgo67j/XLw==
@pdf-lib/fontkit  sha512-KjMd7grNapIWS/Dm0gvfHEilSyAmeLvrEGVcqLGi0VYebuqqzTbgF29efCx7tvx+IEbG3zQciRSWl3GkUSvjZg==
```

Install the exact packages in a scratch directory using npm with `--ignore-scripts`. Check the package lock integrity and notices. Copy the files listed above, keeping the reader and worker together. For upgrades, review API and license changes, update versioned paths in `assets/js/pdf/reader.js` and `tests/preservation.js`, record the new versions, sizes and integrity values, and rerun [browser and preservation checks](../../tests/README.md). Verify deployed module MIME types and decoder requests before cutover.
