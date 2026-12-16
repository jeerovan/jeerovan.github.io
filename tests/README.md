# Image, PDF and Collage Maker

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
npm.cmd install --prefix $work --ignore-scripts --no-audit --no-fund playwright-core@1.66.0 pdf-lib@1.17.1 mupdf@1.28.6
$env:NODE_PATH = Join-Path $work 'node_modules'
node tests/smoke.cjs $work
```

To repeat the legacy captures, use a separate checkout of the baseline revision with the test scripts copied in. Save the Tailwind, Fabric 5.3.0, PDF.js module and PDF.js worker URLs from the legacy HTML into the scratch directory as `tailwind.js`, `fabric.js`, `pdf.mjs` and `pdf.worker.mjs`, respectively. Run `node tests/baseline.cjs $work`. Those legacy URLs can change. The new reader, worker and test writer are [pinned](../assets/vendor/README.md).

## Local evidence and open work

Tested on Windows build 26300, Node 26.13.1 and headless Edge 158.0.4370.61 with touch emulation and dark system preference. Viewports were 320 × 700, 360 × 800, 390 × 850, 640 × 320, 768 × 900, 1024 × 800 and 1440 × 900, plus 200% root text at 320. Screenshots are written to the scratch directory.

| Plan checks | Evidence and remaining work |
| --- | --- |
| T01, T04 | The homepage offers Image, PDF and Collage Maker. Each has Back to home. Direct entries and the old `/image/#collage` alias work. Three photos and text survived undo and a return home. A 1200 × 1200 PNG contained no selection outline. The classic editor remains at `/collage-maker/legacy.html`. Advanced layer cropping, spacing, borders, zoom and clipboard testing remain open. |
| T06 | Photo PDF creation, print and the 10 MB photo set are pending. |
| T02, T03 | EXIF and four turns, long edge, flatten approval, decimal limits, encoder fallback, stale results, impossible size, cancel and retry. The measured 350 × 350 JPEG was 13,917 bytes under a 50 KB limit. Remaining work includes interactive framing, ratio presets, zoom, optional HEIC and more codec and memory tests. |
| T05, T08 | The 12-page review reconciled. Returning from Image restored page 2 and group 2. Replacement with a malformed, protected or interactive PDF retained the current review. Image worked with PDF assets blocked. Local GET requests only during the tested workflows. Automatic suggestions, names, thumbnails, full-resolution handoff and more failure coverage are pending. |
| T07 | The test-only copy matched PDF.js page views, rotations, rendered pixels and extracted text transforms. MuPDF 1.28.6 independently checked text, bounds and link targets. Initial cleanup failed because this PDF.js version exposes destruction on the loading task. Fixed and retested. Production writing remains disabled. Qualify real signatures, interactive actions, more link types, complex codecs and manual text selection before enabling it. |
| T11–T14 | Checked page width and 44 px control bounds in the tested layouts. Pixel checks confirmed white highlights, a white PDF page, transparent PNG corners and approved white JPEG flattening. Fresh tabs started empty. Original image hashes stayed unchanged. Physical iPhone Safari and Android Chrome, software keyboard, screen readers, other desktop browsers, contrast and first-paint audits, forced colors, reduced motion, deployed MIME types and release checks remain open. |

Large images now start with a proportional output frame within the canvas limits. A 6000 × 4000 JPEG opened at 5016 × 3344. Full-quality encoding can increase the byte count. With Under 3 MB selected, the same image verified at 2,751,045 bytes. Unsupported PDF errors appear next to the heading and receive focus. A signed file triggered the signature warning on initial open and on replacement. The last readable page survived the failed replacement. Signature detection does not verify the authenticity of a signature.
