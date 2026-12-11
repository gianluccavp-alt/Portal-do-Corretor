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

test('o carregador traz as cotacoes por consulta direta, nao por relatorio', () => {
  const rel = contexto().CONFIG.relatorios.filter((r) => r.cotacoes);
  assert.deepEqual(json(rel), [{ aba: 'Cotações', cotacoes: true, carga: 'apoio' }]);
});

test('cotacoes das tres regionais', () => {
  const f = contexto().COTACOES_FILTRO;
  ["'SP INTERIOR'", "'SP CAPITAL'", "'RJ'"].forEach((r) => assert.ok(f.includes(r), r));
  const cab = contexto().COTACOES_COLUNAS.map((c) => c[0]);
  ['Regional comercial', 'Unidade de Negócio', 'Cidade'].forEach((h) => assert.ok(cab.includes(h), h));
});

const registro = (n, p = {}) => ({
  QuoteNumber: String(n), Status: p.status || 'Cancelada', Termo_de_reserva__c: !!p.cotFac, CreatedDate: '2026-03-01T12:00:00.000+0000',
  Empreendimento__r: { Name: 'Village Gaia', Regional_Comercial__c: 'SP INTERIOR', UnidadeDeNegocio__c: 'Direcional', CidadeObra__c: 'RIBEIRÃO PRETO' },
  Opportunity: { Name: 'OP-' + n + ' - Cliente: A', DataVenda__c: '2026-03-02', Valor_Real_de_Venda__c: 100, Empreendimento__r: null, Contract: null }
});

test('consulta direta segue todas as paginas e usa o empreendimento da cotacao se a OP nao tiver', () => {
  const ctx = contexto();
  const caminhos = [];
  ctx.sfFetchAll_ = ([p]) => {
    caminhos.push(p.path);
    return caminhos.length === 1
      ? [{ totalSize: 2, done: false, nextRecordsUrl: '/services/data/v62.0/query/01g-1', records: [registro(1)] }]
      : [{ totalSize: 2, done: true, records: [registro(2)] }];
  };
  const d = ctx.puxarRelatorio_(ctx.CONFIG.relatorios.filter((r) => r.cotacoes)[0]);
  assert.equal(d.rows.length, 2);
  assert.match(caminhos[0], /^\/query\?q=SELECT/);
  assert.equal(caminhos[1], '/query/01g-1');
  const v = (h) => d.rows[0][d.headers.indexOf(h)];
  assert.equal(v('Empreendimento'), 'Village Gaia');
  /* OP perdida nao tem empreendimento: regional, marca e cidade vem do da cotacao */
  assert.equal(v('Regional comercial'), 'SP INTERIOR');
  assert.equal(v('Unidade de Negócio'), 'Direcional');
  assert.equal(v('Cidade'), 'RIBEIRÃO PRETO');
  assert.equal(v('Status'), 'Cancelada');
  assert.equal(v('Data 1º envio secretaria'), '');
  assert.equal(new Set(d.headers).size, d.headers.length);
});

test('consulta direta incompleta nao e gravada', () => {
  const ctx = contexto();
  ctx.sfFetchAll_ = () => [{ totalSize: 3, done: true, records: [registro(1)] }];
  assert.throws(() => ctx.puxarRelatorio_(ctx.CONFIG.relatorios.filter((r) => r.cotacoes)[0]), /CONTAGEM/);
});

const CAB_COT = ['Nome da oportunidade', 'Status', 'Cotação facilitada', 'Venda facilitada', 'Regional', 'Imobiliária',
  'Data da venda', 'Data Confirmação Venda 2.0', 'Valor Real de Venda'];
const cotacao = (op, status, p = {}) => ['OP-' + op + ' - Cliente: A' + (p.nome || ''), status, !!p.cotFac, !!p.opFac,
  p.regional || 'SP', p.imob === undefined ? 'Equipe A' : p.imob, p.venda || '2026-03-02', p.conf || '', 100];
const canceladas = (linhas, periodo = '2026') => {
  const r = contexto().resCotacoes_(planilha({ 'Cotações': [CAB_COT, ...linhas] }), {}, periodo);
  return json(r.canceladas.linhas.map((l) => l[r.canceladas.cabecalho.indexOf('Nome da oportunidade')].split(' ')[0]));
};

test('canceladas: facilitada na OP ou na cotacao cancelada, sem nenhuma aprovada', () => {
  assert.deepEqual(canceladas([
    cotacao(1, 'Cancelada', { opFac: true }),
    cotacao(2, 'Cancelada', { cotFac: true }),
    cotacao(3, 'Cancelada'),
    cotacao(4, 'Cancelada', { cotFac: true }), cotacao(4, 'Aprovada'),
    cotacao(5, 'Rascunho', { cotFac: true }), cotacao(5, 'Cancelada'),
    cotacao(6, 'Cancelada'), cotacao(6, 'Cancelada', { cotFac: true })
  ]), ['OP-1', 'OP-2', 'OP-6']);
});

test('canceladas: mesmas exclusoes dos relatorios de vendas e so o periodo pedido', () => {
  const f = { cotFac: true };
  assert.deepEqual(canceladas([
    cotacao(1, 'Cancelada', { ...f, regional: 'MG' }),
    cotacao(2, 'Cancelada', { ...f, imob: '' }),
    cotacao(3, 'Cancelada', { ...f, nome: ' TAXA' }),
    cotacao(4, 'Cancelada', { ...f, venda: '2025-12-30' }),
    cotacao(5, 'Cancelada', { ...f, venda: '2025-12-30', conf: '2026-01-05' })
  ]), ['OP-5']);
});

test('cotacoes vem so das OPs pedidas, uma linha por cotacao', () => {
  const ctx = contexto();
  const p = planilha({ 'Cotações': [
    ['Nome de Cotação', 'Nome da oportunidade', 'Status'],
    ['Q1', 'OP-10 - Cliente: A', 'Cancelada'],
    ['Q2', 'op-10 - Cliente: A', 'Aprovada'],
    ['Q3', 'OP-99 - Cliente: B', 'Cancelada']
  ] });
  const r = json(ctx.resCotacoes_(p, { 'OP-10': true }, '2026'));
  assert.deepEqual(r.cabecalho, ['Oportunidade', 'Status']);
  assert.deepEqual(r.linhas, [['OP-10', 'Cancelada'], ['OP-10', 'Aprovada']]);
  assert.deepEqual(r.canceladas.linhas, []);
});

test('sem a aba de cotacoes, devolve null', () => {
  assert.equal(contexto().resCotacoes_(planilha({}), { 'OP-1': true }), null);
});

// So o grafico usa as cotacoes: cabecalho errado nao pode derrubar a pagina inteira.
test('aba sem a coluna Status devolve null e registra no log', () => {
  const ctx = contexto();
  const log = [];
  ctx.Logger = { log: (m) => log.push(m) };
  const p = planilha({ 'Cotações': [['Nome da oportunidade'], ['OP-1']] });
  assert.equal(ctx.resCotacoes_(p, { 'OP-1': true }), null);
  assert.ok(log.some((m) => /Cotações/.test(m)));
});

// O relatorio D4Sign tem filtro de data proprio; o carregador troca pelo intervalo dele.
// A conferencia de linhas tem que usar o mesmo intervalo, senao nunca fecha.
// a mesma faixa falsa serve de aba de verdade e de rascunho
const gravacaoFalsa = (sh) => ({
  openById: () => ({ getSheetByName: (n) => (n.startsWith('_tmp ') ? null : sh), insertSheet: () => sh, deleteSheet() {} }),
  CopyPasteType: { PASTE_VALUES: 'valores' }, flush() {}
});

// 16 mil linhas num setValues so estoura o tempo do servico Planilhas: grava em blocos.
test('aba grande e gravada em blocos de linhas', () => {
  const ctx = contexto();
  const chamadas = [];
  const faixa = (r, c, nr, nc) => ({
    setValues: (v) => chamadas.push([r, nr, v.length]), clearContent() {}, copyTo() {}, setNumberFormat() { return this; },
    setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; }, setNote() { return this; }
  });
  const sh = { getMaxRows: () => 20000, getMaxColumns: () => 1, getLastRow: () => 1, getRange: faixa,
    insertRowsAfter() {}, insertColumnsAfter() {}, setFrozenRows() {}, hideSheet() {}, showSheet() {}, setName() {} };
  ctx.SpreadsheetApp = gravacaoFalsa(sh);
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
    if (rel.cotacoes) { puxadasCot++; throw new Error('CONTAGEM: Cotações veio com 1 linhas e o Salesforce informa 2.'); }
    return { headers: ['A'], types: ['string'], rows: [['x']] };
  };
  ctx.gravarAba_ = (d) => gravadas.push(d.aba);
  ctx.atualizarApoioAgora();
  assert.deepEqual(gravadas, ['Envios D4Sign']);
  assert.equal(puxadasCot, 1);
  assert.ok(props.ULTIMA_ATUALIZACAO);
  assert.ok(log.some((m) => /Cotações/.test(m)));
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
  const esperadas = ['VENDAS REGIONAL', 'VENDAS REGIONAL 2.0'];
  assert.deepEqual(puxadas, esperadas);
  assert.deepEqual(gravadas, esperadas);
});

/* A planilha nao aguenta gravar as quatro abas numa execucao so (2026-12-11): duas cargas,
   vendas e apoio (D4Sign + cotacoes). O gatilho de 15 min alterna, cada uma a cada 30 min. */
function cargaFalsa() {
  const ctx = contexto();
  const gravadas = [], props = {};
  ctx.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) };
  ctx.Session = { getScriptTimeZone: () => ctx.CONFIG.fuso };
  ctx.Utilities = { formatDate: () => 'agora', sleep() {} };
  ctx.Logger = { log() {} };
  ctx.dentroDoHorario_ = () => true;
  ctx.puxarRelatorio_ = () => ({ headers: ['A'], types: ['string'], rows: [] });
  ctx.gravarAba_ = (d) => gravadas.push(d.aba);
  return { ctx, gravadas, props };
}

test('atualizarAgora grava as vendas e atualizarApoioAgora o D4Sign e as cotacoes', () => {
  const a = cargaFalsa();
  a.ctx.atualizarAgora();
  assert.deepEqual(a.gravadas, ['VENDAS REGIONAL', 'VENDAS REGIONAL 2.0']);
  assert.equal(a.props.ULTIMA_ATUALIZACAO, 'agora');
  const b = cargaFalsa();
  b.ctx.atualizarApoioAgora();
  assert.deepEqual(b.gravadas, ['Envios D4Sign', 'Cotações']);
  assert.equal(b.props.ULTIMA_ATUALIZACAO, 'agora'); // muda a chave do cache do Web App
});

test('gatilho alterna as cargas: vendas, apoio, vendas', () => {
  const t = cargaFalsa();
  t.ctx.atualizarVendas(); t.ctx.atualizarVendas(); t.ctx.atualizarVendas();
  assert.deepEqual(t.gravadas, ['VENDAS REGIONAL', 'VENDAS REGIONAL 2.0', 'Envios D4Sign', 'Cotações', 'VENDAS REGIONAL', 'VENDAS REGIONAL 2.0']);
  assert.equal(t.ctx.CONFIG.gatilhoMinutos, 15);
});

test('erro de uma carga nao apaga o erro da outra', () => {
  const t = cargaFalsa();
  t.ctx.puxarRelatorio_ = (rel) => { if (rel.d4sign) throw new Error('falhou D4Sign'); return { headers: ['A'], types: ['string'], rows: [] }; };
  t.ctx.puxarComTentativas_ = t.ctx.puxarRelatorio_;
  assert.throws(() => t.ctx.atualizarApoioAgora(), /D4Sign/);
  t.ctx.atualizarAgora();
  assert.match(t.props.ULTIMO_ERRO_APOIO, /D4Sign/);
  assert.equal(t.props.ULTIMO_ERRO, undefined);
});

// A pagina so le Aprovada e Cancelada: rascunho e rejeitada eram 60% da aba.
test('a consulta traz so cotacoes aprovadas e canceladas, e a aba e enxugada', () => {
  const ctx = contexto();
  let caminho = '';
  ctx.sfFetchAll_ = ([p]) => { caminho = p.path; return [{ totalSize: 1, done: true, records: [registro(1)] }]; };
  const d = ctx.puxarCotacoes_();
  assert.match(decodeURIComponent(caminho), /AND Status IN \('Aprovada', 'Cancelada'\)/);
  assert.equal(d.enxugar, true);
});

// Limpar o conteudo nao basta: as milhares de linhas vazias continuariam na aba.
test('aba enxugada apaga as linhas que sobram; as outras nao', () => {
  const ctx = contexto();
  const apagadas = [];
  const faixa = () => ({ setValues() {}, clearContent() {}, copyTo() {}, setNumberFormat() { return this; },
    setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; }, setNote() { return this; } });
  const sh = { getMaxRows: () => 16209, getMaxColumns: () => 1, getLastRow: () => 16209, getRange: faixa,
    insertRowsAfter() {}, insertColumnsAfter() {}, setFrozenRows() {}, hideSheet() {}, showSheet() {}, setName() {}, deleteRows: (de, n) => apagadas.push([de, n]) };
  ctx.SpreadsheetApp = gravacaoFalsa(sh);
  ctx.Utilities = { formatDate: () => '' };
  const dados = { aba: 'X', headers: ['Status'], types: ['string'], rows: [['Aprovada'], ['Cancelada']] };
  ctx.gravarAba_(dados);
  assert.deepEqual(apagadas, []);
  ctx.gravarAba_({ ...dados, enxugar: true });
  assert.deepEqual(apagadas, [[4, 16206]]);
});
