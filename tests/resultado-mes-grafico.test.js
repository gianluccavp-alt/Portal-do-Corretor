// Grafico do ano por mes: comerciais, facilitadas convertidas, a comunicar e canceladas.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/resultado-mes.js');

const CAB = ['Data da venda', 'Fase', 'Identificador', 'Empreendimento', 'Nome da oportunidade', 'Imobiliária',
  'Contato Corretor Proprietario', 'FID', 'Cliente assinou PCV', 'Data Confirmação Venda 2.0', 'Boleto/PIX Pago',
  'Cartão Pago', 'Valor Real de Venda', 'Ranking', 'Venda Comercial?', 'Venda facilitada', 'Origem da Conta',
  'Data 1º envio secretaria', 'Gerente regional', 'Diretor de vendas', 'Oportunidade: Status Contrato'];

function linha(p) {
  return [p.venda || '2026-03-02', p.fase || 'Proposta Aprovada', 'BL01-0101', p.emp || 'Village Gaia',
    'OP-' + p.op + ' - Cliente: TESTE', p.imob || 'Equipe A', 'Corretor', '', '', p.conf || '',
    'Não', 'Não', p.valor || 100000, '', !!p.com, !!p.fac, '',
    p.sec || '', p.ger || '', p.dir || '', p.contrato || ''];
}
const abas = (lista) => [{ cabecalho: CAB, linhas: lista.map(linha) }];
const cot = (pares) => ({ cabecalho: ['Oportunidade', 'Status'], linhas: pares });
const GERAL = { emps: [], cidades: [], canal: '' };
const grafico = (lista, cotacoes, extra = {}) =>
  R.graficoAno(abas(lista), extra.ano || '2026', cotacoes === undefined ? cot([]) : cotacoes, extra.marcas || null,
    extra.geral || GERAL, extra.card || R.filtroCardVazio());
// parte de cada OP no grafico: { 'OP-1': 'comercial', ... }
function partes(g) {
  const out = {};
  g.meses.forEach((m) => R.PARTES.forEach((p) => m.partes[p].ops.forEach((v) => { out[v.op] = p; })));
  return out;
}

test('grafico: cada parte pela ordem das checagens', () => {
  const g = grafico([
    { op: 1, com: true, fase: 'Fechado e ganho' },
    { op: 2, com: true, fase: 'Proposta Aprovada' },
    { op: 3, fac: true, fase: 'Repassado' },
    { op: 4, com: true, fac: true, fase: 'Contrato comunicado' },
    { op: 5, com: true, fac: true, fase: 'Proposta Aprovada' },
    { op: 6, fac: true, fase: 'Em atendimento', conf: '2026-03-02' }
  ], cot([['OP-6', 'Cancelada'], ['OP-3', 'Aprovada']]));
  assert.deepEqual(partes(g), { 'OP-1': 'comercial', 'OP-2': 'comercial', 'OP-3': 'convertida', 'OP-4': 'convertida', 'OP-5': 'acomunicar', 'OP-6': 'cancelada' });
});

test('grafico: todas as fases comunicadas contam como convertida', () => {
  const fases = ['Contrato comunicado', 'Contrato com pendência comercial', 'Enviado para Aprovação', 'Repassado', 'Fechado e ganho', 'Em cessão'];
  const g = grafico(fases.map((fase, i) => ({ op: i + 1, fac: true, fase })));
  assert.ok(Object.values(partes(g)).every((p) => p === 'convertida'));
  assert.equal(Object.keys(partes(g)).length, 6);
});

test('grafico: aprovada e cancelada juntas nao e cancelada', () => {
  const g = grafico([{ op: 7, fac: true }], cot([['OP-7', 'Cancelada'], ['OP-7', 'Aprovada']]));
  assert.deepEqual(partes(g), { 'OP-7': 'acomunicar' });
});

test('grafico: sem cotacao ou sem aba nunca e cancelada', () => {
  const sem = grafico([{ op: 6, fac: true, fase: 'Em atendimento' }, { op: 8, fac: true }], null);
  assert.deepEqual(partes(sem), { 'OP-8': 'acomunicar' });
  assert.equal(sem.temCotacoes, false);
  const semCot = grafico([{ op: 8, fac: true }], cot([]));
  assert.deepEqual(partes(semCot), { 'OP-8': 'acomunicar' });
  assert.equal(semCot.temCotacoes, true);
});

test('grafico: status com acento e maiusculas', () => {
  const g = grafico([{ op: 1, fac: true, conf: '2026-03-02' }, { op: 2, fac: true }],
    cot([['OP-1', ' CANCELADA '], ['OP-2', 'Cancelada'], ['OP-2', 'Aprovado']]));
  assert.deepEqual(partes(g), { 'OP-1': 'cancelada', 'OP-2': 'acomunicar' });
});

test('grafico: mes pela confirmacao, senao pela venda, ano inteiro', () => {
  const g = grafico([
    { op: 1, com: true, venda: '2026-02-20', conf: '2026-03-02' },
    { op: 2, com: true, venda: '2026-07-10' },
    { op: 3, com: true, venda: '2025-12-10' }
  ]);
  assert.equal(g.ano, '2026');
  assert.equal(g.meses.length, 12);
  assert.deepEqual(g.meses.map((m) => m.mes), ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.deepEqual(g.meses[2].partes.comercial.ops.map((v) => v.op), ['OP-1']);
  assert.deepEqual(g.meses[6].partes.comercial.ops.map((v) => v.op), ['OP-2']);
  assert.deepEqual(g.meses[11].total, { vgv: 0, n: 0 });
  assert.equal(Object.keys(partes(g)).length, 2);
});

test('grafico: total soma tambem as canceladas', () => {
  const m = grafico([
    { op: 1, com: true, valor: 300000 },
    { op: 2, fac: true, fase: 'Fechado e ganho', valor: 200000 },
    { op: 3, fac: true, valor: 100000 },
    { op: 4, fac: true, valor: 50000, conf: '2026-03-02' }
  ], cot([['OP-4', 'Cancelada']])).meses[2];
  assert.deepEqual(m.total, { vgv: 650000, n: 4 });
  assert.deepEqual([m.partes.cancelada.vgv, m.partes.cancelada.n], [50000, 1]);
});

test('grafico: dias ate comunicar', () => {
  const g = grafico([
    { op: 1, fac: true, fase: 'Fechado e ganho', venda: '2026-02-20', conf: '2026-03-01', sec: '2026-03-11' },
    { op: 2, fac: true, fase: 'Fechado e ganho', venda: '2026-02-20', conf: '2026-03-05', sec: '2026-03-25' },
    { op: 3, fac: true, fase: 'Fechado e ganho', venda: '2026-02-20', conf: '2026-03-06' },
    { op: 4, fac: true, fase: 'Fechado e ganho', venda: '2026-04-02' }
  ]);
  assert.equal(g.meses[2].diasMedia, 15);
  assert.equal(g.meses[2].partes.convertida.ops.find((v) => v.op === 'OP-3').dias, null);
  assert.equal(g.meses[3].diasMedia, null);
  assert.equal(g.meses[0].diasMedia, null);
});

test('grafico: distrato e RTC ficam fora', () => {
  const g = grafico([
    { op: 1, fac: true, contrato: 'Distratado' },
    { op: 2, com: true },
    { op: 3, com: true }
  ], cot([['OP-1', 'Cancelada']]), { marcas: { 'OP-2': { rtc: '2026-03-03 10:00' } } });
  assert.deepEqual(partes(g), { 'OP-3': 'comercial' });
});

test('grafico: filtros do topo e do card', () => {
  const lista = [
    { op: 1, com: true, emp: 'Village Gaia', imob: 'Equipe A', ger: 'G1', dir: 'D1' },
    { op: 2, com: true, emp: 'Village Park', imob: 'Equipe B', ger: 'G2', dir: 'D1' },
    { op: 3, com: true, emp: 'Village Gaia', imob: 'Equipe B', ger: 'G1', dir: 'D2' }
  ];
  const ops = (extra) => Object.keys(partes(grafico(lista, cot([]), extra))).sort();
  const card = (c) => Object.assign(R.filtroCardVazio(), c);
  assert.deepEqual(ops({ geral: { emps: ['Village Gaia'], cidades: [], canal: '' } }), ['OP-1', 'OP-3']);
  assert.deepEqual(ops({ card: card({ gerentes: ['G1'] }) }), ['OP-1', 'OP-3']);
  assert.deepEqual(ops({ card: card({ imobs: ['Equipe B'] }) }), ['OP-2', 'OP-3']);
  assert.deepEqual(ops({ card: card({ diretores: ['D1'], gerentes: ['G1'] }) }), ['OP-1']);
});

test('grafico: cancelada sem Confirmacao 2.0 nao aparece em parte nenhuma', () => {
  const g = grafico([{ op: 1, fac: true }, { op: 2, com: true }], {
    ...cot([['OP-1', 'Cancelada']]),
    canceladas: { cabecalho: CAB, linhas: [linha({ op: 2, com: true }), linha({ op: 3, fase: 'Fechado e perdido' })] }
  });
  assert.deepEqual(partes(g), {});
  assert.deepEqual(g.meses[2].total, { vgv: 0, n: 0 });
});

// OPs canceladas que os relatorios de vendas nao trazem chegam junto das cotacoes
const comCanceladas = (pares, lista) => ({ ...cot(pares), canceladas: { cabecalho: CAB, linhas: lista.map(linha) } });

test('grafico: cancelada fora das abas de vendas entra como cancelada e soma no total', () => {
  const g = grafico([{ op: 1, com: true }], comCanceladas([], [{ op: 2, fase: 'Fechado e perdido', valor: 200000, conf: '2026-03-02' }]));
  assert.deepEqual(partes(g), { 'OP-1': 'comercial', 'OP-2': 'cancelada' });
  assert.deepEqual(g.meses[2].total, { vgv: 300000, n: 2 });
  assert.equal(g.meses[2].partes.cancelada.vgv, 200000);
});

test('grafico: cancelada que tambem esta nas vendas conta uma vez so', () => {
  const g = grafico([{ op: 3, com: true, conf: '2026-03-02' }],
    comCanceladas([['OP-3', 'Cancelada']], [{ op: 3, com: true, conf: '2026-03-02' }]));
  assert.deepEqual(partes(g), { 'OP-3': 'cancelada' });
  assert.equal(g.meses[2].partes.cancelada.n, 1);
  assert.equal(g.meses[2].total.n, 1);
});

test('grafico: distrato continua fora mesmo vindo das cotacoes', () => {
  const g = grafico([{ op: 4, fac: true, contrato: 'Distratado' }],
    comCanceladas([['OP-4', 'Cancelada']], [{ op: 4 }, { op: 5, contrato: 'Distratado' }]));
  assert.deepEqual(partes(g), {});
});

test('grafico: parte pequena ganha altura minima sem aumentar a coluna', () => {
  // abril: 23 mi em vermelho e 0,4 mi em verde, com 4 px por milhao
  assert.deepEqual(R.alturasDaPilha([0.4, 23], 4, 9), [9, 85]);
  assert.deepEqual(R.alturasDaPilha([10, 0, 20], 4, 9), [40, 0, 80]);
  assert.deepEqual(R.alturasDaPilha([0.2, 0.4], 4, 9), [9, 9]);
});
