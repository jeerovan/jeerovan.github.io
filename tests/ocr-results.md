# Browser OCR measurements

On 18 December 2026, one Windows desktop run used Microsoft Edge 158.0.4370.61, the local Tesseract.js 7 worker and the integer LSTM models in `assets/vendor/tesseract-7.0.0`. These are small development checks. They do not estimate performance on all documents, fonts, languages or phones.

## Printed samples

Each language uses one six-line library notice rendered in Nirmala UI, including a registration number and an amount. The mixed notice combines English and Hindi. The scanned PDF embeds a JPEG of the same sample and is rendered by PDF.js. The tilted sample includes a shadow gradient and a dark surround. Corrected samples use the suggested corners and local contrast adjustment.

Word error rate counts substitutions, insertions and deletions divided by reference words. Lower is better. Scoring normalizes NFC and whitespace, preserving case, punctuation and invisible characters.

| Language | Print | Scanned PDF | Tilt + shadow | Corrected | PDF read time |
| --- | ---: | ---: | ---: | ---: | ---: |
| English | 0% | 0% | 33.3% | 0% | 448 ms |
| Hindi | 4.2% | 4.2% | 64.6% | 6.3% | 460 ms |
| English + Hindi | 2.2% | 2.2% | 41.3% | 2.2% | 516 ms |
| Marathi | 2.8% | 2.8% | 58.3% | 5.6% | 456 ms |
| Bengali | 2.6% | 2.6% | 47.4% | 5.3% | 480 ms |
| Tamil | 41.7% | 44.4% | 61.1% | 44.4% | 393 ms |

Tamil inserts many zero-width non-joiners. Ignoring only U+200C gives 8.3%, 11.1%, 44.4% and 13.9% respectively. The editor keeps the output intact. Tamil is experimental. The clean Hindi sample lost a digit from the amount, so check numbers even when the surrounding words look correct.

## Photos and resources

For [two public sample photos](https://github.com/andrewdcampbell/OpenCV-Document-Scanner/tree/master/sample_images), the benchmark checks specific fields, not full-page transcription. The tilted document matched 0 of 7 headings before correction and 7 of 7 afterwards. The receipt matched 10 of 14 amounts before correction, 7 with the automatic crop alone, and 13 with the crop and local contrast adjustment. The amount check counts repeated prices separately without testing row association. Corrected reads took 2.46 s and 0.90 s respectively. Manual corners without contrast adjustment recovered all 14 receipt amounts in this run.

Reading times include image encoding and recognition, plus rectification and contrast where selected. They exclude fixture creation, PDF rasterization, corner detection, worker startup and optional retries for sideways text. Worker startup over loopback took 153–546 ms. Across the whole run, including the original 2448 × 3264 photos, six worker starts and PDF rendering, sampled private memory across the isolated Edge processes rose from 272 MiB to a peak of 831 MiB. The 559 MiB increase includes browser allocations. Per-page requirements and mobile performance need separate checks.

## Reproduce

1. Set up Playwright Core and Edge as described in [the test instructions](README.md). Choose a scratch directory outside the site.
2. Optionally save `desk.JPG` and `receipt.jpg` from the sample link above in that directory. Only those two exact filenames are served on loopback during the test.
3. From the repository root run `node tests/ocr-benchmark.cjs <scratch-directory>`. Inspect `results.json` for times, transcriptions, word and code-point errors and detected corners. On Windows the harness samples private memory for the test instance every 200 ms.
4. Run `node tests/ocr.cjs <scratch-directory>` separately to check the editor flow and searchable download. Repeat on real phone hardware before drawing conclusions about phone speed or camera quality.
