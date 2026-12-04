// Cotacoes SPI: o carregador puxa o relatorio e o Web App devolve as cotacoes das OPs pedidas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ler = (f) => fs.readFileSync(require.resolve('../docs/' + f), 'utf8');

function contexto() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(ler('apps-script-vendas-salesforce.gs'), ctx);
  vm.runInContext(ler('apps-script-resultado-mes.gs'), ctx);
  return ctx;
}
const planilha = (abas) => ({
  getSheetByName: (n) => abas[n] && { getLastRow: () => abas[n].length, getDataRange: () => ({ getValues: () => abas[n] }) }
});
const json = (x) => JSON.parse(JSON.stringify(x));

test('o carregador tem o relatorio Cotacoes SPI, particionado pelo filtro de data', () => {
  const rel = contexto().CONFIG.relatorios.filter((r) => r.cotacoes);
  assert.deepEqual(json(rel), [{ aba: 'Cotações SPI', id: '00OU600000P5545MAB', cotacoes: true, particao: 'filtroDeData' }]);
});

test('cotacoes vem so das OPs pedidas, uma linha por cotacao', () => {
  const ctx = contexto();
  const p = planilha({ 'Cotações SPI': [
    ['Nome de Cotação', 'Nome da oportunidade', 'Status'],
    ['Q1', 'OP-10 - Cliente: A', 'Cancelada'],
    ['Q2', 'op-10 - Cliente: A', 'Aprovada'],
    ['Q3', 'OP-99 - Cliente: B', 'Cancelada']
  ] });
  assert.deepEqual(json(ctx.resCotacoes_(p, { 'OP-10': true })), {
    cabecalho: ['Oportunidade', 'Status'],
    linhas: [['OP-10', 'Cancelada'], ['OP-10', 'Aprovada']]
  });
});

test('sem a aba de cotacoes, devolve null', () => {
  assert.equal(contexto().resCotacoes_(planilha({}), { 'OP-1': true }), null);
});

test('aba sem a coluna Status e erro interno', () => {
  const ctx = contexto();
  const p = planilha({ 'Cotações SPI': [['Nome da oportunidade'], ['OP-1']] });
  assert.throws(() => ctx.resCotacoes_(p, { 'OP-1': true }), (e) => e.codigo === 'interno' && /Cotações SPI/.test(e.message));
});
