const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../assets/financiamento.js');
const MOTOR = require('../assets/motor-caixa.js');

const HOJE = new Date(2026, 10, 7);
const RESP = { ...F.RESP_PADRAO, renda: 2800, nascimento: new Date(1993, 2, 14), fatorSocial: true };
const GAIA = { cidade: 'Ribeirão Preto', avaliacao: 220000, venda: 0, ato: 0, empId: 'gaia', empNome: 'Village Gaia', unidade: 'BL02-0305', unidadeRotulo: 'Bloco 2 · Apto 305' };

test('simular: caso de referência do canvas', () => {
  const s = F.simular(RESP, GAIA, HOJE);
  assert.equal(s.erro, null);
  assert.equal(s.r.faixa, 'Faixa 1');
  assert.equal(s.r.valorFinanciamento, 167397.73);
  assert.equal(s.r.subsidio, 13209);
  assert.equal(s.entrada, 39393.27);
  assert.equal(s.segPadrao, '15');
  assert.equal(s.parcelaMax, 840);
  assert.equal(s.limitado, false);
});

test('simular: teto venda − subsídio − ato limita e refaz a parcela', () => {
  const s = F.simular(RESP, { ...GAIA, venda: 175000, ato: 2500 }, HOJE);
  assert.equal(s.limitado, true);
  assert.equal(s.capacidade, 167397.73);
  assert.equal(s.r.valorFinanciamento, 159291);
  assert.equal(s.r.seguradoras.find((x) => x.codigo === '15').primeira, 800.76);
  assert.equal(s.entrada, 47500);   /* avaliação 220.000 − financiamento − subsídio */
});

test('simular: trava da Faixa 3 em R$ 400 mil', () => {
  const s = F.simular({ ...RESP, renda: 6000, fatorSocial: false }, { ...GAIA, avaliacao: 410000, venda: 395000 }, HOJE);
  assert.equal(s.trava, true);
  assert.equal(s.r.faixa, 'Faixa 3');
  assert.equal(s.r.jurosNominal, 7.66);
});

test('simular: SBPE sem subsídio e comprometimento 25% no PRICE', () => {
  const s = F.simular({ ...RESP, renda: 15000, fatorSocial: true }, { ...GAIA, avaliacao: 500000 }, HOJE);
  assert.equal(s.r.faixa, 'SBPE');
  assert.equal(s.r.subsidio, 0);
  assert.equal(s.parcelaMax, 3750);
  assert.equal(s.segPadrao, '16');
});

test('simular: erros do motor viram mensagem em português', () => {
  const idade = F.simular({ ...RESP, nascimento: new Date(1950, 0, 1) }, GAIA, HOJE);
  assert.equal(idade.erro, 'Idade acima de 70 anos e 6 meses');
  assert.match(idade.mensagem, /70 anos e 6 meses/);
  const fora = F.simular({ ...RESP, renda: 12000 }, { ...GAIA, avaliacao: 650000 }, HOJE);
  assert.equal(fora.erro, 'Fora do enquadramento MCMV');
  assert.ok(fora.mensagem.length > 20);
});

test('fator social e subsídio anterior só valem quando a renda permite subsídio', () => {
  assert.equal(F.mostraPerguntasSubsidio(2800, false), true);
  assert.equal(F.mostraPerguntasSubsidio(4000.01, false), false);
  assert.equal(F.mostraPerguntasSubsidio(2800, true), false);
  const s = F.simular({ ...RESP, renda: 6000, fatorSocial: true }, GAIA, HOJE);
  assert.equal(s.motorIn.fatorSocial, false);
});

test('valoresCopia usa a seguradora escolhida', () => {
  const s = F.simular(RESP, GAIA, HOJE);
  assert.deepEqual(F.valoresCopia(s, '15', 2800), { renda: 2800, financiado: 167397.73, subsidio: 13209, parcFin: 840 });
  assert.equal(F.valoresCopia(s, '14', 2800).parcFin, 825.92);
});

test('comparar devolve PRICE e SAC', () => {
  const c = F.comparar(RESP, GAIA, HOJE);
  assert.equal(c.PRICE.r.valorFinanciamento, 167397.73);
  assert.equal(c.SAC.r.valorFinanciamento, 129877.57);
});

test('lerData e validar', () => {
  assert.equal(F.lerData('31/02/1990'), null);
  assert.equal(F.lerData('14/03/1993').getFullYear(), 1993);
  const campos = (resp, im) => F.validar(resp, im, HOJE).map((x) => x.campo);
  assert.deepEqual(campos(RESP, GAIA), []);
  assert.deepEqual(campos({ ...RESP, renda: 0 }, GAIA), ['renda']);
  assert.deepEqual(campos({ ...RESP, nascimento: null }, GAIA), ['nascimento']);
  assert.deepEqual(campos({ ...RESP, nascimento: new Date(2027, 0, 1) }, GAIA), ['nascimento']);
  assert.deepEqual(campos({ ...RESP, nascimento: new Date(2010, 0, 1) }, GAIA), ['nascimento']);
  assert.deepEqual(campos(RESP, { ...GAIA, avaliacao: 0 }), ['valor']);
  assert.deepEqual(campos(RESP, { ...GAIA, cidade: 'Belo Horizonte' }), ['cidade']);
});

test('serieAnual e brl', () => {
  const s = F.simular(RESP, GAIA, HOJE);
  const serie = F.serieAnual(MOTOR.cronograma(s.motorIn, s.r, '15'));
  assert.equal(serie.length, 8);
  assert.ok(Math.abs(serie[0] - 840) <= 0.05);
  assert.equal(F.brl(167397.73), 'R$ 167.397,73');
});

test('respostas vão e voltam pela URL', () => {
  const resp = { ...RESP, sistema: 'SAC', prazo: 360, financiarAte: 150000 };
  const back = F.decodificaRespostas(F.codificaRespostas(resp, '4'));
  assert.equal(back.seg, '4');
  assert.equal(back.resp.nascimento.getTime(), resp.nascimento.getTime());
  for (const k of ['fgts', 'possuiImovel', 'fatorSocial', 'subsidioAnterior', 'sistema', 'prazo', 'financiarAte']) assert.equal(back.resp[k], resp[k], k);
  assert.match(F.codificaRespostas(resp, '4'), /^[A-Za-z0-9_.~-]+$/);
  assert.equal(F.decodificaRespostas('lixo'), null);
  assert.equal(F.decodificaRespostas(''), null);
});

test('destinos: Black Friday só em Ribeirão Preto com a campanha ativa', () => {
  assert.equal(F.CAMPANHA_BF.ativa, false, 'campanha encerrada em dezembro/2026');
  assert.deepEqual(F.destinos(GAIA), ['normal']);
  const salvo = F.CAMPANHA_BF.ativa; F.CAMPANHA_BF.ativa = true;
  assert.deepEqual(F.destinos(GAIA), ['normal', 'blackfriday']);
  assert.deepEqual(F.destinos({ ...GAIA, cidade: 'Campinas' }), ['normal']);
  F.CAMPANHA_BF.ativa = salvo;
});

test('urlAssociativo com e sem unidade', () => {
  const s = F.simular(RESP, { ...GAIA, venda: 230000 }, HOJE);
  const u = new URL('http://x/' + F.urlAssociativo('normal', { ...GAIA, venda: 230000 }, RESP, s, '15', HOJE));
  assert.equal(u.pathname, '/simulador-associativo.html');
  const q = u.searchParams;
  assert.equal(q.get('emp'), 'gaia'); assert.equal(q.get('unidade'), 'BL02-0305');
  assert.equal(q.get('renda'), '2800'); assert.equal(q.get('idade'), '33'); assert.equal(q.get('valor'), '230000');
  assert.equal(q.get('fin'), String(s.r.valorFinanciamento)); assert.equal(q.get('sub'), '13209'); assert.equal(q.get('parcFin'), '840');
  assert.equal(q.get('origem'), 'financiamento'); assert.ok(F.decodificaRespostas(q.get('fz')));
  const semUn = new URL('http://x/' + F.urlAssociativo('blackfriday', { ...GAIA, empId: null, unidade: '' }, RESP, F.simular(RESP, GAIA, HOJE), '15', HOJE));
  assert.equal(semUn.pathname, '/simulador-associativo-blackfriday.html');
  assert.equal(semUn.searchParams.has('emp'), false);
  assert.equal(semUn.searchParams.has('valor'), false);
  assert.equal(semUn.searchParams.get('fin'), '167397.73');
});

test('dadosPdf: nome do arquivo, seguradora escolhida e SBPE sem subsídio', () => {
  const comp = F.comparar(RESP, GAIA, HOJE);
  const p = F.dadosPdf({ comp, sistema: 'PRICE', imovel: GAIA, resp: RESP, seg: '15', pessoas: { cliente: 'Ana Souza', corretor: '' }, hoje: HOJE });
  assert.equal(p.arquivo, 'financiamento-ana-souza-2026-11-07.pdf');
  assert.equal(p.emissao, '07/11/2026');
  assert.equal(p.principal.financiado, 'R$ 167.397,73');
  assert.equal(p.seguradoras.filter((s) => s.escolhida).length, 1);
  assert.equal(p.seguradoras.find((s) => s.escolhida).primeira, 'R$ 840,00');
  assert.equal(p.serie.PRICE.length, 8);
  assert.match(p.aviso, /Não é aprovação de crédito/);
  const semNome = F.dadosPdf({ comp, sistema: 'PRICE', imovel: GAIA, resp: RESP, seg: '15', pessoas: { cliente: '', corretor: '' }, hoje: HOJE });
  assert.equal(semNome.arquivo, 'financiamento-village-gaia-2026-11-07.pdf');
  const sb = F.comparar({ ...RESP, renda: 15000 }, { ...GAIA, avaliacao: 500000 }, HOJE);
  const ps = F.dadosPdf({ comp: sb, sistema: 'PRICE', imovel: GAIA, resp: { ...RESP, renda: 15000 }, seg: '16', pessoas: { cliente: '', corretor: '' }, hoje: HOJE });
  assert.equal(ps.principal.subsidio, null);
  assert.ok(ps.condicoes.some(([k, v]) => k === 'Parcela máxima' && v === '25% da renda'));
});

test('simular: venda que não deixa nada para financiar vira aviso, não financia a capacidade', () => {
  const s = F.simular(RESP, { ...GAIA, venda: 5000, ato: 0 }, HOJE);
  assert.ok(s.erro);
  assert.match(s.mensagem, /nada para financiar/);
});

test('mascaraMoeda: entra pelos centavos, separa milhares e limpa quando zera', () => {
  assert.equal(F.mascaraMoeda('1'), '0,01');
  assert.equal(F.mascaraMoeda('123'), '1,23');
  assert.equal(F.mascaraMoeda('1000000'), '10.000,00');
  assert.equal(F.mascaraMoeda('10.000,005'), '100.000,05');
  assert.equal(F.mascaraMoeda('abc'), '');
  assert.equal(F.mascaraMoeda('0,00'), '');
  assert.equal(F.mascaraMoeda('99999999999999'), '999.999.999,99');
});

test('seguradorasOrdenadas: maior 1ª parcela primeiro, sem mexer na lista original', () => {
  const lista = [{ codigo: '14', primeira: 2967.36 }, { codigo: '15', primeira: 3000 }, { codigo: '4', primeira: 2982.82 }];
  assert.deepEqual(F.seguradorasOrdenadas(lista).map((s) => s.codigo), ['15', '4', '14']);
  assert.deepEqual(lista.map((s) => s.codigo), ['14', '15', '4']);
});

test('entrada é calculada sobre a avaliação, como no simulador da CAIXA, mesmo com valor de venda', () => {
  const im = { ...GAIA, avaliacao: 366000, venda: 312800, ato: 1000 };
  const s = F.simular({ ...RESP, renda: 10000, fatorSocial: false }, im, HOJE);
  assert.ok(!s.erro);
  assert.equal(s.entrada, Math.round((366000 - s.r.valorFinanciamento - s.r.subsidio) * 100) / 100);
});
