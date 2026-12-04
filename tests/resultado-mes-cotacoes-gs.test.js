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

// O relatorio de cotacoes filtra "este ano fiscal"; o carregador troca pelo intervalo dele.
// A conferencia de linhas tem que usar o mesmo intervalo, senao nunca fecha.
test('relatorio particionado pela data conta as linhas no mesmo intervalo das particoes', () => {
  const ctx = contexto();
  const desc = {
    reportMetadata: { reportFormat: 'TABULAR', detailColumns: ['Quote.Status'], reportFilters: [], reportBooleanFilter: null,
      standardDateFilter: { column: 'Quote.CreatedDate', durationValue: 'THIS_FISCAL_YEAR', startDate: '2026-01-01', endDate: '2026-12-31' } },
    reportExtendedMetadata: { detailColumnInfo: { 'Quote.Status': { label: 'Status', dataType: 'picklist' } } }
  };
  ctx.CONFIG.limiteApi = 10;
  ctx.sfFetchAll_ = (pedidos) => pedidos.map((p) => {
    if (/describe$/.test(p.path)) return desc;
    const n = p.body.reportMetadata.standardDateFilter.durationValue === 'CUSTOM' ? 5 : 3;
    return { allData: true, factMap: { 'T!T': { aggregates: [{ value: n }], rows: Array.from({ length: n }, () => ({ dataCells: [{ label: 'Aprovada', value: 'Aprovada' }] })) } } };
  });
  const rel = ctx.CONFIG.relatorios.filter((r) => r.cotacoes)[0];
  assert.equal(ctx.puxarRelatorio_(rel).rows.length, 5);
});

// 16 mil linhas num setValues so estoura o tempo do servico Planilhas: grava em blocos.
test('aba grande e gravada em blocos de linhas', () => {
  const ctx = contexto();
  const chamadas = [];
  const faixa = (r, c, nr, nc) => ({
    setValues: (v) => chamadas.push([r, nr, v.length]), clearContent() {}, setNumberFormat() { return this; },
    setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; }, setNote() { return this; }
  });
  const sh = { getMaxRows: () => 20000, getMaxColumns: () => 1, getLastRow: () => 1, getRange: faixa,
    insertRowsAfter() {}, insertColumnsAfter() {}, setFrozenRows() {} };
  ctx.SpreadsheetApp = { openById: () => ({ getSheetByName: () => sh }) };
  ctx.Utilities = { formatDate: () => '' };
  const n = 12001;
  ctx.gravarAba_({ aba: 'X', headers: ['Status'], types: ['string'], rows: Array.from({ length: n }, () => ['Aprovada']) });
  assert.deepEqual(chamadas, [[1, 5000, 5000], [5001, 5000, 5000], [10001, 2002, 2002]]);
});
