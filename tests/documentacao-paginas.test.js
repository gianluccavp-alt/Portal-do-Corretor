const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const VENDOR = ['pdf-lib/pdf-lib.min.js','pdfjs/pdf.min.mjs','pdfjs/pdf.worker.min.mjs','pdfjs/wasm/openjpeg.wasm','pdfjs/wasm/jbig2.wasm',
  'tesseract/tesseract.min.js','tesseract/worker.min.js','tesseract/core/tesseract-core.wasm.js','tesseract/core/tesseract-core-simd.wasm.js',
  'tesseract/core/tesseract-core-lstm.wasm.js','tesseract/core/tesseract-core-simd-lstm.wasm.js','tesseract/lang/por.traineddata.gz',
  'mammoth/mammoth.browser.min.js','jszip/jszip.min.js','sheetjs/xlsx.full.min.js'];

test('bibliotecas locais existem', () => {
  for (const f of VENDOR) assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/vendor', f)), f);
});
test('pdf-lib carrega no node', () => {
  assert.equal(typeof require('../assets/vendor/pdf-lib/pdf-lib.min.js').PDFDocument.create, 'function');
});
test('16 icones novos existem', () => {
  for (const n of ['pasta','identidade','alianca','holerite','extrato','imposto','contrato','anexar','juntar','dividir','comprimir','converter','camera','lupa','alerta','cadeado'])
    assert.ok(fs.existsSync(path.join(__dirname, '..', `assets/img/icones-3d/${n}.svg`)), n);
});
