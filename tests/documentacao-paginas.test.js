const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const VENDOR = ['pdf-lib/pdf-lib.min.js','pdfjs/pdf.min.mjs','pdfjs/pdf.worker.min.mjs','pdfjs/wasm/openjpeg.wasm','pdfjs/wasm/jbig2.wasm',
  'paddleocr/ort.wasm.min.mjs','paddleocr/ort-wasm-simd-threaded.mjs','paddleocr/ort-wasm-simd-threaded.wasm','paddleocr/det.onnx','paddleocr/rec.onnx',
  'paddleocr/dicionario.json','paddleocr/LICENSE-PaddleOCR','paddleocr/LICENSE-onnxruntime',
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

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('pagina declara a politica que impede envio', () => {
  const h = ler('documentacao-cliente.html');
  assert.match(h, /http-equiv="Content-Security-Policy"/);
  assert.match(h, /connect-src 'self'/);
  assert.match(h, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.equal(/<script(?![^>]*src=)[^>]*>/.test(h), false);
});
test('scripts so locais', () => {
  for (const m of ler('documentacao-cliente.html').matchAll(/<script[^>]+src="([^"]+)"/g)) assert.ok(m[1].startsWith('assets/'), m[1]);
});
test('nada persiste nem sai', () => {
  for (const f of ['regras', 'imagem', 'ocr', 'leitor', 'leitura', 'pasta', 'pdf', 'conversao', 'arquivos', 'navegador', 'ferramentas', 'ui', 'app']) {
    const s = ler(`assets/documentacao-${f}.js`);
    assert.equal(/localStorage|sessionStorage|indexedDB|caches\.open|sendBeacon|XMLHttpRequest/.test(s), false, f);
    assert.equal(/fetch\(\s*['"`]http/.test(s), false, f);
  }
});
test('nao aponta na home ainda', () => assert.equal(ler('index.html').includes('href="documentacao-cliente.html"'), false));
test('reduced-motion desliga as animacoes com a mesma especificidade', () => {
  const css = ler('assets/documentacao.css');
  const bloco = css.slice(css.indexOf('@media (prefers-reduced-motion'));
  assert.match(bloco, /body\.dc \.flut/);
  assert.match(bloco, /body\.dc \.entra\b/);
  assert.match(bloco, /body\.dc \.entra4/);
});
test('pagina usa o tema e o visual do portal', () => {
  const h = ler('documentacao-cliente.html');
  assert.match(h, /assets\/tema\.js/); assert.match(h, /assets\/tema\.css/); assert.match(h, /assets\/documentacao-glass\.css/);
  assert.match(h, /data-tema-btn/); assert.match(h, /<body class="dc gl-page"/);
});
test('tema escuro cobre as pecas da ferramenta', () => {
  const c = ler('assets/documentacao-glass.css');
  for (const s of ['.item', '.card', '.dc-modal', '.drop', '.aviso', '.campo', '.dc-pe']) assert.ok(new RegExp('data-tema="escuro"[^{]*\\' + s + '\\b').test(c), s);
});

test('bibliotecas pesadas vem so de vendor', () => {
  for (const f of ['navegador', 'leitor']) {
    const s = ler(`assets/documentacao-${f}.js`);
    for (const m of s.matchAll(/['"`]([^'"`]*vendor\/[^'"`]*)['"`]/g)) assert.match(m[1], /^(assets|\.)\/vendor\//, f + ': ' + m[1]);
    assert.equal(/https?:\/\//.test(s), false, f);
  }
});
test('o leitor roda sob politica propria: worker nao herda a da pagina', () => {
  const regra = JSON.parse(ler('vercel.json')).headers.find((h) => h.source === '/assets/documentacao-leitor.js');
  const csp = regra.headers.find((h) => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /connect-src 'self'/); assert.match(csp, /default-src 'none'/); assert.equal(csp.includes("'unsafe-eval'"), false);
});
test('pagina carrega imagem e leitura antes do navegador', () => {
  const h = ler('documentacao-cliente.html');
  assert.ok(h.indexOf('documentacao-imagem.js') > 0 && h.indexOf('documentacao-imagem.js') < h.indexOf('documentacao-navegador.js'));
});
