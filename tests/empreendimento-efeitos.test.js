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
test('fade das linhas, plantas e fotos e ligado ao scroll no CSS, sem JS por quadro', () => {
  const css = ler('assets/empreendimento.css');
  assert.match(css, /:is\(\.urow,\.ucard,\.pl-card,\.gal-i\)[^}]*animation-timeline:view\(\)/);
  assert.doesNotMatch(ler('assets/empreendimento-efeitos.js'), /addEventListener\('scroll'/);
});
test('a pagina carrega os efeitos antes de usar', () => {
  const h = ler('empreendimento.html');
  const inclui = h.indexOf('src="assets/empreendimento-efeitos.js"');
  assert.ok(inclui > 0 && inclui < h.indexOf('EmpEfeitos.menuLiquido'));
});
