// Regra do botao "atualizar": roda o Apps Script no Node com os servicos do Google simulados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const FONTE = fs.readFileSync(require.resolve('../docs/apps-script-resultado-mes.gs'), 'utf8');
const R = require('../assets/resultado-mes.js');

const AGORA = Date.parse('2026-12-01T12:00:00-03:00');
const carimbo = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const ha = (min) => carimbo(AGORA - min * 60000);

// carga: o que atualizarPeloBotao faz; rodando: outra atualizacao ja segura a trava
function montar({ props = {}, carga, rodando } = {}) {
  const p = { ...props };
  let cargas = 0;
  let presa = !!rodando;
  const ctx = {
    Date: class extends Date { static now() { return AGORA; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => p[k] ?? null, setProperty: (k, v) => { p[k] = String(v); } }) },
    LockService: { getScriptLock: () => ({
      tryLock: (ms) => { if (!presa) return true; if (ms < 60000) return false; presa = false; rodando(p); return true; },
      releaseLock: () => {}
    }) },
    atualizarPeloBotao: () => { cargas++; (carga || ((x) => { x.ULTIMA_ATUALIZACAO = carimbo(AGORA); }))(p); }
  };
  vm.createContext(ctx);
  vm.runInContext(FONTE, ctx);
  return { ctx, p, cargas: () => cargas };
}
const json = (x) => JSON.parse(JSON.stringify(x));

test('com mais de 5 minutos, busca no Salesforce e guarda a base da automatica', () => {
  const t = montar({ props: { ULTIMA_ATUALIZACAO: ha(12) } });
  assert.deepEqual(json(t.ctx.resAtualizar_()), { situacao: 'atualizado', atualizadoEm: carimbo(AGORA) });
  assert.equal(t.cargas(), 1);
  assert.equal(t.ctx.resBaseAutomatica_(), ha(12));
});

test('antes de 5 minutos nao gasta relatorio e diz quanto falta', () => {
  const t = montar({ props: { ULTIMA_ATUALIZACAO: ha(2) } });
  assert.deepEqual(json(t.ctx.resAtualizar_()), { situacao: 'recente', atualizadoEm: ha(2), aguardeSeg: 180 });
  assert.equal(t.cargas(), 0);
});

test('tentativa que falhou tambem conta no intervalo', () => {
  const t = montar({ props: { ULTIMA_ATUALIZACAO: ha(40) }, carga: () => { throw new Error('Login no Salesforce falhou'); } });
  assert.throws(() => t.ctx.resAtualizar_(), /Login no Salesforce falhou/);
  assert.throws(() => t.ctx.resAtualizar_(), (e) => /5 min/.test(e.message));
  assert.equal(t.cargas(), 1);
});

test('com outra atualizacao rodando, espera ela terminar sem abrir outra', () => {
  const t = montar({ props: { ULTIMA_ATUALIZACAO: ha(30) }, rodando: (p) => { p.ULTIMA_ATUALIZACAO = carimbo(AGORA); } });
  assert.equal(t.ctx.resAtualizar_().situacao, 'atualizado');
  assert.equal(t.cargas(), 0);
  assert.equal(t.ctx.resBaseAutomatica_(), carimbo(AGORA));
});

test('se a outra atualizacao falhar, avisa', () => {
  const t = montar({ props: { ULTIMA_ATUALIZACAO: ha(30) }, rodando: () => {} });
  assert.throws(() => t.ctx.resAtualizar_(), (e) => /não terminou/.test(e.message));
});

test('varias manuais seguidas mantem a base da automatica', () => {
  const t = montar({ props: { ULTIMA_ATUALIZACAO: ha(6), RES_MANUAL: ha(6), RES_BASE_AUTO: ha(20) } });
  t.ctx.resAtualizar_();
  assert.equal(t.ctx.resBaseAutomatica_(), ha(20));
});

test('varios meses repassam a base da automatica', () => {
  const r = (m) => ({ mes: m, meses: [m], atualizadoEm: ha(1), baseAutomatica: ha(20), abas: [], d4sign: null, marcas: {} });
  assert.equal(R.juntarRespostas([r('2026-11'), r('2026-12')], '2026-11+2026-12').baseAutomatica, ha(20));
});
