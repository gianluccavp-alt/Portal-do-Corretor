const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/resultado-mes.js');

const CAB = ['Data da venda', 'Fase', 'Identificador', 'Empreendimento', 'Nome da oportunidade', 'Imobiliária',
  'Contato Corretor Proprietario', 'FID', 'Cliente assinou PCV', 'Data Confirmação Venda 2.0', 'Boleto/PIX Pago',
  'Cartão Pago', 'Valor Real de Venda', 'Ranking', 'Venda Comercial?', 'Venda facilitada', 'Origem da Conta',
  'Regional comercial', 'Unidade de Negócio', 'Cidade'];
/* cidade como o cadastro do Salesforce grava (caixa variando) */
const CADASTRO = { 'Village Gaia': 'RIBEIRÃO PRETO', 'Village Park': 'Ribeirão Preto', 'Seleto Amoreiras': 'CAMPINAS',
  'Conquista Vila da Mata': 'SOROCABA', 'Casa Prado Residencial Riva': 'Campinas' };

function linha(p) {
  return [p.venda, p.fase || 'Proposta Aprovada', p.un || 'BL01-0101', p.emp || 'Village Gaia',
    'OP-' + p.op + ' - Cliente: TESTE', p.imob || 'Equipe A', 'Corretor', '', p.pcv || '', p.conf || '',
    p.boleto || 'Não', p.cartao || 'Não', p.valor || 100000, '', p.com !== false, !!p.fac, '',
    'regional' in p ? p.regional : 'SP INTERIOR', 'marca' in p ? p.marca : 'Direcional',
    'cidade' in p ? p.cidade : CADASTRO[p.emp || 'Village Gaia'] || ''];
}
const aba = (linhas) => ({ cabecalho: CAB, linhas: linhas.map(linha) });

test('mes conta pela confirmacao; sem ela, pela data da venda', () => {
  const abas = [aba([
    { op: 1, venda: '2026-10-28', conf: '2026-11-03', com: false, fac: true },
    { op: 2, venda: '2026-11-10', com: false, fac: true },
    { op: 3, venda: '2026-11-05', conf: '2026-12-01', com: false, fac: true }
  ])];
  assert.deepEqual(R.vendasDoMes(abas, '2026-11').map((v) => v.op).sort(), ['OP-1', 'OP-2']);
  assert.deepEqual(R.vendasDoMes(abas, '2026-12').map((v) => v.op), ['OP-3']);
});

test('aba 2.0 completa a confirmacao e o mes muda', () => {
  const abas = [aba([{ op: 9, venda: '2026-10-30', com: false, fac: true }]),
    aba([{ op: 9, venda: '2026-10-30', conf: '2026-11-02', com: false, fac: true }])];
  const nov = R.vendasDoMes(abas, '2026-11');
  assert.equal(nov.length, 1);
  assert.equal(nov[0].confirmada, true);
  assert.equal(R.vendasDoMes(abas, '2026-10').length, 0);
});

test('OP repetida no relatorio conta uma vez', () => {
  const abas = [aba([{ op: 5, venda: '2026-11-10' }, { op: 5, venda: '2026-11-10' }])];
  assert.equal(R.vendasDoMes(abas, '2026-11').length, 1);
});

test('fases antes de Proposta Aprovada e perdidas ficam fora', () => {
  for (const f of ['Em atendimento', 'Visita Agendada', 'Em elaboração', 'Proposta Reprovada', 'Fechado e perdido']) assert.equal(R.faseConta(f), false, f);
  for (const f of ['Proposta Aprovada', 'Aprovado SAFI', 'Em cessão', 'Contrato comunicado', 'Fechado e ganho']) assert.equal(R.faseConta(f), true, f);
});

test('so contam as fases da lista, de Proposta Aprovada em diante', () => {
  const entram = ['Proposta Aprovada', 'Enviado Aprovação Comissões', 'Reprovado Comissões', 'Aprovado Comissões',
    'Análise SAFI', 'Aprovado SAFI', 'Rejeitado SAFI', 'Enviado Aprovação Pró Soluto', 'Aprovado Pró soluto',
    'Rejeitado Pro Soluto', 'Contrato gerado', 'Contrato comunicado', 'Contrato com pendência comercial',
    'Enviado para Aprovação', 'Repassado', 'Fechado e ganho', 'Em cessão'];
  const fora = ['Análise de Crédito Realizada', 'Fase nova qualquer', '', 'Em atendimento', 'Visita Realizada',
    'Em elaboração', 'Proposta Reprovada', 'Cancelado', 'Reprovado', 'Rejeitado', 'Fechado e perdido', 'Distratado'];
  for (const f of entram) assert.equal(R.faseConta(f), true, f);
  for (const f of fora) assert.equal(R.faseConta(f), false, f);
  assert.equal(R.faseConta('  APROVADO PRÓ SOLUTO '), true);
  assert.equal(R.faseConta('Rejeitado Pró Soluto'), true);
});

test('comercial + facilitada conta como comercial', () => {
  const [v] = R.vendasDoMes([aba([{ op: 7, venda: '2026-11-01', com: true, fac: true }])], '2026-11');
  assert.equal(v.tipo, 'comercial');
  assert.equal(v.virouComercial, true);
});

test('resumo: matriz', () => {
  const abas = [aba([
    { op: 1, venda: '2026-11-01', conf: '2026-11-02', fase: 'Fechado e ganho', valor: 300000 },
    { op: 2, venda: '2026-11-01', fase: 'Proposta Aprovada', valor: 200000, pcv: '2026-11-01', cartao: 'Sim' },
    { op: 3, venda: '2026-11-01', conf: '2026-11-04', com: false, fac: true, valor: 100000 },
    { op: 4, venda: '2026-11-03', com: false, fac: true, valor: 100000, pcv: '2026-11-03' },
    { op: 5, venda: '2026-11-03', com: false, fac: true, valor: 100000, boleto: 'Sim' },
    { op: 6, venda: '2026-11-03', com: false, fac: true, valor: 100000 }
  ])];
  const r = R.resumo(R.vendasDoMes(abas, '2026-11'));
  assert.equal(r.total.n, 6);
  assert.equal(r.total.vgv, 900000);
  assert.equal(r.matriz.comercial.ok.n, 1);
  assert.equal(r.matriz.comercial.sem.n, 1);
  assert.equal(r.matriz.facilitada.ok.n, 1);
  assert.equal(r.matriz.facilitada.sem.n, 3);
  assert.equal(r.empreendimentos[0].n, 6);
});

test('le datas no formato brasileiro e booleanos em texto', () => {
  const v = R.lerLinha(CAB, ['23/11/2026', 'Proposta Aprovada', 'X', 'E', 'OP-1', '', '', '', '', '', 'Sim', 'Não', '1.234,50', '', 'FALSE', 'TRUE', '']);
  assert.equal(v.venda, '2026-11-23');
  assert.equal(v.tipo, 'facilitada');
  assert.equal(v.boleto, true);
  assert.equal(v.valor, 1234.5);
});

test('cliente sai do nome da oportunidade e FID preenchido vale aprovado', () => {
  const l = linha({ op: 8, venda: '2026-11-01' });
  l[CAB.indexOf('Nome da oportunidade')] = 'OP-8 - Cliente: MARIA TESTE';
  l[CAB.indexOf('FID')] = '747247';
  const v = R.lerLinha(CAB, l);
  assert.equal(v.cliente, 'MARIA TESTE');
  assert.equal(v.fidOk, true);
  assert.equal(R.lerLinha(CAB, linha({ op: 9, venda: '2026-11-01' })).fidOk, false);
});

const CAB_D4 = ['Envio D4Sign: Oportunidade', 'Envio D4Sign: Status', 'Envio D4Sign: Cliente assinou?', 'Envio D4Sign: Data de criação'];
const d4 = (linhas) => ({ cabecalho: CAB_D4, linhas });

test('assinatura vem do D4Sign: ultimo envio nao cancelado decide', () => {
  const abas = [aba([1, 2, 3, 4, 5].map((op) => ({ op, venda: '2026-11-01', pcv: '2026-11-01' })))];
  const envios = d4([
    ['OP-1 - Cliente: A', 'Cancelado', false, '2026-11-02'],
    ['OP-1 - Cliente: A', 'Finalizado', true, '2026-11-01'],
    ['OP-2 - Cliente: B', 'Finalizado', true, '2026-11-01'],
    ['OP-2 - Cliente: B', 'Aguardando Assinaturas', true, '2026-11-03'],
    ['OP-3 - Cliente: C', 'Cancelado', true, '2026-11-01'],
    ['OP-4 - Cliente: D', 'Aguardando Signatários', false, '2026-11-01']
  ]);
  const por = {};
  R.vendasDoMes(abas, '2026-11', envios).forEach((v) => { por[v.op] = v; });
  assert.equal(por['OP-1'].assinatura, 'assinado');
  // OP-2: o envio mais recente ainda aguarda outros, mas o cliente ja assinou
  assert.equal(por['OP-2'].assinatura, 'assinado');
  // envio cancelado nao vale, mesmo com o cliente marcado como assinado
  assert.equal(por['OP-3'].assinatura, 'cancelado');
  assert.equal(por['OP-4'].assinatura, 'aguardando');
  assert.equal(por['OP-5'].assinatura, 'sem_envio');
});

test('data de criacao do envio D4Sign vem do envio que vale', () => {
  const abas = [aba([1, 2, 3].map((op) => ({ op, venda: '2026-11-01', pcv: '2026-11-01' })))];
  const envios = d4([
    ['OP-1 - Cliente: A', 'Cancelado', false, '2026-11-05'],
    ['OP-1 - Cliente: A', 'Finalizado', true, '2026-11-01'],
    ['OP-2 - Cliente: B', 'Aguardando Assinaturas', false, '30/11/2026 10:15'],
    ['OP-3 - Cliente: C', 'Cancelado', false, '2026-11-02']
  ]);
  const por = {};
  R.vendasDoMes(abas, '2026-11', envios).forEach((v) => { por[v.op] = v; });
  assert.equal(por['OP-1'].d4Criado, '2026-11-01');
  assert.equal(por['OP-2'].d4Criado, '2026-11-30');
  assert.equal(por['OP-3'].d4Criado, '');
});

test('criacao do envio D4Sign mantem o horario quando ele vem, e vale o mais recente do dia', () => {
  const abas = [aba([{ op: 1, venda: '2026-12-02', pcv: '2026-12-02' }])];
  const envios = d4([
    ['OP-1 - Cliente: A', 'Aguardando Assinaturas', false, '2026-12-02T09:10'],
    ['OP-1 - Cliente: A', 'Aguardando Assinaturas', false, '2026-12-02T21:58']
  ]);
  assert.equal(R.vendasDoMes(abas, '2026-12', envios)[0].d4Criado, '2026-12-02T21:58');
});

test('sem dados do D4Sign a assinatura fica desconhecida, nao pendente', () => {
  const lista = R.vendasDoMes([aba([{ op: 1, venda: '2026-11-01', boleto: 'Sim' }])], '2026-11');
  assert.equal(lista[0].assinatura, '');
  const p = R.resumo(lista).pendencias;
  assert.equal(p.temD4, false);
  assert.equal(p.assinatura, 0);
});

test('pendencias olham todas as vendas do mes, confirmadas ou nao', () => {
  const l = [
    { op: 1, venda: '2026-11-01', conf: '2026-11-02', boleto: 'Sim' },
    { op: 2, venda: '2026-11-01' },
    { op: 3, venda: '2026-11-01', cartao: 'Sim' }
  ];
  const abas = [aba(l)];
  abas[0].linhas[0][CAB.indexOf('FID')] = '1';
  abas[0].linhas[2][CAB.indexOf('FID')] = '3';
  const envios = d4([['OP-1', 'Finalizado', true, '2026-11-01']]);
  const p = R.resumo(R.vendasDoMes(abas, '2026-11', envios)).pendencias;
  assert.deepEqual(p, { temD4: true, total: 3, assinatura: 2, fid: 1, sinal: 1, semPendencia: 1 });
});

test('house, canal imob e cidade', () => {
  assert.equal(R.canalDe('DIRECIONAL VENDAS SPI – EQUIPE OTAVIO'), 'house');
  assert.equal(R.canalDe('RIVA VENDAS SPI – EQUIPE X'), 'house');
  assert.equal(R.canalDe('SPI - CANAL IMOB PJ - VITOR'), 'canal');
  assert.equal(R.canalDe('DDS SPI - KAREN'), 'house');
  assert.equal(R.canalDe('Dds SPI - Karen Guireli'), 'house');
  assert.equal(R.canalDe('OUTRA IMOBILIARIA'), '');
  assert.equal(R.canalDe('RIVA VENDAS SPC - EQUIPE ADRIANA MARIAH'), 'house');
  assert.equal(R.canalDe('DIRECIONAL VENDAS RJ - EQUIPE DANIELE BARROS'), 'house');
  assert.equal(R.canalDe('DIRECIONAL VENDAS SPC – EQUIPE WELLINGTON MESSIAS'), 'house');
  assert.equal(R.canalDe('DDS SPC – EQUIPE ZONA LESTE'), 'house');
  assert.equal(R.canalDe('RJGC - CANAL IMOB TRIP - PJ - EDNA MENDONÇA'), 'canal');
  assert.equal(R.canalDe('SPC - CANAL IMOB PJ - RAFAEL SHIMURA'), 'canal');
  assert.equal(R.canalDe('EMCCAMP'), '');
});

test('cidade vem do cadastro padronizada; excecoes do comercial valem', () => {
  assert.equal(R.cidadeDe('X', 'SÃO PAULO'), 'São Paulo');
  assert.equal(R.cidadeDe('Y', 'DUQUE DE CAXIAS'), 'Duque de Caxias');
  assert.equal(R.cidadeDe('Z', 'Nova Iguaçu'), 'Nova Iguaçu');
  assert.equal(R.cidadeDe('W', 'SÃO BERNARDO DO CAMPO'), 'São Bernardo do Campo');
  assert.equal(R.cidadeDe('Compra e Venda de Bens Imóveis V - BNDU SPI', 'Belo Horizonte'), 'Ribeirão Preto');
  assert.equal(R.cidadeDe('Reserva Antonieta', 'LIMEIRA'), 'Campinas');
  assert.equal(R.cidadeDe('Sem cadastro', ''), 'Outras');
  assert.equal(R.cidadeDe('Empreendimento Novo'), 'Outras');
});

test('contrato distratado nao conta, mesmo com a fase Fechado e ganho', () => {
  const cab = CAB.concat('Oportunidade: Status Contrato');
  const com = (p, status) => linha(p).concat(status);
  const abas = [
    { cabecalho: cab, linhas: [
      com({ op: 1, venda: '2026-11-01', fase: 'Fechado e ganho' }, 'Distratado'),
      com({ op: 2, venda: '2026-11-01', fase: 'Fechado e ganho' }, 'Ativado'),
      com({ op: 3, venda: '2026-11-01' }, ''),
      com({ op: 4, venda: '2026-11-01' }, 'Ativado')
    ] },
    /* basta uma das abas marcar o distrato */
    { cabecalho: cab, linhas: [com({ op: 4, venda: '2026-11-01' }, 'Distratado')] }
  ];
  assert.deepEqual(R.vendasDoMes(abas, '2026-11').map((v) => v.op).sort(), ['OP-2', 'OP-3']);
});

test('filtros gerais combinam empreendimento, cidade e canal', () => {
  const lista = R.vendasDoMes([aba([
    { op: 1, venda: '2026-11-01', emp: 'Village Gaia', imob: 'SPI - CANAL IMOB PJ - A' },
    { op: 2, venda: '2026-11-01', emp: 'Village Park', imob: 'DIRECIONAL VENDAS SPI - B' },
    { op: 3, venda: '2026-11-01', emp: 'Seleto Amoreiras', imob: 'DIRECIONAL VENDAS SPI - B' }
  ])], '2026-11');
  const ops = (g) => R.filtrarGeral(lista, g).map((v) => v.op).sort();
  assert.deepEqual(ops({ emps: [], cidades: ['Ribeirão Preto'], canal: '' }), ['OP-1', 'OP-2']);
  assert.deepEqual(ops({ emps: [], cidades: ['Ribeirão Preto'], canal: 'house' }), ['OP-2']);
  assert.deepEqual(ops({ emps: [], cidades: ['Ribeirão Preto', 'Campinas'], canal: '' }), ['OP-1', 'OP-2', 'OP-3']);
  assert.deepEqual(ops({ emps: [], cidades: ['Campinas', 'Sorocaba'], canal: '' }), ['OP-3']);
  assert.deepEqual(ops({ emps: ['Seleto Amoreiras'], cidades: [], canal: '' }), ['OP-3']);
});

test('periodo pode ser mes, trimestre ou ano', () => {
  const abas = [aba([
    { op: 1, venda: '2026-10-05' }, { op: 2, venda: '2026-12-30' }, { op: 3, venda: '2026-09-30' },
    { op: 4, venda: '2025-12-31', conf: '2026-01-02' }, { op: 5, venda: '2025-11-01' }
  ])];
  const ops = (p) => R.vendasDoMes(abas, p).map((v) => v.op).sort();
  assert.deepEqual(ops('2026-10'), ['OP-1']);
  assert.deepEqual(ops('2026-T4'), ['OP-1', 'OP-2']);
  assert.deepEqual(ops('2026'), ['OP-1', 'OP-2', 'OP-3', 'OP-4']);
  assert.deepEqual(ops('2025'), ['OP-5']);
  assert.equal(R.periodoDe('2026-11', 'tri'), '2026-T4');
  assert.equal(R.periodoDe('2026-03', 'tri'), '2026-T1');
  assert.equal(R.periodoDe('2026-11', 'ano'), '2026');
  assert.equal(R.tipoPeriodo('2026-T2'), 'tri');
});

test('venda anterior ao D4Sign sem envio usa o campo Cliente assinou PCV', () => {
  const abas = [aba([
    { op: 1, venda: '2025-03-01', pcv: '2025-03-02' }, { op: 2, venda: '2025-03-01' },
    { op: 3, venda: '2025-10-01', pcv: '2025-10-02' }, { op: 4, venda: '2025-03-01', pcv: '2025-03-02' }
  ])];
  const l = R.vendasDoMes(abas, '2025', d4([['OP-4', 'Aguardando Assinaturas', false, '2025-09-20']]));
  const a = (op) => l.find((v) => v.op === op).assinatura;
  assert.equal(a('OP-1'), 'assinado');
  assert.equal(a('OP-2'), 'nao_assinado');
  assert.equal(a('OP-3'), 'sem_envio');
  assert.equal(a('OP-4'), 'aguardando');
});

test('varias pendencias marcadas: entra a venda que tiver qualquer uma', () => {
  const v = { assinatura: 'assinado', fidOk: false, sinalPago: true };
  assert.equal(R.temAlguma(v, ['sinal', 'fid']), true);
  assert.equal(R.temAlguma(v, ['sinal', 'assinatura']), false);
  assert.equal(R.temAlguma(v, []), true);
  assert.equal(R.temPendencia({ assinatura: '', fidOk: true, sinalPago: true }, 'nenhuma'), false);
});

const resposta = (mes, linhas, extra) => Object.assign({
  ok: true, mes, meses: ['2026-11', '2026-09'], atualizadoEm: '2026-11-26 10:00', intervaloMinutos: 30,
  abas: [Object.assign({ aba: 'VENDAS SPI XIMENES' }, aba(linhas))],
  d4sign: { cabecalho: ['Envio D4Sign: Oportunidade', 'Envio D4Sign: Status', 'Envio D4Sign: Cliente assinou?', 'Envio D4Sign: Data de criação'], linhas: [] }
}, extra);

test('periodo com varios meses', () => {
  const p = '2025-11+2026-09';
  assert.equal(R.tipoPeriodo(p), 'multi');
  assert.equal(R.noPeriodo('2025-11', p), true);
  assert.equal(R.noPeriodo('2026-09', p), true);
  assert.equal(R.noPeriodo('2026-10', p), false);
  assert.equal(R.noPeriodo('', p), false);
});

test('juntar meses: soma, nao duplica OP e usa a carga mais antiga', () => {
  const repetida = { op: 2, venda: '2026-09-30', conf: '2026-11-02' };
  const j = R.juntarRespostas([
    resposta('2026-09', [{ op: 1, venda: '2026-09-10' }, repetida], { atualizadoEm: '2026-11-26 09:30' }),
    resposta('2026-11', [repetida, { op: 3, venda: '2026-11-05' }])
  ], '2026-09+2026-11');
  assert.equal(j.mes, '2026-09+2026-11');
  assert.equal(j.atualizadoEm, '2026-11-26 09:30');
  assert.deepEqual(R.vendasDoMes(j.abas, j.mes, j.d4sign).map((v) => v.op).sort(), ['OP-1', 'OP-2', 'OP-3']);
});

test('juntar meses: sem D4Sign em um deles a assinatura fica desconhecida', () => {
  const j = R.juntarRespostas([
    resposta('2026-09', [{ op: 1, venda: '2026-09-10' }], { d4sign: null }),
    resposta('2026-11', [{ op: 3, venda: '2026-11-05' }])
  ], '2026-09+2026-11');
  assert.equal(j.d4sign, null);
  assert.deepEqual(R.vendasDoMes(j.abas, j.mes, j.d4sign).map((v) => v.assinatura), ['', '']);
});

test('filtro geral aceita varios empreendimentos; nenhum = todos', () => {
  const vendas = ['Village Gaia', 'Village Park', 'Seleto Amoreiras'].map((emp) => ({ emp, cidade: R.cidadeDe(emp), canal: '' }));
  const nomes = (emps) => R.filtrarGeral(vendas, { emps, cidades: [], canal: '' }).map((v) => v.emp);
  assert.deepEqual(nomes(['Village Gaia', 'Seleto Amoreiras']), ['Village Gaia', 'Seleto Amoreiras']);
  assert.equal(nomes([]).length, 3);
});

/* ---------- filtros avancados ---------- */
const base = { fase: 'Proposta Aprovada', corretor: 'ANA', emp: 'Village Gaia', assinatura: 'aguardando',
  boleto: false, cartao: false, sinalPago: false, ranking: '', origem: 'Stand', venda: '2026-11-10', conf: '', valor: 250000 };
const av = (x) => Object.assign(R.avancadoVazio(), x);

test('avancado vazio passa tudo e conta zero', () => {
  assert.equal(R.passaAvancado(base, R.avancadoVazio()), true);
  assert.equal(R.contarAvancados(av({ dataBase: 'conf' })), 0);
});
test('avancado: no mesmo campo soma, entre campos combina', () => {
  assert.equal(R.passaAvancado(base, av({ fases: ['Fechado e ganho', 'Proposta Aprovada'] })), true);
  assert.equal(R.passaAvancado(base, av({ fases: ['Proposta Aprovada'], corretores: ['BIA'] })), false);
  assert.equal(R.passaAvancado(base, av({ emps: ['Village Park'] })), false);
  assert.equal(R.passaAvancado(base, av({ assinaturas: ['aguardando'], origens: ['Stand'], rankings: [R.SEM] })), true);
});
test('avancado: sinal', () => {
  assert.equal(R.passaAvancado(base, av({ sinais: ['pendente'] })), true);
  assert.equal(R.passaAvancado(base, av({ sinais: ['boleto', 'cartao'] })), false);
  assert.equal(R.passaAvancado({ ...base, cartao: true, sinalPago: true }, av({ sinais: ['cartao'] })), true);
});
test('avancado: data e valor, limites inclusivos e invertidos', () => {
  assert.equal(R.passaAvancado(base, av({ dataDe: '2026-11-10', dataAte: '2026-11-10' })), true);
  assert.equal(R.passaAvancado(base, av({ dataDe: '2026-11-20', dataAte: '2026-11-01' })), true);
  assert.equal(R.passaAvancado(base, av({ dataDe: '2026-11-11' })), false);
  assert.equal(R.passaAvancado(base, av({ dataBase: 'conf', dataAte: '2026-11-30' })), false);
  assert.equal(R.passaAvancado(base, av({ valorDe: 300000, valorAte: 200000 })), true);
  assert.equal(R.passaAvancado(base, av({ valorAte: 249999 })), false);
  assert.equal(R.contarAvancados(av({ valorDe: 0, dataDe: '2026-11-01', dataAte: '2026-11-02', fases: ['x'] })), 3);
});
test('lerValor entende o formato brasileiro', () => {
  assert.equal(R.lerValor('250.000'), 250000);
  assert.equal(R.lerValor('R$ 250.000,50'), 250000.5);
  assert.equal(R.lerValor('250000'), 250000);
  assert.equal(R.lerValor(''), null);
  assert.equal(R.lerValor('abc'), null);
});

test('ranking de imobiliaria e por VGV; no empate, quantidade', () => {
  const v = (imob, valor) => ({ imob, emp: 'Village Gaia', tipo: 'comercial', confirmada: false, valor, assinatura: '' });
  const r = R.resumo([v('A', 100), v('A', 100), v('A', 100), v('B', 900), v('C', 150), v('C', 150)]);
  assert.deepEqual(r.imobiliarias.map((x) => x.nome), ['B', 'A', 'C']);
  assert.equal(r.empreendimentos[0].n, 6);
});

/* ---------- marcacoes do comercial: ato nao vinculado e RTC ---------- */
const baseMarcas = () => [aba([
  { op: 1, venda: '2026-11-01', valor: 300000, emp: 'Village Gaia', imob: 'Equipe A' },
  { op: 2, venda: '2026-11-02', valor: 200000, emp: 'Village Park', imob: 'Equipe B' },
  { op: 3, venda: '2026-11-03', valor: 100000, boleto: 'Sim' }
])];
const porOp = (lista) => Object.fromEntries(lista.map((v) => [v.op, v]));

test('ato nao vinculado vale ate o sistema identificar o pagamento', () => {
  const m = { 'OP-1': { ato: '2026-11-30 14:20' }, 'OP-3': { ato: '2026-11-30 14:20' } };
  const v = porOp(R.vendasDoMes(baseMarcas(), '2026-11', null, m));
  assert.equal(v['OP-1'].naoVinculado, true);
  assert.equal(v['OP-1'].atoEm, '2026-11-30 14:20');
  assert.equal(v['OP-2'].naoVinculado, false);
  assert.equal(v['OP-3'].naoVinculado, false); // boleto pago: tag normal
  assert.equal(R.temPendencia(v['OP-1'], 'sinal'), false);
  assert.equal(R.temPendencia(v['OP-2'], 'sinal'), true);
  const comD4 = Object.assign({}, v['OP-1'], { assinatura: 'assinado', fidOk: true });
  assert.equal(R.temPendencia(comD4, 'nenhuma'), true);
});

test('RTC fica na lista e fora de todo o resultado', () => {
  const lista = R.vendasDoMes(baseMarcas(), '2026-11', null, { 'OP-2': { rtc: '2026-11-30 14:22' } });
  assert.equal(lista.length, 3);
  const r = R.resumo(lista);
  assert.equal(r.total.n, 2);
  assert.equal(r.total.vgv, 400000);
  assert.equal(r.rtc.n, 1);
  assert.equal(r.matriz.total.total.n, 2);
  assert.equal(r.pendencias.total, 2);
  assert.equal(r.pendencias.fid, 2);
  assert.ok(!r.empreendimentos.some((e) => e.nome === 'Village Park'));
  assert.ok(!r.imobiliarias.some((e) => e.nome === 'Equipe B'));
});

test('desmarcar devolve a venda ao resultado', () => {
  const lista = R.vendasDoMes(baseMarcas(), '2026-11', null, { 'OP-2': { rtc: 'x', ato: 'x' } });
  R.aplicarMarcas(lista, {});
  assert.equal(R.resumo(lista).total.n, 3);
  assert.ok(lista.every((v) => !v.rtc && !v.naoVinculado));
});

test('filtros da lista com RTC batem com os numeros da pagina', () => {
  const v = porOp(R.vendasDoMes(baseMarcas(), '2026-11', null, { 'OP-2': { rtc: 'x' } }));
  const passa = (op, tipo, conf, pend) => R.passaTipo(v[op], tipo, conf, pend || []);
  assert.equal(passa('OP-2', '', ''), true);            // "Todas" mostra a RTC
  assert.equal(passa('OP-2', 'rtc', ''), true);
  assert.equal(passa('OP-1', 'rtc', ''), false);
  assert.equal(passa('OP-2', 'comercial', ''), false);
  assert.equal(passa('OP-2', '', 'sem'), false);
  assert.equal(passa('OP-2', '', '', ['fid']), false);
  assert.equal(passa('OP-1', 'comercial', 'sem', ['fid']), true);
  assert.equal(passa('OP-1', 'facilitada', ''), false);
});

test('filtro avancado de sinal separa o nao vinculado do pendente', () => {
  const v = porOp(R.vendasDoMes(baseMarcas(), '2026-11', null, { 'OP-1': { ato: 'x' } }));
  const a = (q) => Object.assign(R.avancadoVazio(), { sinais: [q] });
  assert.equal(R.passaAvancado(v['OP-1'], a('pendente')), false);
  assert.equal(R.passaAvancado(v['OP-1'], a('naoVinculado')), true);
  assert.equal(R.passaAvancado(v['OP-2'], a('pendente')), true);
});

test('varios meses juntam as marcacoes; sem elas em algum mes ficam desconhecidas', () => {
  const r = (marcas) => ({ abas: baseMarcas(), meses: [], atualizadoEm: '', marcas });
  assert.deepEqual(R.juntarRespostas([r({ 'OP-1': { rtc: 'a' } }), r({ 'OP-2': { ato: 'b' } })], '2026-10+2026-11').marcas,
    { 'OP-1': { rtc: 'a' }, 'OP-2': { ato: 'b' } });
  assert.equal(R.juntarRespostas([r({}), r(undefined)], '2026-10+2026-11').marcas, null);
});

test('le a data do primeiro envio a secretaria', () => {
  assert.equal(R.lerLinha(['Data 1º envio secretaria'], ['23/11/2026']).secretaria, '2026-11-23');
});

test('gerente regional vem da planilha e a aba 2.0 completa o que faltar', () => {
  const cab = [...CAB, 'Gerente regional'];
  const com = (p, g) => ({ cabecalho: cab, linhas: [[...linha(p), g]] });
  const venda = { op: 1, venda: '2026-11-01' };
  assert.equal(R.cruzar([com(venda, ' ANA LIMA ')])[0].gerente, 'ANA LIMA');
  assert.equal(R.cruzar([com(venda, ''), com(venda, 'ANA LIMA')])[0].gerente, 'ANA LIMA');
  assert.equal(R.cruzar([aba([venda])])[0].gerente, '');
});
test('avancado: gerente regional, com varios e sem gerente', () => {
  const ana = { ...base, gerente: 'ANA' };
  const sem = { ...base, gerente: '' };
  assert.equal(R.passaAvancado(ana, av({ gerentes: ['ANA', 'BIA'] })), true);
  assert.equal(R.passaAvancado(ana, av({ gerentes: ['BIA'] })), false);
  assert.equal(R.passaAvancado(sem, av({ gerentes: [R.SEM] })), true);
  assert.equal(R.contarAvancados(av({ gerentes: ['ANA'] })), 1);
});
test('ranking de corretor e por VGV, com a equipe em que mais vendeu', () => {
  const v = (corretor, imob, valor, rtc) => ({ corretor, imob, valor, rtc: !!rtc, emp: 'Village Gaia', tipo: 'comercial', confirmada: true, assinatura: '' });
  const r = R.resumo([
    v('ANA', 'Equipe A', 100), v('ANA', 'Equipe B', 100), v('ANA', 'Equipe B', 100),
    v('BIA', 'Equipe A', 900), v('', 'Equipe A', 50), v('CAIO', 'Equipe A', 5000, true)
  ]);
  assert.deepEqual(r.corretores.map((x) => x.nome), ['BIA', 'ANA', '(sem corretor)']);
  assert.equal(r.corretores[1].equipe, 'Equipe B');
  assert.equal(r.corretores[1].outrasEquipes, 1);
  assert.equal(r.corretores[1].n, 3);
  assert.equal(r.corretores[0].outrasEquipes, 0);
});

test('diretor de vendas so conta vendas da house, nao do Canal Imob', () => {
  const base2 = { ...base, diretor: 'CARLA' };
  const g = R.resumo([
    { ...base2, canal: 'house' }, { ...base2, canal: 'house' },
    { ...base2, canal: 'canal' }, { ...base2, canal: '' }
  ]).diretores;
  assert.equal(g.length, 1);
  assert.equal(g[0].nome, 'CARLA');
  assert.equal(g[0].n, 2);
});

test('diretor de vendas vem da planilha, a aba 2.0 completa e entra no ranking', () => {
  const cab = [...CAB, 'Diretor de vendas'];
  const venda = linha({ 'Venda Comercial?': 1 });
  const com = (l, d) => ({ cabecalho: cab, linhas: [[...l, d]] });
  assert.equal(R.cruzar([com(venda, ' CARLA SOUZA ')])[0].diretor, 'CARLA SOUZA');
  assert.equal(R.cruzar([com(venda, ''), com(venda, 'CARLA SOUZA')])[0].diretor, 'CARLA SOUZA');
  assert.equal(R.cruzar([aba([venda])])[0].diretor, '');
  const g = R.resumo([{ ...base, canal: 'house', diretor: 'CARLA' }, { ...base, canal: 'house', diretor: '' }]).diretores;
  assert.deepEqual(g.map((x) => x.nome).sort(), ['(sem diretor)', 'CARLA']);
});

test('regional comercial: regional do empreendimento + marca', () => {
  assert.equal(R.regionalDe('SP CAPITAL', 'Riva'), 'SPC-Riva');
  assert.equal(R.regionalDe('SP INTERIOR', 'Direcional'), 'SPI-Direcional');
  assert.equal(R.regionalDe('RJ', 'Riva'), 'RJ-Riva');
  assert.equal(R.regionalDe('MG', 'Riva'), '');
  assert.equal(R.regionalDe('RJ', ''), '');
  assert.deepEqual(R.REGIONAIS.map((r) => r.rotulo), ['SPC Direcional', 'SPC Riva', 'SPI Direcional', 'SPI Riva', 'RJ Direcional', 'RJ Riva']);
  assert.deepEqual(R.REGIOES.map((r) => r.titulo), ['SP Capital', 'SP Interior', 'Rio de Janeiro']);
});

test('lerLinha traz regional, regiao e cidade do cadastro', () => {
  const v = R.lerLinha(CAB, linha({ op: 1, venda: '2026-11-01', emp: 'Viva Vida Recanto', regional: 'RJ', marca: 'Riva', cidade: 'DUQUE DE CAXIAS' }));
  assert.equal(v.regional, 'RJ-Riva');
  assert.equal(v.regiao, 'RJ');
  assert.equal(v.cidade, 'Duque de Caxias');
  const sem = R.lerLinha(CAB, linha({ op: 2, venda: '2026-11-01', emp: 'Sem', regional: '', marca: '', cidade: '' }));
  assert.equal(sem.regional, '');
  assert.equal(sem.regiao, '');
  assert.equal(sem.cidade, 'Outras');
});

test('filtro de regionais: vazio = tudo, varias = soma, sem regional so aparece em tudo', () => {
  const v = [{ regional: 'SPC-Riva', emp: 'a', cidade: 'São Paulo', canal: 'house' },
    { regional: 'RJ-Direcional', emp: 'b', cidade: 'Rio de Janeiro', canal: 'house' },
    { regional: '', emp: 'c', cidade: 'Outras', canal: 'house' }];
  const g = (regionais) => ({ emps: [], cidades: [], canal: '', regionais });
  assert.equal(R.filtrarGeral(v, g([])).length, 3);
  assert.deepEqual(R.filtrarGeral(v, g(['SPC-Riva', 'RJ-Direcional'])).map((x) => x.emp), ['a', 'b']);
});

test('ajustarGeral desmarca cidade e empreendimento fora das regionais', () => {
  const v = [{ regional: 'SPC-Riva', emp: 'a', cidade: 'São Paulo' }, { regional: 'RJ-Riva', emp: 'b', cidade: 'Rio de Janeiro' }];
  const g = R.ajustarGeral({ emps: ['a', 'b'], cidades: ['São Paulo', 'Rio de Janeiro'], canal: '', regionais: ['RJ-Riva'] }, v);
  assert.deepEqual(g.emps, ['b']);
  assert.deepEqual(g.cidades, ['Rio de Janeiro']);
  const todas = R.ajustarGeral({ emps: ['a'], cidades: ['São Paulo'], canal: '', regionais: [] }, v);
  assert.deepEqual(todas.emps, ['a']);
});

test('ultimos 30 dias: conta hoje, e sabe quais meses buscar', () => {
  assert.equal(R.ultimosDias('2026-12-21', 30), '2026-11-22..2026-12-21');
  assert.equal(R.ultimosDias('2027-01-01', 30), '2026-12-03..2027-01-01');
  assert.equal(R.tipoPeriodo('2026-11-22..2026-12-21'), 'dias');
  assert.deepEqual(R.mesesDoPeriodo('2026-11-22..2026-12-21'), ['2026-11', '2026-12']);
  assert.deepEqual(R.mesesDoPeriodo('2026-12-03..2027-01-01'), ['2026-12', '2027-01']);
  /* fevereiro curto: a janela toca tres meses */
  assert.deepEqual(R.mesesDoPeriodo(R.ultimosDias('2026-03-01', 30)), ['2026-01', '2026-02', '2026-03']);
  assert.deepEqual(R.mesesDoPeriodo(R.ultimosDias('2026-12-31', 30)), ['2026-12']);
  assert.deepEqual(R.mesesDoPeriodo('2026-09+2026-11'), ['2026-09', '2026-11']);
});

test('ultimos 30 dias: filtra pela data que conta, com as pontas dentro', () => {
  const abas = [aba([
    { op: 1, venda: '2026-11-21' },
    { op: 2, venda: '2026-11-22' },
    { op: 3, venda: '2026-12-21' },
    { op: 4, venda: '2026-10-01', conf: '2026-12-01', com: false, fac: true },
    { op: 5, venda: '2026-12-01', conf: '2026-11-10', com: false, fac: true },
    { op: 6, venda: '2026-12-22' }
  ])];
  assert.deepEqual(R.vendasDoMes(abas, '2026-11-22..2026-12-21').map((v) => v.op).sort(), ['OP-2', 'OP-3', 'OP-4']);
  assert.equal(R.noPeriodo('2026-11', '2026-11-22..2026-12-21'), true);
  assert.equal(R.noPeriodo('2026-10', '2026-11-22..2026-12-21'), false);
  assert.equal(R.noPeriodo('', '2026-11-22..2026-12-21'), false);
});
