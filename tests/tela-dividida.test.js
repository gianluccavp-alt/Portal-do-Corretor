const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const R = require('../assets/tela-dividida-regras.js');
const base = { etapa: 6, visto: 7, anuais: false, prova: false, falta: '', v: { fgts: 0, financiado: 1 }, politica: 'Ouro', prazoMax: 84 };

test('unidade preenche valor do imovel, descontos, tabela direta e metragem', () => {
  assert.deepEqual(R.valoresDaUnidade({ valorFinal: 412553.19, area: 50 }, 353794.15, 378547.34),
    { valor: 353794.15, desc: 58759.04, tvalor: 378547.34, metragem: 50 });
});
test('valor do imovel + descontos fecha sempre no Valor Final Com Kit', () => {
  assert.deepEqual(R.ligaDesconto(412553.19, 'valor', 350000), { valor: 350000, desc: 62553.19 });
  assert.deepEqual(R.ligaDesconto(412553.19, 'desc', 60000), { desc: 60000, valor: 352553.19 });
});
test('resultado so aparece depois de renda, financiamento e entrada', () => {
  const v = { renda: 0, financiado: 0, ato: 0, s1: 0, s2: 0, s3: 0 };
  assert.equal(R.pendencia('assoc', v, 1), 'Informe a renda');
  assert.equal(R.pendencia('assoc', { ...v, renda: 1 }, 2), 'Informe o financiamento');
  assert.equal(R.pendencia('assoc', { ...v, renda: 1, financiado: 1 }, 6), 'Informe a entrada');
  assert.equal(R.pendencia('assoc', { ...v, renda: 1, financiado: 1, ato: 1 }, 6), '');
});
test('comite aparece como Reprovado / Comite em amarelo', () => {
  assert.deepEqual(R.selo('Comitê', 'Ouro'), { tom: 'com', txt: 'Reprovado / Comitê na política Ouro' });
  assert.equal(R.selo('Reprovado', 'Aço').tom, 'nao');
  assert.equal(R.selo('Aprovado', '').txt, 'Aprovado');
});
test('alertas do simulador viram avisos curtos, com a etapa e o campo certos', () => {
  const a = R.avisoAssoc({ n: 'err', c: 'entrada', t: '<b>Sinal 2 maior que Sinal 1</b> os sinais...' }, base);
  assert.deepEqual([a.et, a.campo, a.tit], [6, 's2', 'Sinal 2 maior que Sinal 1']);
  assert.equal(R.avisoAssoc({ n: 'ok', t: '<b>Tudo certo</b>' }, base), null);
});
test('datas: mascara, leitura e 1o vencimento sugerido', () => {
  assert.equal(R.mascaraData('26122026'), '26/12/2026');
  assert.equal(R.lerDataBr('31/02/2027'), '');
  assert.equal(R.venc1Sugerido('2026-12-26'), '2027-01-10');
});
test('todos os empreendimentos com unidades, com os motores dos simuladores atuais', () => {
  const vm = require('node:vm'), c = {}; c.window = c; c.document = {}; vm.createContext(c);
  vm.runInContext(ler('assets/config.js'), c); vm.runInContext(ler('assets/simuladores.js').match(/window\.SIM_EMPS = \[[\s\S]*?\n\];/)[0], c);
  const tabela = ler('simulador-tabela-direta.html');
  c.CITIES.forEach((cid) => cid.empreendimentos.forEach((e) => {
    if (e.vendido || e.comingSoon) return assert.equal(e.telaDividida, undefined, e.id);
    const s = c.SIM_EMPS.find((x) => x.id === e.telaDividida.simId);
    assert.deepEqual([s.sheetName, s.cidade], [e.sheetName, cid.name], e.id);
    assert.equal(e.telaDividida.cidade, cid.name);
    assert.equal(!!e.telaDividida.semFinanciamento, !!s.semFinanciamento, e.id);
    assert.equal(!!s.semFinanciamento, /^conquista-(horizonte|macauba)$/.test(e.id), e.id);
    assert.equal(e.telaDividida.tabela === true, new RegExp("id:'" + s.id + "'").test(tabela), e.id);
  }));
  const js = ler('assets/tela-dividida.js');
  assert.match(js, /min-width:1280px/);
  assert.match(js, /S\.bonusAdim = 0; S\.bonusCamp = 0; S\.descontosInfo = V\.desc/);
  ['calc', 'validar', 'politica', 'ajustaVenc1PorSinais'].forEach((f) => assert.match(ler('simulador-associativo.html'), new RegExp('function ' + f + '\\(')));
  ['calc', 'validar', 'vereditoDe', 'linhas', 'calcFinanciamento'].forEach((f) => assert.match(ler('simulador-tabela-direta.html'), new RegExp('function ' + f + '\\(')));
});
test('valor invalido nunca aparece como Aprovado', () => {
  const acima = R.avisoAssoc({ n: 'warn', c: 'anual', t: '<b>Anual 1 acima do permitido.</b> &mdash; máximo R$ 4.500,00 (metade da renda).' }, { ...base, anuais: true });
  assert.deepEqual([acima.n, acima.campo, acima.tag], ['err', 'a1', 'Acima do limite']);
  assert.deepEqual(R.seloFinal('', 'Aprovado', 'Ouro', [acima]), { tom: 'nao', txt: 'Anual 1 acima do permitido' });
  assert.equal(R.seloFinal('', 'Comitê', 'Ouro', [acima]).tom, 'com');
  assert.equal(R.seloFinal('', 'Aprovado', 'Ouro', []).tom, 'ok');
  assert.equal(R.seloFinal('Informe a renda', 'Aprovado', 'Ouro', [acima]).tom, 'pen');
  assert.equal(R.seloFinal('', 'Aprovado', 'Ouro', [{ id: 'sd1', tit: 'Sinal 1 sem data' }]).tom, 'pen');
});
test('entrada acima do saldo marca o maior valor preenchido', () => {
  const v = { ...base.v, s1: 1000, s2: 0, s3: 0, a1: 9000, a2: 0, a3: 0 };
  const a = R.avisoAssoc({ n: 'err', c: 'entrada', t: '<b>Sinais e anuais acima do pré-saldo.</b> Sobram R$ 3.000,00 negativos' }, { ...base, v });
  assert.deepEqual([a.campo, a.anu], ['a1', true]);
});
test('tela dividida: popup da lista original, sem unidade padrao e sem regra solta de rolagem', () => {
  const js = ler('assets/tela-dividida.js'), css = ler('assets/tela-dividida.css');
  assert.doesNotMatch(ler('empreendimento.html'), /TelaDividida\.popup/);
  assert.doesNotMatch(js, /lista\[0\]/);
  assert.doesNotMatch(css, /td-ancorado/);
  assert.match(css, /\.ql-container\.ql-snow\{height:auto/);
});
test('recursos acima do valor: o erro cai no campo que passou', () => {
  const a = { n: 'err', c: 'valor', t: '<b>Recursos acima do valor do imóvel.</b> Banco, subsídio, FGTS, bônus e ato somam R$ 380.000,00, mais que os R$ 373.841,95 da venda.' };
  const c = v => { const r = R.avisoAssoc(a, { ...base, v }); return [r.campo, r.et]; };
  assert.deepEqual(c({ ato: 60000, fgts: 0, financiado: 320000 }), ['ato', 6]);
  assert.deepEqual(c({ ato: 1000, fgts: 0, financiado: 379000 }), ['financiado', 2]);
});
test('popup do financiamento: o botao dos simuladores atuais usa o icone de fora do popup', () => {
  const js = ler('assets/financiamento-popup.js'), fora = js.slice(js.indexOf('function desenhaBotao'));
  assert.doesNotMatch(fora, /\bICONE\(/);
});
test('unidade e reconhecida por torre, andar, final e numero, nao so pelo codigo', () => {
  const js = ler('assets/tela-dividida.js');
  assert.match(js, /function chave\(u\)/);
  assert.doesNotMatch(js, /identificador === U\.identificador/);
});
test('Enter avanca com a politica ou a divisao ja marcada', () => {
  const linha = ler('assets/tela-dividida.js').split('\n').find(l => /'keydown'/.test(l) && /'Enter'/.test(l) && /PASSOS/.test(l));
  assert.match(linha, /\.td-pols \[aria-pressed="true"\]/);
  assert.match(linha, /\.td-div \[aria-pressed="true"\]/);
});
test('olho esconde os valores da unidade na lista e nos detalhes, e o premio', () => {
  const js = ler('assets/tela-dividida.js'), css = ler('assets/tela-dividida.css');
  const trecho = js.slice(js.indexOf('function linhaUnidade'), js.indexOf('RESULTADO'));
  assert.doesNotMatch(trecho, /\bbrl\(/);
  assert.match(css, /\.td-oculto \.v-real\{display:none\}/);
  assert.match(css, /\.td-oculto \.td-det \.td-seg/);
  assert.match(js, /recolhido: false/);
});
test('foco dos campos na propria borda e Tabela direta travada em Campinas', () => {
  const css = ler('assets/tela-dividida.css'), js = ler('assets/tela-dividida.js');
  assert.match(css, /\.td-c input:focus,\.td-int :is\(input,select\):focus\{outline:none;/);
  assert.equal((ler('assets/config.js').match(/tabela: 'breve'/g) || []).length, 3);
  assert.match(js, /data-a="breve"/);
});
test('avaliacao bancaria editavel no popup e lembrada ao reabrir', () => {
  const pop = ler('assets/financiamento-popup.js'), js = ler('assets/tela-dividida.js');
  assert.match(pop, /class="fz-aval">[\s\S]{0,500}id="fz-valor" data-campo="valor"/);
  assert.match(pop, /data-acao="aval-un"/);
  assert.match(js, /if \(simu\.chave === chave\(U\)\) o\.avaliacao = simu\.registro\.imovel\.avaliacao/);
});
test('Entrada da tabela direta em branco nao nasce em vermelho', () => {
  assert.match(ler('assets/tela-dividida.js'), /emBranco = F\.sim === 'tabela' && F\.visto\.tabela <= 4 && [\s\S]{0,300}!\(emBranco && x\.et === 4\)/);
});
