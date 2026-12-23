const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../assets/documentacao-ocr.js');

const cx = (x, y, texto, confianca, w = 90, h = 20) => ({ cx: x + w / 2, cy: y + h / 2, w, h, texto, confianca });

test('paddle junta caixas da mesma linha', () => {
  const r = O.linhasPaddle([cx(100, 12, 'EXEMPLO', 0.7), cx(0, 10, 'MARINA', 0.9), cx(0, 60, 'CPF', 1)]);
  assert.deepEqual(r, { linhas: [{ texto: 'MARINA EXEMPLO', confianca: 0.7 }, { texto: 'CPF', confianca: 1 }], giro: 0 });
});
test('sem texto devolve lista vazia', () => {
  assert.deepEqual(O.linhasPaddle([]), { linhas: [], giro: 0 });
  assert.deepEqual(O.linhasPaddle([cx(0, 0, '', 0)]), { linhas: [], giro: 0 });
});
test('folha deitada: linhas na ordem certa e giro para endireitar', () => {
  // texto desce a pagina; a primeira linha e a mais a direita
  const r = O.linhasPaddle([cx(20, 0, 'SEGUNDA LINHA', 0.9, 20, 200), cx(80, 0, 'PRIMEIRA', 0.9, 20, 90), cx(80, 100, 'LINHA', 0.8, 20, 90)]);
  assert.deepEqual(r, { linhas: [{ texto: 'PRIMEIRA LINHA', confianca: 0.8 }, { texto: 'SEGUNDA LINHA', confianca: 0.9 }], giro: 270 });
});

function mapaCom(l, a, x0, y0, x1, y1) {
  const m = new Float32Array(l * a);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * l + x] = 0.9;
  return m;
}
test('acha a caixa de uma linha e folga em volta', () => {
  const r = O.caixas(mapaCom(100, 50, 20, 10, 60, 18), 100, 50);
  assert.equal(r.length, 1);
  assert.ok(Math.abs(r[0].cx - 39.5) < 1 && Math.abs(r[0].cy - 13.5) < 1);
  assert.ok(r[0].w > 40 && r[0].h > 8 && r[0].w > r[0].h);
  assert.ok(r[0].u[0] > 0.99);
});
test('mancha pequena ou fraca nao vira linha', () => {
  assert.equal(O.caixas(mapaCom(100, 50, 20, 10, 22, 12), 100, 50).length, 0);
  const fraco = mapaCom(100, 50, 20, 10, 60, 18).map((v) => v && 0.4);
  assert.equal(O.caixas(fraco, 100, 50).length, 0);
});

test('decodifica: repetidas viram uma, vazio separa', () => {
  // dicionario A, B; classe 0 e o vazio
  const p = [[0, 0.9, 0], [0, 0.8, 0], [1, 0, 0], [0, 0.6, 0], [0, 0, 0.7]];
  const r = O.decodificar(Float32Array.from(p.flat()), 5, 3, ['A', 'B']);
  assert.equal(r.texto, 'AAB');
  assert.ok(Math.abs(r.confianca - (0.9 + 0.6 + 0.7) / 3) < 1e-6);
});
test('nada lido tem confianca zero', () => assert.deepEqual(O.decodificar(Float32Array.from([1, 0, 0]), 1, 3, ['A', 'B']), { texto: '', confianca: 0 }));
