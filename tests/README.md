# Browser utility checks

## Markdown, diagrams and charts

Run `node tests/flowchart.mjs` for Mermaid board parsing, saved positions, label escaping and source-only syntax. Run `node tests/chart-model.mjs` for CSV, TSV, JSON, numeric values, grouping, sorting and series validation.

Run `node tests/editors.cjs` with Playwright Core and Microsoft Edge. Append `markdown`, `mermaid` or `charts` to check one utility. The suite starts a loopback server, blocks external requests, tests editing, imports, downloads, navigation and narrow layouts, and checks the Markdown print view and Mermaid touch gestures. Test phone interactions on real devices separately.

## Tables and PDF conversion

Run `node tests/csv-model.mjs` for parser, delimiter, quoting, formula protection, sort and cleanup checks including 80,000 rows. The browser suites below use the Edge setup in this document, Node 22.13 or later for `node:sqlite`, and JSZip from the Mammoth install. Use a separate empty output directory for each suite.

- `node tests/csv.cjs <scratch>` sends synthetic clipboard events with web tables, merged cells and 15,000 rows. It also checks a 50,000-row file, editing, undo and redo, filtering, statistics, PDF extraction, screenshot OCR, CSV, XLSX cell contents, SQLite integrity and PDF text.
- `node tests/compressor.cjs <scratch>` checks size targets, unreachable limits, cancellation, text and links in an independent PDF reader, duplicate filenames, invalid input and ZIP output. Keep `sample-digitally-signed.pdf` in the repository root to exercise the signature guard.
- `node tests/wordpdf.cjs <scratch>` checks DOCX layout, tables, images, text, page breaks, orientation, margins, page numbers, invalid files and batch downloads.

Each suite checks narrow Edge layouts. Also try copying from a real website and opening the generated files in the target spreadsheet and document viewers on a phone.

## Document tools

Run each command in the Edge setup below with an empty scratch directory. The scripts create local examples, reject unexpected network requests and save the resulting files and screenshots for inspection.

- `node tests/fill.cjs <scratch>` checks form values and widget appearances, text placement on a rotated page, drawn, typed and imported signatures, draft recovery, undo, removal and flattened output. The signed document guard also runs when `sample-digitally-signed.pdf` is available.
- `node tests/scanner.cjs <scratch>` checks edge detection, corner adjustments, rotation, a simulated camera, reordering, JPEG and PDF export, OCR readback and size limits. It also tries `sample-large-image.jpg` and `NVME.HEIC` when available.
- `node tests/pdfword.cjs <scratch>` uses Mammoth to inspect DOCX headings, text, tables and pictures. It checks mixed native and scanned pages, manual corrections, cancellation, page ranges and export options.

All three suites check desktop and narrow layouts. Use a real phone to confirm camera focus, permission prompts, keyboard behavior and downloaded files.

## Media tools

Run `node tests/recorder-model.mjs` to verify sample counts, pause and stop behavior, the 90-minute boundary, waveform peaks, silence cuts and bookmark positions.

Run `node tests/recorder.cjs <scratch>` in the Edge setup with FFmpeg on PATH and the [RNNoise runtime](../assets/js/noise/media.js) saved as `rnnoise.mjs` in the scratch directory. The suite uses Edge's simulated microphone. It checks input selection, pause, resume, playback, bookmarks, cleanup, WAV and MP3, both handoffs, mobile widths, interrupted recording recovery, cross-tab deletion, navigation, device loss, storage failure and permission changes. Confirm physical microphone quality and mobile interruptions separately over HTTPS or localhost.

Run `node tests/noise-model.mjs`, `node tests/upscaler-model.mjs` and `node tests/remover-model.mjs` for audio timing, pause handling, tile coverage, size limits, edge crops and model input masks.

The three Edge tests below require Playwright Core, FFmpeg and a scratch directory. They intercept model requests using local fixtures, block other external requests and check that media stays on the device. Use an isolated directory because the tests write recordings, images and screenshots there.

- `node tests/noise.cjs <scratch>` uses `utterance.wav` (a clear five-second voice clip) and `rnnoise.mjs` from the [noise manifest](../assets/js/noise/media.js). The test generates a noisy track, measures noise in gaps and checks that speech stays aligned. It also checks microphone input, shortened pauses, WAV, MP3, unchanged video frames and three handoffs.
- `node tests/upscaler.cjs <scratch>` uses `upscale.onnx` from the [upscaler manifest](../assets/js/upscale/editor.js). It checks tile boundaries, alpha, comparison, zoom, export formats and Image Editor.
- `node tests/remover.cjs <scratch>` uses `lama.onnx` from the [remover manifest](../assets/js/remover/fill.js). It marks an object on the test photo and checks removal, pixel preservation outside the selection, brush editing, cancellation and undo.

Both image suites expect the 512 × 512 [scikit-image astronaut image](https://github.com/scikit-image/scikit-image/blob/v0.22.0/skimage/data/astronaut.png) as `photo.png` and the [three ONNX Runtime files](../assets/js/shared/ort-files.mjs) by basename under `<scratch>/../translator/neural-hi/`. Use the [dependency notes](../assets/vendor/README.md) to check the sources. Also assess real-world speech, photo texture and object fills visually or by ear. Automated signal and pixel checks alone cannot judge perceived quality.

Run `node tests/separation-model.mjs` for stereo reconstruction, silent and invalid predictions, and partial windows. Run `node tests/separation.cjs <separation-directory> <translator-fixtures>` with Playwright Core, Edge and FFmpeg. Supply the four `*.fp16.onnx` files from the [pinned release](../assets/js/separation/files.mjs) in the separation directory and save the [Spleeter demo](https://github.com/deezer/spleeter/blob/master/audio_example.mp3) as `example.mp3` there. The [upstream project](https://github.com/deezer/spleeter#quick-start) credits “Slow Motion Dream” by Steven M Bryant and collaborators under CC BY 3.0. Use the translator directory described below with `utterance.wav`, ONNX Runtime and the basic eSpeak files in `neural-hi/`.

The Edge suite serves the verified models locally, checks consent, playback, WAV and MP3 downloads, ZIP reconstruction across processing windows, 48 kHz resampling, narrow layouts, Audio Cutter, video input, Dubbing Studio and cache removal. Also listen for residual vocals, reverb and missing instruments on a representative song. Reconstruction checks timeline accuracy and cannot measure how well individual sounds were isolated.

The separator checks also cover high melodic passages across processing windows, mixed voice protection, moving a passage to the backing track, shared export gain and undo. For a listening check, try a song with an instrumental solo. Open Clean up vocals, audition a suggestion and compare the vocal and instrumental tracks after moving the passage.

Run `node tests/dubbing-model.mjs` for the 90-minute boundary, timed dialogue, speaker voices and saved scripts. Run `node tests/dubbing.cjs <scratch-directory> <translator-fixtures>` in Edge with Playwright Core and FFmpeg. The fixture directory contains `utterance.wav` (the English train station recording), `captions/` with Whisper Tiny and `neural-hi/` with Mithi and ONNX Runtime as described below. The test uses local models for English-to-Hindi dubbing and verifies the compressed video track stays unchanged. It covers consent, script editing, synchronized audio, WebM, MP4, subtitles, cache reuse, phone widths and resuming a ten-minute recording.

Append `long` to run the separate 90-minute export test. It uses a low-frame-rate synthetic video with dialogue near the start and end, verifies the output tracks and decodes the last four seconds to check for speech. This exercises long timelines and streamed export. Sustained speech throughput and actual phone memory limits require separate device tests.

Run `node tests/tts-model.mjs` to check voice selection, script validation and sentence splitting. Run `node tests/tts.cjs <scratch-directory> <translator-fixtures>` with Playwright Core and Microsoft Edge. Put the pinned Mithi and ONNX Runtime files in `neural-hi/`, the international eSpeak files in `languages/` and the Spanish Davefx model and JSON configuration in `languages/piper/` under the Translator fixture directory. Use the same filenames as the Translator tests. The suite serves these files locally, exercises download consent and cancellation, mixes Spanish and Hindi, verifies the WAV pause and captions, decodes MP3, checks the ZIP and opens the narration in Audio Cutter. It also checks the Word Counter handoff, basic English voice and layouts down to 320 px.

Run `node tests/subtitles-model.mjs` to check SRT and WebVTT parsing, timing changes, splits, merges and bilingual exports. Run `node tests/subtitles.cjs <scratch-directory>` with Edge, Playwright Core and FFmpeg. This uses generated media and the local English to Hindi models. It checks editing, playback, undo, download consent, translation, reuse, file recovery and layouts down to 320 px. The Transcription test also passes an edited transcript and its media to Subtitle Editor.

Run `node tests/transcription-model.mjs` for speech segmentation, absolute timestamps and subtitle formatting. For the Edge integration test, run `node tests/transcription.cjs <scratch-directory> <captions-directory> <short-english.wav> <expected-word>` with FFmpeg on PATH. Use a clear phrase under six seconds with the expected word in the first sentence. The captions directory contains the pinned [Whisper Tiny files](../assets/js/video/speech-files.mjs) by basename, with both ONNX files in `onnx/`. The suite serves these files locally and uses a Web Audio stream for microphone input. It checks consent, a damaged download, playback after two minutes of silence, cancellation, audio and video imports, microphone release, editing, text and subtitle exports, cache removal and narrow layouts.

Run `node tests/background.cjs <fixtures> <runtime>` with Playwright Core and Microsoft Edge. Use a scratch folder containing `coffee.png`, `astronaut.png` and `chelsea.png` from [scikit-image v0.22.0](https://github.com/scikit-image/scikit-image/tree/v0.22.0/skimage/data), plus the [pinned models](../assets/vendor/README.md#background-removal) saved as `u2netp.onnx` and `model_fp16.onnx`. The runtime directory contains the three [shared ONNX Runtime assets](../assets/js/shared/ort-files.mjs) by basename. The test serves these fixtures locally. It checks consent, real output pixels, touch brushes, edits, replacement backgrounds, batch rotation, model reuse, cancellation and rejected downloads. See [model measurements](background-results.md) for the selection criteria and remaining phone checks.

For the full Hindi neural speech test append the Mithi scratch directory from the [dependency notes](../assets/vendor/README.md) as the fourth argument to the recorded microphone test below. This also checks voice preview, stop, switching, persistence, cache reuse, automatic Hindi playback and removal. The recordings use local fixtures. Assess the voice quality by listening to **Settings → Hindi voice → Preview** on a speaker or headphones.

Run `node tests/translator.cjs` with Playwright Core and Microsoft Edge for Translator’s English and Hindi pair. It tests real local translation models, opt-in and canceled downloads, damaged files, cache reuse, both directions, layouts, swapping, clearing and leaving the page. It also simulates installed recognition and slow downloads to check that recording ends before translation, stalled requests time out and active transfers can continue.

For paired mode, start `node tests/server.cjs` on port 8080 and run `node tests/translator-pair.cjs` in another terminal. The test uses the disposable pairing Worker, real WebRTC channels, bundled English and Hindi models and simulated local speech devices. It covers independent language choices, drafts, simultaneous translations, voice controls, switching tools and reusing an existing connection.

Run `node tests/translator.cjs <fixtures> <english.wav> <hindi.wav>` for recorded microphone input and voice playback. Put the pinned Video Maker speech files under `<fixtures>/captions` with the ONNX files in `captions/onnx` and the two Mithi basic voice files (`espeak-ng.js` and `espeak-ng.data`) in the fixture root. See [dependency notes](../assets/vendor/README.md). Use a clear English recording containing “train station” and [Google FLEURS Hindi](https://huggingface.co/datasets/google/fleurs/tree/main/data/hi_in) test file `10027305580492162464.wav`. This optional test supplies media streams and intercepts model requests locally. It requires no physical microphone. Test real microphones, device voices and mobile audio permissions separately over trusted HTTPS.

Run `node tests/live-phrases.mjs` for the pause, silence, duration and stop boundaries used by Live Speech Translator. For its Edge test, put the English and Hindi recordings from the microphone test above in the fixtures directory as `utterance.wav` and `test-hindi.wav`. The English recording should contain two sentences separated by at least one second of silence, with “train station” in the first. Run `node tests/live-translator.cjs <fixtures>` with the same Whisper files under `captions/`. The test feeds recorded speech to a virtual microphone, switches languages on the same stream, translates in both directions and checks manual correction, permission errors, microphone release and narrow screens. It intercepts device speech to verify playback is opt-in and pauses capture.

Run `node tests/translator-languages.cjs` to validate every translation route, the language selectors, download consent and the mobile layout in Edge. Pass the language catalog scratch directory as an argument to exercise real translation, speech input, synthesis and file reuse. The full run verifies Spanish through English to French, Bengali, simplified Chinese, Punjabi and Odia, the Spanish Piper voice, Odia recognition and non-silent audio from all eleven Mithi languages. Audio checks cover format and signal, not pronunciation quality.

For that full run, use the layout in the [dependency notes](../assets/vendor/README.md). Store the Mithi files under `../neural-hi` relative to the scratch directory. Include the uncompressed `en-es`, `es-en`, `en-fr`, `en-bn` translation assets by manifest name, compressed `en-zh-Hans` assets with a `.gz` suffix, `piper/es_ES-davefx-medium.onnx`, and `or.int8.onnx`. Use `or.wav` for the [FLEURS Odia](https://huggingface.co/datasets/google/fleurs/tree/main/data/or_in) test recording beginning “ଯେଉଁ ଯୁଗରେ ଘଟଣାଗୁଡ଼ିକ ଘଟିଥିଲା”. The test serves the fixtures over loopback and blocks external requests.

For a full language check, extract the [pinned Tesseract fast data archive](https://github.com/tesseract-ocr/tessdata_fast/archive/87416418657359cb625c412a48b6e1d6d41c29bd.zip) outside the site. Run `node tests/ocr-models.cjs <directory-containing-traineddata-files>` with Playwright Core and Edge. It substitutes the local files for external model downloads, checks their integrity through the normal browser code and exercises all 123 distinct language models and variants. It also verifies English/French recognition, rejects a corrupted download and checks Arabic, Chinese and Japanese searchable PDFs. The multilingual print examples require matching fonts. The all-model smoke check tests compatibility with the worker. It does not measure language accuracy.

Run `node tests/ocr.cjs <output-directory>` in the same Edge setup as Text Compare. It covers on-demand private recognition, English and Hindi, a mixed PDF, automatic rotation, editing and review, searchable PDF and TXT round trips, failed model loading, stopping a batch, camera simulation and narrow layouts. It also exercises direct image and PDF imports in Word Counter and Text Compare, including OCR on and off, text order and recovery from a failed paired import. See [OCR measurements and reproduction steps](ocr-results.md) for the separate benchmark.

Run `node tests/unsigned.cjs <output-directory>` in Edge to exercise the unsigned copy prompt, cancellation, mixed selections, unedited downloads, rotations and verification of a deliberately changed page. When the ignored local `sample-digitally-signed.pdf` is present the suite also compares its page text and rendered pixels, checks the copy for signature objects and verifies the source SHA-256. The test excludes annotations when comparing the underlying page content.

Run `node tests/compare-model.mjs` for randomized diff and merge checks, Unicode, mixed line endings, filters, decoding and reports. Run `node tests/compare.cjs <output-directory>` with Playwright Core, pdf-lib and Microsoft Edge for live comparisons, file picker and drop, both source transfer directions, undo and redo, selective merges, text downloads, responsive layouts, worker results, privacy and navigation. Synthetic PDFs cover PDF pairs, mixed text files and PDFs, skipped pages, cancellation, failed imports and a PDF larger than the extracted text limit. Use an output directory outside the website. Test files are generated in memory.

Run `node tests/video-model.mjs` for clip timing, beat estimates, silence cuts, subtitle boundaries and reusable styles. With Playwright Core and Microsoft Edge installed, run `node tests/video-export.cjs <output-directory>` for a 15-second H.264/AAC sync check and `node tests/video.cjs <output-directory>` for the complete editing flow. Use a temporary output directory outside the website. The tests serve the site on loopback and check actual media downloads, cancellation, navigation, bad input recovery and layouts from 320 to 1280 pixels. The editor suite uses the local 12-second `to-buggers.mp4` when present or its generated example otherwise.

The benchmark's heap reading covers JavaScript only. Check graphics memory, speed and device heat separately on real phones. Use trusted HTTPS for remote device testing. Plain HTTP over the LAN should show the compatibility notice.

Add `--generated` to `tests/video.cjs` to force the bundled example. The suite checks a 700,000-byte cap, decoded sound, duration and frames, the split comparison and separate SRT export. It permits only loopback requests.

For the separate opt-in speech test run `node tests/video-speech.cjs <speaking-video.mp4> <expected-word> --download` in Edge. Use a short local English recording with the expected word in its first sentence. This downloads about 66.1 MB of verified speech engine and model files into a fresh browser profile. The test exercises undo and cancellation, blocks external requests during cached recognition and removes the model. The normal video suite requires no model download.

Run `node tests/resume-model.mjs` for calendar totals, keyword matching, earlier project files and template order. The Edge suite also checks all seven examples, overlapping dates, the recruiter preview, photo cropping, project recovery and photo-free PDF and DOCX exports.

Run `node tests/resume.cjs <output-directory>` in Microsoft Edge with the dependencies below. This uses fictional applicants to check layout, text order, links, page breaks, overflow, version isolation, project recovery and narrow touch layouts. MuPDF reads and renders the downloaded PDFs. Mammoth checks the text and links in the editable DOCX files. Visual pagination in Word depends on the installed fonts and layout engine.

Run `node tests/audio.cjs <output-directory>` with Playwright Core and Microsoft Edge. This creates its own cue recordings, checks precise trim positions, fades, joins, clip order, MP3 reimport, WAV samples, ZIP contents, cancellation and mobile layouts. The multitrack test compares preview samples with the exported mix and checks track selection, independent undo, offsets, volume, mute and clipping protection. An optional mono `speech.wav` over 2.125 seconds in the output directory adds a speech trim check.

Run `node tests/barcode.cjs <output-directory>` with Microsoft Edge, Playwright Core, pdf-lib and MuPDF installed as described below. It checks Code 128, EAN-13, EAN-8 and UPC-A, spreadsheet mapping, invalid rows, copies, digital readback, downloads, templates and touch layouts. MuPDF independently renders the exported A4 and thermal samples for decoding. For a physical check, print the calibration PDF at actual size, measure the ruler, then print and scan the first and last labels on your stock.

Run `node tests/perspective.cjs <output-directory>` with Playwright Core and Microsoft Edge available. This exercises the shared four-corner transform, image and PDF downloads, raster and text page verification, touch layouts and undo. The test generates its own document and photo fixtures.

Run `node tests/meme.cjs <output-directory>` with Playwright Core and Microsoft Edge available. This checks template geometry, keyboard and pointer edits, project recovery, still and animated files, batch downloads and responsive layouts. The local files `sample-large-image.jpg`, `NVME.HEIC` and `to-buggers.mp4` enable additional media checks when present. Keep test downloads and screenshots outside the repository.

Run `node tests/server.cjs` from the repository root. Open [the homepage](http://127.0.0.1:8080/) or [the browser checks](http://127.0.0.1:8080/tests/). Both use static files over HTTP. The test page uses only [review.pdf](baseline/review.pdf), a generated document. Back to home and the utility links preserve drafts in this tab. Refreshing discards all drafts.

## Baseline on 16 December 2026

The repository started on `main`, tracking `origin/main` at `475301b1c529d7939f73345b0a320350df24fb23`. The plan, combined PRD and two individual PRDs were present and untracked. Serena created local project metadata. No tracked changes or Pages workflow were present. The anonymous Pages API returned 404. Confirm the actual publishing source in repository settings before release. No changes were published. Before cutover, retain the known-good revision and matching assets. If a later cutover fails, restore both utility directories and their references in a corrective commit, keep the game retired and retest bookmarks.

The [baseline folder](baseline/) contains 360 × 800 and 1440 × 800 screenshots from headless Edge. The original Tailwind, Fabric and Mozilla scripts were replayed from downloaded copies. Remote fonts were blocked, so system fallback fonts may differ from production.

| Surface | Observed behavior |
| --- | --- |
| Home | Dark background and three utility choices. Width matched the viewport. |
| Collage | White editor and a 288 px sidebar. At 360 px the toolbar extended to 587 px and the canvas covered controls. The 1440 px window produced 699 × 699 square, 393 × 699 vertical and 524 × 699 portrait canvases. Custom 1200 × 1200 clipped at 1440 × 800. The sample used an 1800 × 1400 window. |
| Collage actions | Three image inputs, grayscale control, layer up, text, undo and redo ended with four layer entries. Layer arrows change stacking order. Canvas move and resize depend on direct manipulation. Other filter controls are sepia, blur, brightness, contrast and saturation. The white canvas background is in [the exported PNG](baseline/collage.png). Clipboard copy reported `canvas.toBlob is not a function`. The old UI also offers JPEG and WebP. |
| Converter | White panels reflowed at 360 px. The file picker exercised image and PDF loading. Aspect lock turned 1200 × 800 into [600 × 400 JPEG](baseline/converted.jpg) at quality 0.8. Page 2 rendered at 1.5× into [600 × 900 PNG](baseline/page-2.png). Export draws the displayed bitmap into the requested dimensions. White page pixels come from the PDF renderer. |

## Synthetic cases

`fixtures.cjs` writes generated files and a SHA-256 manifest to a scratch directory. [Recorded hashes](baseline/sha256.json) are for the baseline Edge encoder. Canvas encodings and form IDs can change across runs. Additional negative cases include broken data, a form, a signature flag and a password-protected document. The flag tests detection only.

- The long-name JPEG has white highlights, the PNG has a transparent corner, the 5000 × 3200 image exercises large input and the EXIF orientation 6 sample decodes to 800 × 1200.
- The 400 × 600 pt pages have headings followed by a slash and their original number. Pages 1–2 are Electricity bill, 4–6 Appliance invoice, 7–10 Insurance renewal and 11–12 School circular. Page 3 is blank. Page 5 is a 90° rotated JPEG with a matching invisible text layer reading “Scan 5”.
- Keep 1–2, exclude 3 with approval, rotate 5, and split before 4, 7 and 11. Keep both similar pages 8 and 9. Expect 2 + 3 + 4 + 2 included pages.
- The preservation test writes source pages 5, 1 and 2 in that order, adding a quarter turn to page 5. The first bill links to the second using a direct Fit destination, remapped to output page 3. The second links to `https://example.org/`. Omitting page 2 must block the copy. No link is followed.

## Running the end-to-end checks

Use Node with Edge installed. These PowerShell commands keep test dependencies and output outside the site. There is no application build step.

```powershell
$work = Join-Path $env:TEMP 'jeerovan-p0-tools'
npm.cmd install --prefix $work --ignore-scripts --no-audit --no-fund playwright-core@1.66.0 pdf-lib@1.17.1 mupdf@1.28.6 qrcode@1.5.4 mammoth@1.10.0
$env:NODE_PATH = Join-Path $work 'node_modules'
node scripts/render-pages.mjs --check
node tests/search.cjs
node tests/favicon.cjs $work
node tests/qr.cjs $work
node tests/words-qr.cjs $work
node tests/qr-tools.cjs $work
node tests/image-text.cjs $work
node tests/colors.cjs $work
# GIF tests use ffmpeg on PATH to create local MP4 fixtures.
node tests/gif.cjs $work
node tests/gif-templates.cjs $work
node tests/signature.cjs $work
node tests/invoice-model.mjs
node tests/invoice.cjs $work
node tests/resume-model.mjs
node tests/resume.cjs $work
node tests/smoke.cjs $work
node tests/workflows.cjs $work
```

GitHub Pages serves the homepage and browser utilities. Edit the shared page copy and paths in `assets/js/shared/pages.mjs`, then run `node scripts/render-pages.mjs` to refresh the generated pages and `sitemap.xml`. The `--check` option compares the generated files without writing them.

Run `node scripts/render-previews.cjs` with the Edge setup above after changing headings, summaries, icons or brand colors. Commit the 1200 × 630 PNGs in `assets/previews` alongside the generated HTML. The search test checks the sitemap, verification file, internal links, headings, social previews and metadata with JavaScript disabled, then verifies in-tab navigation and browser history in Edge.

After deployment check that the public sitemap and new tools return HTTP 200. Use URL Inspection in Google Search Console to check the indexed and live versions separately. A local Lighthouse SEO score covers technical checks only.

The image text tests use a generated PNG. They check shared text controls, both arc directions, preview and download pixels, gradients, shadows, the move cursor, dragging, resizing, rotation, layer selection and collage history. The optional local font check uses Bahnschrift when installed on Windows.

The GIF tests decode the downloads in Edge. They verify inclusive layer timing, all ten animated presets, timeline dragging, project reload, frame extraction, transparent GIF imports, shape tools, transitions, photo ordering, video trimming and size limits. For device checks, try dragging the timeline handles and project download and reopening on a phone.

The billing checks use synthetic records in a temporary browser profile. They test discounts, currency precision, tax, balances, conversions and all seven document types, read exported PDFs with PDF.js, scan the payment QR locally, and check ZIP, CSV, print layout, backup and restore. The print test intercepts the print dialog. No payment is attempted.

The word counter and QR generator checks use synthetic text, PDF and image fixtures. They check Unicode, text cleanup, file import, TXT export, grayscale artwork, and decoding both saved PNG and SVG outputs. Test the printed code with a phone at its intended size before distributing it.

The QR scanner test generates local fixtures with the `qrcode` package. It covers the gallery, touch screens, unavailable cameras, a rotated JPEG, inverted Unicode text, copy and recovery. It starts a canvas video stream with a blank frame, then shows a code and checks for automatic detection. It also checks camera interruption and track cleanup on success, cancellation and navigation. On a phone over HTTPS, tap Scan and point the camera at a code. Verify that the result appears without another tap and the camera turns off. Try Choose image with a QR screenshot too.

The QR tools suite exercises logo and photo styling, both redesign paths, structured data, CSV parsing, ZIP exports, cancellation and A4 pagination. UPI tests only check syntax with synthetic data. Before relying on payment codes, scan a test code in supported payment apps and check the recipient, amount and note without submitting a payment.

The Favicon test uses Node 22.2 or newer for CRC checks. It downloads a ZIP made from the site's SVG, reads its directory, checks each entry, decodes the icons in Edge and checks the deployment paths. It also exercises transparent PNGs, rectangular JPEGs, crop and fit, failed replacements and navigation. Inspect the monochrome Safari preview with your own artwork before deploying the icons.

The smoke suite builds a synthetic JPEG with an MPF index and an Apple HDR gain map marker. It checks that the primary photo opens and resizes, then verifies that a second independent photo or truncated auxiliary image cannot replace the draft. On iPhone Safari, select an HDR photo from Photo Library and check that it opens and exports at the requested dimensions. The picker may deliver a JPEG even when the original is HEIC.

For the optional HEIF regression check, run `node tests/heif.cjs <path-to-local-photo> [expected-widthxheight]` after setting `NODE_PATH` as above. Use a still HEIC taken with the phone camera. Keep the sample outside the published site. The test uses Edge, disables WebCodecs, exercises real import in all four workflows and checks that a truncated file or movie track cannot replace the current draft. A separate simulated native decoder checks the image-element path and MIME handling. Validate native Safari decoding separately on Apple hardware.

To repeat the legacy captures, use a separate checkout of the baseline revision with the test scripts copied in. Save the Tailwind, Fabric 5.3.0, PDF.js module and PDF.js worker URLs from the legacy HTML into the scratch directory as `tailwind.js`, `fabric.js`, `pdf.mjs` and `pdf.worker.mjs`, respectively. Run `node tests/baseline.cjs $work`. Those legacy URLs can change. The new reader, worker and writer are [pinned](../assets/vendor/README.md).

## Local evidence and open work

Tested on Windows build 26300, Node 26.13.1 and headless Edge 158.0.4370.61 with touch emulation and dark system preference. Viewports were 320 × 700, 360 × 800, 390 × 850, 640 × 320, 768 × 900, 1024 × 800 and 1440 × 900, plus 200% root text at 320. Screenshots are written to the scratch directory.

| Plan checks | Evidence and remaining work |
| --- | --- |
| T01 | Check every home link, direct utility URL and back arrow. Retired utility paths, the old converter and the game should return 404 locally. |
| T02, T03 | Checked EXIF rotation, long edge, crop positioning, ratios, zoom, transparency approval, optional size reduction, decimal limits, stale results, impossible size, cancel and retry. The measured 350 × 350 JPEG was 13,917 bytes under a 50 KB limit. HEIC/HEIF needs a supported single-frame decoder. |
| T04 | Three photos and text survived undo, clipboard denial and a return home. A 1200 × 1200 PNG contained no selection outline. Exercised crop zoom, swapping, sepia, grid margins, gaps, borders, rounding, JPEG fitting and PDF handoff. |
| T05, T08 | Compared pages 8 and 9 and kept both. Approved exclusion of page 3 and rotated page 5. Four verified downloads contained 2, 3, 4 and 2 pages. History restored page 2 and group 2. Replacing with an invalid, protected or interactive PDF preserved the current review. The full-resolution PNG handoff exceeded a six-second timeout on one run. Switched to a readback-optimized canvas and retested. Image and manual ranges worked with PDF assets blocked. |
| T06 | Three synthetic PNGs totaling 18,866,568 bytes produced a verified PDF of about 1.17 MB under 2 MB. With the libraries blocked, Edge print-to-PDF produced exactly two pages for two photos. |
| T07 | The writer checks page boxes, rotations, rendered pixels, extracted text transforms and links on supported rewrites. A split losing an internal destination was blocked. MuPDF 1.28.6 independently checked the synthetic preservation fixture. Unsupported structures can still require keeping the original unchanged. |
| T09, T10 | A searchable scan was refused for image-only conversion. A document with only single-image pages passed structural inspection. Download required reviewing every page and approving quality. Multiple sources merged while retaining an internal link. The image batch exercised exact duplicates, partial failure, retry, undo, exclusion and photo transfer. |
| T11–T14 | Checked page width and 44 px control bounds in the tested layouts. Pixel checks confirmed white highlights, a white PDF page, transparent PNG corners and approved white JPEG flattening. Fresh tabs started empty. Original image hashes stayed unchanged. Edge keyboard navigation, forced-color focus, reduced motion and sampled normal text contrast passed. Physical phones, software keyboards, screen readers, other browsers, full first-paint and contrast audits and production hosting checks remain open. |

Large images now start with a proportional output frame within the canvas limits. A 6000 × 4000 JPEG opened at 5016 × 3344. Full-quality encoding can increase the byte count. With Under 3 MB selected, the same image verified at 2,751,045 bytes. Unsupported PDF errors appear next to the heading and receive focus. A signed file triggered the signature warning on initial open and on replacement. The last readable page survived the failed replacement. Signature detection does not verify the authenticity of a signature.
