const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

/* motor original do associativo num sandbox (mesmo recorte de match-prosoluto.test.js) */
function motor() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(ler('assets/simuladores.js'), ctx);
  const html = ler('simulador-associativo.html');
  const ini = html.indexOf('var EMPS = window.SIM_EMPS;');
  const fim = html.indexOf('/* =========================================================\n   RENDER');
  vm.runInContext(html.slice(ini, fim) +
    ';this.__api = { roda: function (o) { S = Object.assign(estadoInicial(), o); var c = calc(); return { c: c, avisos: validar(c) }; } };', ctx);
  return ctx.__api;
}
const M = motor();
const perto = (a, b, tol, nome) => assert.ok(Math.abs(a - b) <= tol, `${nome}: simulador ${a}, Salesforce ${b}`);

/* Propostas reais do Salesforce (só números). cr = "Comprometimento de Renda Máximo", que lá é o do escalonado. */
const PROPOSTAS = [
  { nome: 'Horizonte, retomada do BNDU, com Sinal 1 (aprovada)', ps: 10302.25, pct: 5.151125, cr: 32.151,
    e: { empId: 'conquista-horizonte', politicaId: 'ouro', valor: 200000, financiado: 150000, ato: 30000, dataAto: '2026-12-21',
         s1: 10000, dataS1: '2027-01-15', dataVenda: '2026-12-21', dataVenc1: '2027-02-15', prazo: 84, renda: 4000, parcFin: 1050 } },
  { nome: 'Horizonte, unidade própria', ps: 9947, pct: 4.978478, cr: 28.1975,
    e: { empId: 'conquista-horizonte', politicaId: 'ouro', valor: 199800, financiado: 160000, ato: 30000, dataAto: '2026-12-19',
         dataVenda: '2026-12-19', dataVenc1: '2027-01-15', prazo: 84, renda: 4000, parcFin: 900 } },
  { nome: 'BNDU com bônus de adimplência, subsídio e três sinais (aprovada)', ps: 18856.62, pct: 9.929711,
    e: { empId: 'conquista-horizonte', politicaId: 'ouro', valor: 217000, financiado: 168765.59, subsidio: 2419, bonusAdim: 27099,
         ato: 500, dataAto: '2026-08-08', s1: 150, dataS1: '2026-09-07', s2: 150, dataS2: '2026-10-08', s3: 150, dataS3: '2026-11-08',
         dataVenda: '2026-08-07', dataVenc1: '2026-12-10', prazo: 84 } },
  { nome: 'Macaúba (aprovada)', ps: 23048.37, pct: 12.567266,
    e: { empId: 'conquista-macauba', politicaId: 'ouro', valor: 183400, financiado: 183400 - 22707.75,
         dataVenda: '2026-06-17', dataVenc1: '2026-07-15', prazo: 84 } }
];

for (const p of PROPOSTAS) {
  test('bate com a proposta do Salesforce: ' + p.nome, () => {
    const { c } = M.roda(p.e);
    assert.equal(c.nPre, 0);
    assert.equal(c.nPos, p.e.prazo);
    perto(c.psCorrigido, p.ps, 0.01, 'pro soluto corrigido');
    perto(c.pctPS * 100, p.pct, 0.0001, '% pro soluto');
    if (p.cr) perto(c.crEscal * 100, p.cr, 0.01, 'comprometimento de renda');
  });
}

test('prédio pronto não aceita anual', () => {
  const { avisos } = M.roda(Object.assign({}, PROPOSTAS[1].e, { a1: 1000, dataA1: '2027-12-15' }));
  assert.ok(avisos.some((a) => a.c === 'anual' && /já está pronto/.test(a.t)));
});

/* ---------- unidades em aba própria ---------- */
const CAB = 'Nome do Empreendimento,Status da Unidade,Identificador,Andar,Final unidade,Tipo Planta/Área';
async function unidades(respostas) {
  const guardado = {};
  const ctx = {
    window: {}, setTimeout: () => 0, localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => null, setItem: (k, v) => { guardado[k] = v; } },
    fetch: (url) => {
      const gid = (/gid(?:=|%3D)(\d+)/.exec(url) || [])[1];
      const t = respostas[gid];
      return t === undefined ? Promise.reject(new Error('fora')) : Promise.resolve({ ok: true, text: () => Promise.resolve(t) });
    }
  };
  vm.createContext(ctx);
  vm.runInContext(ler('assets/config.js') + ';' + ler('assets/simuladores.js'), ctx);
  ctx.window.PROMO_CSV_URL = ''; ctx.window.PROMO_APPS_SCRIPT_URL = '';
  /* no navegador window.X e X sao a mesma coisa */
  ctx.window.findEmpreendimento = ctx.window.findEmpreendimento || ctx.findEmpreendimento;
  ctx.window.SimUnidades.carregar();
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r));
  const w = ctx.window;
  return { U: w.SimUnidades, de: (id) => w.SimUnidades.porEmpreendimento(w.SIM_EMP_POR_ID(id)), emp: w.SIM_EMP_POR_ID, guardado };
}
const BASE = CAB + '\nVillage Gaia,Disponível,BL02-0304,3,4,TIPO 2Q';

test('junta a aba base com as abas próprias e classifica meio, ponta e garden', async () => {
  const r = await unidades({
    0: BASE,
    449002: CAB + '\nConquista Horizonte,Mirror,BL02-0304,3,4,TIPO 2Q\nConquista Horizonte,Disponível,BL03-0207,2,7,TIPO 2Q' +
      '\nConquista Horizonte,Disponível,BL07-0107,0,7,Terreo 2Q C/ AP\nConquista Horizonte,Reservada,BL06-0208,2,8,TIPO 2Q',
    449001: CAB + '\nConquista Macaúba,Disponível,BL07-0312,3,12,TIPO 2Q'
  });
  assert.equal(r.U.estado(), 'ok');
  assert.equal(r.de('gaia').total, 1);
  const h = r.de('conquista-horizonte');
  assert.equal(h.total, 3);
  assert.equal(h.detalhes['BL02-0304'].tipoLabel, '2Q Tipo - Ponta');
  assert.equal(h.detalhes['BL03-0207'].tipoLabel, '2Q Tipo - Ponta');   /* bloco de 8 finais */
  assert.equal(h.detalhes['BL07-0107'].tipoLabel, '2Q Garden - Meio');
  assert.equal(h.detalhes['BL02-0304'].sol, '\u2014');
  assert.equal(r.de('conquista-macauba').detalhes['BL07-0312'].tipoLabel, '2Q Tipo - Meio');
  assert.equal(Object.keys(r.guardado).length, 1);
});

test('aba própria só com o cabeçalho é estoque vazio, não erro', async () => {
  const r = await unidades({ 0: BASE, 449002: CAB, 449001: CAB });
  assert.equal(r.U.estado(), 'ok');
  assert.equal(r.de('conquista-macauba').total, 0);
  assert.equal(r.U.abaComErro(r.emp('conquista-macauba')), false);
});

test('aba própria fora do ar não derruba os outros e não vai para o cache', async () => {
  const r = await unidades({ 0: BASE, 449002: CAB });
  assert.equal(r.U.estado(), 'ok');
  assert.equal(r.de('gaia').total, 1);
  assert.equal(r.U.abaComErro(r.emp('conquista-macauba')), true);
  assert.equal(r.U.abaComErro(r.emp('gaia')), false);
  assert.equal(Object.keys(r.guardado).length, 0);
});

test('sem a aba base continua sendo erro', async () => {
  const r = await unidades({ 449002: CAB, 449001: CAB });
  assert.equal(r.U.estado(), 'erro');
});
