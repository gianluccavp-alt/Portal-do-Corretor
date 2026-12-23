const { test } = require('node:test');
const assert = require('node:assert/strict');
const I = require('../assets/documentacao-imagem.js');

// folha ficticia: fundo claro com faixas de "texto" e espacos entre palavras, inclinada em sentido horario
function folha(l, a, graus) {
  const cinza = new Uint8Array(l * a).fill(230), r = graus * Math.PI / 180, cos = Math.cos(r), sen = Math.sin(r);
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
    const dx = x - l / 2, dy = y - a / 2, u = dx * cos + dy * sen, v = dy * cos - dx * sen;
    if (Math.abs(u) > l * 0.38 || Math.abs(v) > a * 0.38) continue;
    if (((v % 28) + 28) % 28 < 11 && ((u % 70) + 70) % 70 < 56) cinza[y * l + x] = 30;
  }
  return { cinza, largura: l, altura: a };
}
const lisa = (v) => ({ cinza: new Uint8Array(480000).fill(v), largura: 600, altura: 800 });
function xadrez() {
  const o = lisa(0);
  for (let i = 0; i < o.cinza.length; i++) o.cinza[i] = ((i % 600) + Math.floor(i / 600)) % 2 ? 255 : 0;
  return o;
}
// o fundo cai de 230 a 90 da esquerda para a direita
function comSombra(l, a) {
  const o = folha(l, a, 0);
  for (let i = 0; i < o.cinza.length; i++) o.cinza[i] = Math.round(o.cinza[i] * (1 - (i % l) / l * 0.61));
  return o;
}
function mediaFundo(img, lado) {
  let s = 0, n = 0;
  for (let y = 0; y < 60; y++) for (let k = 5; k < 45; k++) { s += img.cinza[y * img.largura + (lado === 'esq' ? k : img.largura - 1 - k)]; n++; }
  return s / n;
}
function variancia(img) {
  let s = 0, s2 = 0; const n = img.cinza.length;
  for (const v of img.cinza) { s += v; s2 += v * v; }
  return s2 / n - (s / n) ** 2;
}

test('girar 90 troca os lados e 4 giros voltam ao original', () => {
  const o = { cinza: Uint8Array.from([1, 2, 3, 4, 5, 6]), largura: 3, altura: 2 };
  assert.deepEqual([...I.girar(o, 90).cinza], [4, 1, 5, 2, 6, 3]);
  assert.equal(I.girar(o, 90).largura, 2);
  let r = o;
  for (let i = 0; i < 4; i++) r = I.girar(r, 90);
  assert.deepEqual([...r.cinza], [...o.cinza]);
});
test('giro pequeno mantem o tamanho e completa com branco', () => {
  const r = I.girar({ cinza: new Uint8Array(10000), largura: 100, altura: 100 }, 5);
  assert.equal(r.largura, 100); assert.equal(r.altura, 100);
  assert.equal(r.cinza[0], 255); assert.equal(r.cinza[5050], 0);
});
test('acha a inclinacao', () => {
  for (const g of [-6, -3, 3, 6]) { const v = I.estimarInclinacao(folha(600, 800, g)); assert.ok(Math.abs(v + g) <= 1, g + ' -> ' + v); }
});
test('girar pelo angulo achado deixa a folha reta', () => {
  const f = folha(600, 800, 5);
  assert.equal(I.estimarInclinacao(I.girar(f, I.estimarInclinacao(f))), 0);
});
test('folha reta nao gira', () => assert.equal(I.estimarInclinacao(folha(600, 800, 0)), 0));
test('foto lisa ou xadrez nao gira', () => { assert.equal(I.estimarInclinacao(lisa(150)), 0); assert.equal(I.estimarInclinacao(xadrez()), 0); });
test('sombra lateral some: o fundo dos dois lados fica parecido', () => {
  const o = comSombra(600, 800), r = I.equilibrar(o);
  assert.ok(mediaFundo(o, 'esq') - mediaFundo(o, 'dir') > 100);
  assert.ok(Math.abs(mediaFundo(r, 'esq') - mediaFundo(r, 'dir')) < 25);
});
test('texto continua escuro e o recebido nao muda', () => {
  const o = folha(600, 800, 0), antes = o.cinza.slice(), r = I.equilibrar(o);
  assert.deepEqual(o.cinza, antes);
  assert.ok(variancia(r) >= variancia(o) * 0.9);
});
