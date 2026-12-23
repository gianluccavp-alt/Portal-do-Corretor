const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');

test('favicon leve, com transparencia para os cantos arredondados', () => {
  const b = fs.readFileSync(path.join(RAIZ, 'assets/img/favicon.webp'));
  assert.equal(b.toString('latin1', 12, 16), 'VP8L'); // sem perda, com canal alfa
  assert.equal((b.readUInt32LE(21) >> 28) & 1, 1);
  assert.ok(b.length < 30000);
});
test('todas as paginas pedem a versao nova do favicon', () => {
  const htmls = fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html'));
  htmls.forEach((f) => assert.match(fs.readFileSync(path.join(RAIZ, f), 'utf8'), /href="assets\/img\/favicon\.webp\?v=2"/, f));
});
