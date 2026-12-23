const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const IMG = 'assets/img/compartilhar-portal.jpg';
const paginas = fs.readdirSync(raiz).filter((f) => f.endsWith('.html'));

test('toda pagina do portal mostra a imagem ao compartilhar o link', () => {
  assert.ok(paginas.length > 10);
  paginas.forEach((f) => {
    const h = fs.readFileSync(path.join(raiz, f), 'utf8');
    const cabeca = h.slice(0, h.indexOf('</head>'));
    // o WhatsApp exige endereco completo
    assert.ok(cabeca.includes('<meta property="og:image" content="https://produtosdirecional.vercel.app/' + IMG + '">'), f);
    assert.match(cabeca, /<meta property="og:title" content="[^"]+">/, f);
    assert.match(cabeca, /<meta property="og:description" content="[^"]+">/, f);
    assert.ok(cabeca.includes('<meta name="twitter:card" content="summary_large_image">'), f);
  });
});

test('a imagem tem 1200x630 e menos de 300 KB', () => {
  const b = fs.readFileSync(path.join(raiz, IMG));
  assert.ok(b.length < 300 * 1024);
  let i = 2;
  while (!(b[i + 1] >= 0xC0 && b[i + 1] <= 0xC3)) i += 2 + b.readUInt16BE(i + 2);
  assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1200, 630]);
});
