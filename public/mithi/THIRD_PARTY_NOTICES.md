# Mithi Tiny browser TTS notices

This application uses the Mithi Tiny browser inference implementation and model.

- Model: [Oomni/mithi-tiny](https://huggingface.co/Oomni/mithi-tiny), Apache License 2.0, pinned to revision `b56ed156bbcbd059bc70985542c01c16ed1d06ef`. Its upstream license is included as `LICENSE`.
- Browser demo source: [Oomni/mithi-tiny-demo](https://huggingface.co/spaces/Oomni/mithi-tiny-demo), Apache License 2.0, pinned to revision `3638bcfb4a32ba0c0953e0fae7bfbfcb48b8c587`. The browser ONNX engine, text frontend and assets are included here.
- ONNX Runtime Web 1.20.1 browser modules are from the upstream demo?s vendored runtime and are MIT licensed.
- Text frontend uses eSpeak NG, GPL-3.0-or-later. Its upstream `COPYING` is included at `vendor/espeak/COPYING`.
- Pyodide 0.26.4 is loaded from its public CDN and is MIT licensed.

Inference runs in a browser Web Worker. ONNX model resources are downloaded from the pinned public model revision and cached with the browser Cache API when available. Text and generated audio remain in the browser; no inference API is used.
