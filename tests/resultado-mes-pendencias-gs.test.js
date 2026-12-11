// Cache em pedacos, gravacao por aba de rascunho, status acentuado e data invalida.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../assets/resultado-mes.js');

function contexto(extra = {}) {
  const ctx = Object.assign({}, extra);
  vm.createContext(ctx);
  ['apps-script-vendas-salesforce.gs', 'apps-script-resultado-mes.gs']
    .forEach((f) => vm.runInContext(fs.readFileSync(require.resolve('../docs/' + f), 'utf8'), ctx));
  return ctx;
}

function comCache() {
  const mapa = new Map();
  const cache = {
    get: (k) => (mapa.has(k) ? mapa.get(k) : null),
    put: (k, v) => { assert.ok(v.length <= 100000, 'valor grande demais para o cache'); mapa.set(k, v); },
    getAll: (ks) => Object.fromEntries(ks.filter((k) => mapa.has(k)).map((k) => [k, mapa.get(k)])),
    putAll: (o) => Object.entries(o).forEach(([k, v]) => cache.put(k, v))
  };
  const ctx = contexto({
    CacheService: { getScriptCache: () => cache },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => '2026-12-05 10:00' }) }
  });
  let leituras = 0;
  ctx.resMes_ = (mes) => { leituras++; return { mes, texto: 'ção '.repeat(70000) }; };
  return { ctx, mapa, leituras: () => leituras };
}

test('cache: resposta maior que o limite e guardada em pedacos e volta igual', () => {
  const { ctx, mapa, leituras } = comCache();
  const a = ctx.resMesComCache_('2026');
  const b = ctx.resMesComCache_('2026');
  assert.equal(leituras(), 1);
  assert.equal(b.texto, a.texto);
  assert.ok(mapa.size > 2);
});

test('cache: pedaco que sumiu faz ler a planilha de novo', () => {
  const { ctx, mapa, leituras } = comCache();
  ctx.resMesComCache_('2026');
  mapa.delete([...mapa.keys()].find((k) => k.endsWith('_1')));
  assert.equal(ctx.resMesComCache_('2026').texto.length, 280000);
  assert.equal(leituras(), 2);
});

// planilha de mentira: so o que gravarAba_ usa
function planilhaFalsa(falharNoBloco) {
  const abas = {};
  let blocos = 0, criadas = 0;
  function aba(nome) {
    const sh = {
      nome, celulas: [], oculta: false,
      setName(novo) { delete abas[sh.nome]; sh.nome = novo; abas[novo] = sh; return sh; },
      hideSheet() { sh.oculta = true; }, showSheet() { sh.oculta = false; },
      getMaxRows: () => Math.max(sh.celulas.length, 1000), getMaxColumns: () => 5,
      getLastRow: () => sh.celulas.length,
      insertRowsAfter() {}, insertColumnsAfter() {}, deleteRows() {}, setFrozenRows() {},
      getRange(l, c, n = 1, m = 1) {
        const r = {
          setValues(v) {
            if (++blocos === falharNoBloco) throw new Error('tempo do Planilhas');
            v.forEach((linha, i) => { sh.celulas[l - 1 + i] = linha.slice(); });
            return r;
          },
          copyTo(destino) { destino.setValues(sh.celulas.slice(l - 1, l - 1 + n).map((x) => x.slice())); },
          clearContent() { if (c === 1) sh.celulas.length = Math.min(sh.celulas.length, l - 1); return r; },
          setNumberFormat: () => r, setFontWeight: () => r, setBackground: () => r, setFontColor: () => r, setNote: () => r
        };
        return r;
      }
    };
    return sh;
  }
  const ss = {
    getSheetByName: (n) => abas[n] || null,
    insertSheet: (n) => { criadas++; return (abas[n] = aba(n)); },
    deleteSheet: (sh) => { delete abas[sh.nome]; }
  };
  return { ss, abas, zerar: () => { blocos = 0; }, criadas: () => criadas };
}
function gravador(p) {
  const ctx = contexto({
    SpreadsheetApp: { openById: () => p.ss, CopyPasteType: { PASTE_VALUES: 'valores' }, flush() {} },
    Utilities: { formatDate: () => '' }
  });
  vm.runInContext('CONFIG.blocoGravacao = 2', ctx);
  return (n) => ctx.gravarAba_({ aba: 'Vendas', headers: ['A'], types: ['string'], rows: Array.from({ length: n }, (_, i) => ['novo' + i]) });
}

test('gravacao: falha no meio nao mistura dados novos com os antigos', () => {
  const p = planilhaFalsa(3);
  const sh = p.ss.insertSheet('Vendas');
  sh.celulas = [['A'], ['antigo1'], ['antigo2']];
  assert.throws(() => gravador(p)(5), /tempo/);
  assert.deepEqual(sh.celulas, [['A'], ['antigo1'], ['antigo2']]);
});

/* aba de 46 mil linhas (regional inteira): copiar o rascunho inteiro ou recriar o rascunho
   a cada carga estoura o tempo do Planilhas (2026-12-11). O rascunho fica guardado e troca
   de nome com a aba de verdade. */
test('gravacao: troca de nome com o rascunho; a aba Vendas fica so com o conteudo novo', () => {
  const p = planilhaFalsa(0);
  const sh = p.ss.insertSheet('Vendas');
  sh.celulas = [['A'], ['antigo1'], ['antigo2'], ['antigo3']];
  gravador(p)(2);
  assert.deepEqual(JSON.parse(JSON.stringify(p.abas.Vendas.celulas)), [['A'], ['novo0'], ['novo1']]);
  assert.equal(p.abas.Vendas.oculta, false);
  assert.equal(p.abas['_tmp Vendas'], sh);
  assert.equal(sh.oculta, true);
  assert.deepEqual(Object.keys(p.abas).sort(), ['Vendas', '_tmp Vendas']);
});

test('gravacao: rascunho guardado e reaproveitado, sem criar aba nova', () => {
  const p = planilhaFalsa(0);
  p.ss.insertSheet('Vendas');
  const grava = gravador(p);
  grava(3);
  const criadas = p.criadas();
  grava(1);
  grava(2);
  assert.equal(p.criadas(), criadas);
  assert.deepEqual(JSON.parse(JSON.stringify(p.abas.Vendas.celulas)), [['A'], ['novo0'], ['novo1']]);
});

test('gravacao: primeira carga sem a aba vira a aba Vendas', () => {
  const p = planilhaFalsa(0);
  gravador(p)(1);
  assert.deepEqual(JSON.parse(JSON.stringify(p.abas.Vendas.celulas)), [['A'], ['novo0']]);
  assert.deepEqual(Object.keys(p.abas), ['Vendas']);
});

test('aba crescendo 45 mil linhas ganha as linhas em partes de ate 10 mil', () => {
  const ctx = contexto();
  const inseridas = [];
  let max = 1000;
  const sh = { getMaxRows: () => max, getMaxColumns: () => 30,
    insertRowsAfter: (depois, n) => { inseridas.push(n); max += n; }, insertColumnsAfter() {} };
  ctx.garantirTamanho_(sh, 46510, 23);
  assert.ok(inseridas.every((n) => n <= 10000), JSON.stringify(inseridas));
  assert.equal(max, 46510);
});

const CAB = ['Data da venda', 'Fase', 'Nome da oportunidade', 'Valor Real de Venda', 'Venda facilitada', 'Data Confirmação Venda 2.0'];
const abas = (linhas) => [{ cabecalho: CAB, linhas }];
const grafico = (linhas, cot) => R.graficoAno(abas(linhas), '2026', cot, null, { emps: [], cidades: [], canal: '' }, R.filtroCardVazio());

test('status acentuado ou em maiusculas e reconhecido na pagina e no Web App', () => {
  const g = grafico([['2026-03-02', 'Proposta Aprovada', 'OP-1 - X', 100, true, '2026-03-02']],
    { cabecalho: ['Oportunidade', 'Status'], linhas: [['OP-1', 'CANCELÁDA']] });
  assert.equal(g.meses[2].partes.cancelada.n, 1);
  const cab = ['Nome da oportunidade', 'Status', 'Cotação facilitada', 'Venda facilitada', 'Regional', 'Imobiliária', 'Data da venda', 'Data Confirmação Venda 2.0'];
  const r = contexto().resCanceladas_([cab, ['OP-1 - X', 'Cancelàda', false, true, 'SP', 'Equipe A', '2026-03-02', '']], '2026');
  assert.equal(r.linhas.length, 1);
});

test('facilitada cancelada do RJ entra no grafico; outra regional nao', () => {
  const cab = ['Nome da oportunidade', 'Status', 'Cotação facilitada', 'Venda facilitada', 'Regional', 'Imobiliária', 'Data da venda', 'Data Confirmação Venda 2.0'];
  const linha = (op, reg) => [op + ' - X', 'Cancelada', true, false, reg, 'Equipe A', '2026-03-02', ''];
  const r = contexto().resCanceladas_([cab, linha('OP-1', 'RJ'), linha('OP-2', 'SP'), linha('OP-3', 'MG')], '2026');
  assert.deepEqual(JSON.parse(JSON.stringify(r.linhas.map((l) => l[0]))), ['OP-1 - X', 'OP-2 - X']);
});

test('data invalida deixa a venda fora do grafico, sem quebrar', () => {
  const g = grafico(['2026-13-01', '2026-00-10', '45/45/2026', 'sem data', '', null]
    .map((d, i) => [d, 'Fechado e ganho', 'OP-' + (i + 1) + ' - X', 100, false, '']), null);
  assert.equal(g.meses.reduce((s, m) => s + m.total.n, 0), 0);
});
