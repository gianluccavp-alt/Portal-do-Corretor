# Bibliotecas locais (vendor)

Copiadas sem alteração, sem CDN: nenhum documento do cliente sai do navegador. Sem build; não há package.json no repositório.

| Pasta | Pacote | Versão | Origem | Licença |
|---|---|---|---|---|
| `pdf-lib/pdf-lib.min.js` | pdf-lib | 1.17.1 | npm, `dist/pdf-lib.min.js` | MIT |
| `pdfjs/pdf.min.mjs`, `pdfjs/pdf.worker.min.mjs` | pdfjs-dist | 6.5.438 | npm, `legacy/build/` (build legacy) | Apache-2.0 |
| `pdfjs/wasm/*.wasm` | pdfjs-dist | 6.5.438 | npm, `wasm/` (openjpeg, jbig2, qcms, quickjs) | Apache-2.0 e licenças dos codecs (BSD/MIT) |
| `paddleocr/ort.wasm.min.mjs`, `paddleocr/ort-wasm-simd-threaded.*` | onnxruntime-web | 1.31.1 | npm, `dist/` | MIT |
| `paddleocr/det.onnx` | PP-OCRv5_mobile_det | v5 | modelo oficial do PaddleOCR em ONNX | Apache-2.0 |
| `paddleocr/rec.onnx`, `paddleocr/dicionario.json` | latin_PP-OCRv5_mobile_rec | v5 | modelo oficial do PaddleOCR em ONNX; o dicionário saiu do arquivo de configuração dele | Apache-2.0 |
| `mammoth/mammoth.browser.min.js` | mammoth | 1.13.0 | npm, `mammoth.browser.min.js` | BSD-2-Clause |
| `jszip/jszip.min.js` | jszip | 3.10.2 | npm, `dist/jszip.min.js` | MIT ou GPL-3.0-or-later (usado sob MIT) |
| `sheetjs/xlsx.full.min.js` | SheetJS CE | 0.20.3 | https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js (o npm parou numa versão vulnerável) | Apache-2.0 |

Licenças junto dos arquivos: `paddleocr/LICENSE-*`, `sheetjs/LICENSE` (Apache-2.0) e `pdfjs/wasm/LICENSE_*` (cópias do pacote pdfjs-dist 6.5.438).
