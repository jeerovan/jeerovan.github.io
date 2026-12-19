# Image background removal in Edge

## Model comparison

I ran three [scikit-image sample photos](https://github.com/scikit-image/scikit-image/tree/v0.22.0/skimage/data) in order, astronaut, coffee and cat. Each model started in a new Edge page on Windows with one ONNX Runtime WebAssembly thread. The measurements are individual local runs, rounded to milliseconds. Initialization includes session creation after the weights are in memory. Inference excludes decoding, preprocessing, download and final compositing.

| Model | Weights | Session setup | Astronaut | Coffee | Cat | Observed WASM memory |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| U²-Netp | 4.57 MB | 596 ms | 1,547 ms | 1,492 ms | 1,374 ms | 226 MB |
| MODNet FP16 | 12.98 MB | 624 ms | 1,507 ms | 916 ms | 916 ms | 117 MB |
| MODNet FP32 | 25.89 MB | 548 ms | 1,326 ms | 824 ms | 798 ms | 151 MB |
| MODNet quantized | 6.63 MB | 696 ms | 1,248 ms | 655 ms | 657 ms | 137 MB |

The memory column reports the largest WebAssembly memory buffer observed during the run. Image surfaces, JS heap, graphics resources and other browser allocations need additional memory. Real phone usage and latency remain unmeasured.

## Decisions

- **Products, pets and objects** uses U²-Netp. It separated the cup and saucer from the table. MODNet lost most of this nonhuman subject. U²-Netp also retained much of the cat’s face, though it missed portions of the fur.
- **People and portraits** uses MODNet FP16. On the astronaut, the quantized model made a large hole in the suit. FP16 kept the suit and the helmet and gave a similar outline to FP32 with a smaller download.
- A first run also needs 11.32 MB of shared runtime files. The total prompt is 15.89 MB for objects or 24.3 MB for people. Switching models reuses these files. Batch processing keeps one session for the selected model and works through the photos sequentially.
- The model comparison was a visual check on three images. It cannot establish accuracy on all hair types, complex backgrounds or transparent objects. Inspect the result with a contrasting background, then use the edge controls and restore brush where needed.

## Verification

[The Edge suite](background.cjs) uses real model bytes and checks exported PNG pixels. A separate Edge check downloaded both models directly from the pinned public hosts. The local 6000 × 4000 JPEG produced a 5016 × 3344 PNG after edge refinement, in line with the existing 16-megapixel editing limit.

For a phone trial, check first download, repeated use, touch erase and restore at 2× zoom, replacing a portrait background, a large export and several batch files. Include cancellation and switching between the two models. Use HTTPS for on-device model verification.
