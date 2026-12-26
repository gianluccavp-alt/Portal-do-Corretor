const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

const window = { matchMedia: () => ({ matches: false }) };
new Function('window', ler('assets/empreendimento-efeitos.js'))(window);
const E = window.EmpEfeitos;

test('arraste solta na aba que esta embaixo do dedo', () => {
  const xs = [0, 160, 270];
  assert.deepEqual([-20, 0, 159, 160, 269, 270, 900].map((x) => E.abaEm(xs, x)), [0, 0, 0, 1, 1, 2, 2]);
});
test('a mola chega na aba e para', () => {
  const s = { x: 0, v: 0 };
  for (let i = 0; i < 500; i++) E.mola(s, 300, 150, 20, 0.004);
  assert.ok(Math.abs(s.x - 300) < 0.5 && Math.abs(s.v) < 1);
});
test('fade some no fim da pagina e aparece com conteudo abaixo', () => {
  assert.equal(E.opacidadeFade(3000, 900, 0), 1);
  assert.equal(E.opacidadeFade(3000, 900, 2055), 0.5);
  assert.equal(E.opacidadeFade(3000, 900, 2100), 0);
  assert.equal(E.opacidadeFade(800, 900, 0), 0);
});
test('a pagina carrega os efeitos antes de usar', () => {
  const h = ler('empreendimento.html');
  const inclui = h.indexOf('src="assets/empreendimento-efeitos.js"');
  assert.ok(inclui > 0 && inclui < h.indexOf('EmpEfeitos.menuLiquido'));
});
