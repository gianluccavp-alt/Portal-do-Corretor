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

// So o grafico usa as cotacoes: cabecalho errado nao pode derrubar a pagina inteira.
test('aba sem a coluna Status devolve null e registra no log', () => {
  const ctx = contexto();
  const log = [];
  ctx.Logger = { log: (m) => log.push(m) };
  const p = planilha({ 'Cotações SPI': [['Nome da oportunidade'], ['OP-1']] });
  assert.equal(ctx.resCotacoes_(p, { 'OP-1': true }), null);
  assert.ok(log.some((m) => /Cotações SPI/.test(m)));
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

// O relatorio de cotacoes so alimenta o grafico: se falhar, as vendas sao gravadas mesmo assim,
// a aba de cotacoes fica como estava e ele nao tenta de novo (cada tentativa gasta ~10 da cota).
test('falha nas cotacoes nao segura a gravacao das vendas', () => {
  const ctx = contexto();
  const gravadas = [], props = {}, log = [];
  let puxadasCot = 0;
  ctx.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  ctx.PropertiesService = { getScriptProperties: () => ({ setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) };
  ctx.Session = { getScriptTimeZone: () => ctx.CONFIG.fuso };
  ctx.Utilities = { formatDate: () => 'agora', sleep() {} };
  ctx.Logger = { log: (m) => log.push(m) };
  ctx.puxarRelatorio_ = (rel) => {
    if (rel.cotacoes) { puxadasCot++; throw new Error('CONTAGEM: Cotações SPI veio com 1 linhas e o Salesforce informa 2.'); }
    return { headers: ['A'], types: ['string'], rows: [['x']] };
  };
  ctx.gravarAba_ = (d) => gravadas.push(d.aba);
  ctx.atualizarAgora();
  const esperadas = ctx.CONFIG.relatorios.filter((r) => !r.cotacoes).map((r) => r.aba);
  assert.deepEqual(gravadas, json(esperadas));
  assert.equal(puxadasCot, 1);
  assert.ok(props.ULTIMA_ATUALIZACAO);
  assert.ok(log.some((m) => /Cotações SPI/.test(m)));
});

// O botao da pagina pode rodar a cada 5 min: sem as cotacoes (~10 da cota cada), so o gatilho as traz.
test('atualizacao pelo botao nao puxa as cotacoes', () => {
  const ctx = contexto();
  const puxadas = [], gravadas = [];
  ctx.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  ctx.PropertiesService = { getScriptProperties: () => ({ setProperty() {}, deleteProperty() {} }) };
  ctx.Session = { getScriptTimeZone: () => ctx.CONFIG.fuso };
  ctx.Utilities = { formatDate: () => 'agora', sleep() {} };
  ctx.Logger = { log() {} };
  ctx.puxarRelatorio_ = (rel) => { puxadas.push(rel.aba); return { headers: ['A'], types: ['string'], rows: [] }; };
  ctx.gravarAba_ = (d) => gravadas.push(d.aba);
  ctx.atualizarPeloBotao();
  const esperadas = json(ctx.CONFIG.relatorios.filter((r) => !r.cotacoes).map((r) => r.aba));
  assert.deepEqual(puxadas, esperadas);
  assert.deepEqual(gravadas, esperadas);
});
