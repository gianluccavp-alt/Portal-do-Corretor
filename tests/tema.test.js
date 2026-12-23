const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* abre o tema.js com o sistema operacional no escuro e a escolha salva informada */
function abre(salvo) {
  const attrs = {};
  const ctx = { document: { documentElement: { getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; } }, addEventListener: () => {} } };
  ctx.window = { localStorage: { getItem: () => salvo }, matchMedia: () => ({ matches: true }) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'tema.js'), 'utf8'), ctx);
  return attrs['data-tema'];
}

test('sem escolha salva abre no claro, mesmo com o sistema no escuro', () => assert.equal(abre(null), 'claro'));
test('quem escolheu o escuro continua no escuro', () => assert.equal(abre('escuro'), 'escuro'));
test('quem escolheu o claro continua no claro', () => assert.equal(abre('claro'), 'claro'));
