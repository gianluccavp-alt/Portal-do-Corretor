const { test } = require('node:test');
const assert = require('node:assert/strict');
const U = require('../assets/documentacao-ui.js');
const P = require('../assets/documentacao-pasta.js');

const CFG = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: false }] };
const DOIS = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'aut', civil: 'cas' }] };

test('esc neutraliza HTML', () => assert.equal(U.esc('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;'));
test('tabela marca a escolhida', () => {
  const h = U.telaTabela(P.novaPasta(CFG));
  assert.match(h, /class="tile on"[^>]*aria-pressed="true"[\s\S]*Tabela Direta/);
});
test('compradores mostra 5 perfis por comprador', () => assert.equal((U.telaCompradores(P.novaPasta(DOIS)).match(/data-a="perfil"/g) || []).length, 10));
test('inicio oferece montar e continuar', () => {
  const h = U.telaInicio();
  assert.match(h, /data-a="comecar"/);
  assert.match(h, /Continuar uma pasta baixada/);
});
test('voltar no desktop sai da configuracao num toque so', () => {
  assert.equal(U.telaAnterior('compradores', true), 'inicio');
  assert.equal(U.telaAnterior('tabela', true), 'inicio');
  assert.equal(U.telaAnterior('documentos', true), 'compradores');
});
test('voltar no celular anda um passo', () => {
  assert.equal(U.telaAnterior('compradores', false), 'tabela');
  assert.equal(U.telaAnterior('tabela', false), 'inicio');
  assert.equal(U.telaAnterior('ferramentas', false), 'inicio');
});
