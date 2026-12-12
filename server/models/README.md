# Local foreground segmentation

Kenzi bundles the unmodified [U²-NetP model distributed by rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx). Its SHA-256 digest is `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`. The server verifies this digest before loading the model. The model runs in ONNX Runtime in a server worker. No training datasets are included.

- Xuebin Qin, Zichen Zhang, Chenyang Huang, Masood Dehghan, Osmar R. Zaiane and Martin Jagersand. [U²-Net: Going Deeper with Nested U-Structure for Salient Object Detection](https://github.com/xuebinqin/U-2-Net), Pattern Recognition 106, 2020. See the original project’s [Apache 2.0 license](LICENSE) and [the authors’ clarification about weights](https://github.com/xuebinqin/U-2-Net/issues/208).
- [rembg](https://github.com/danielgatis/rembg) by Daniel Gatis and contributors, [MIT license](LICENSE-rembg.txt). Kenzi uses its published model input normalization and implements its own mask handling and browser compositing.
