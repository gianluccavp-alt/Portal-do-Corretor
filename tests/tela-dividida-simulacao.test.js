const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const S = require('../assets/tela-dividida-simulacao.js');
const F = require('../assets/financiamento.js');

const V = { renda: 10500, financiado: 344800, subsidio: 0, parcFin: 3084.58, valor: 416000, fgts: 5000, ato: 2500, s1: 2000, s2: 0, s3: 0, a1: 0, a2: 0, a3: 0 };
const soma = (l) => Math.round(l.reduce((t, p) => t + p[1], 0) * 100) / 100;

test('origem do financiamento: simulado, desatualizado ou digitado', () => {
  const simu = { chave: 'A', valores: { renda: 10500, financiado: 344800, subsidio: 0, parcFin: 3084.58 } };
  assert.equal(S.origem(null, V, 'A'), 'digitado');
  assert.equal(S.origem(simu, V, 'A'), 'ok');
  assert.equal(S.origem(simu, V, 'B'), 'velha');
  assert.equal(S.origem(simu, { ...V, renda: 9000 }, 'A'), 'velha');
  assert.equal(S.origem(simu, { ...V, parcFin: 3000 }, 'A'), 'digitado');
});
test('como o valor e pago fecha no total e esconde o que e zero', () => {
  const as = S.partesAssoc(V, { saldoMensais: 61700 });
  assert.equal(soma(as), 416000);
  assert.deepEqual(as.map((p) => p[0]), ['Financiamento CAIXA', 'Pro Soluto', 'Ato e sinais', 'FGTS']);
  const tb = S.partesTabela({ entrada: 42353.53, somaInterm: 0, qtd: 3, mensal: 42353.536667, saldoPos: 254121.21 });
  assert.equal(soma(tb), 423535.35);
  assert.deepEqual(tb.map((p) => p[0]), ['Entrada', 'Mensais', 'Saldo pós-obra']);
});
test('a soma das parcelas so aparece quando explica o comprometimento do motor', () => {
  const c = { linear: { parcela: 1277.99 }, crLinear: (3084.58 + 1277.99) / 10500 };
  assert.match(S.contaRenda(V, c, false), /= 4\.362,57 por mês/);
  assert.equal(S.contaRenda(V, { ...c, crLinear: 0.5 }, false), '');
  assert.equal(S.contaRenda({ ...V, parcFin: 0 }, c, false), '');
});
test('tudo que o popup usa do motor da CAIXA esta exposto', () => {
  ['simular', 'seguradoraDe', 'programa', 'idadeAnos'].forEach((f) => assert.equal(typeof F[f], 'function', f));
});
test('Concluir: Baixar PDF branco antes, Ver simulação em destaque por ultimo', () => {
  const js = ler('assets/tela-dividida.js'), html = ler('empreendimento.html');
  assert.match(js, /class="td-ghost" data-a="pdf">[^\n]*class="td-prim" data-a="simulacao">/);
  assert.doesNotMatch(js, /Ver parcelas/);
  assert.ok(html.indexOf('tela-dividida-simulacao.js') < html.indexOf('assets/tela-dividida.js'));
});
test('popup cabe na janela: aperta, reduz ate 75% e refaz ao redimensionar', () => {
  const js = ler('assets/tela-dividida.js');
  assert.match(js, /classList\.add\('ap'\)[\s\S]{0,120}z > 75/);
  assert.match(js, /addEventListener\('resize', ajustaSimulacao\)/);
  assert.match(ler('assets/tela-dividida.css'), /\.td-veu\.ap\{/);
});
test('cartao da unidade mostra o valor da simulacao e guarda o preco original quando ele mudou', () => {
  const esc = (t) => String(t == null ? '' : t), brl = require('../assets/tela-dividida-regras.js').brl;
  const x = { as: true, V: { ...V, cliente: '', corretor: '', dataVenda: '2026-12-29', fluxoTipo: 'linear' }, U: { andar: 13, f: 2, area: 50 }, UD: { vAssoc: 416000, vTabela: 420202.02, hideSol: true },
    r: { c: { e: {}, saldoMensais: 1, fluxo: [], nPre: 0, nPos: 1, prazo: 84, linear: {}, escalonado: { faixas: [] }, pol: { id: 'prata', nome: 'Prata' } },
      veredito: { limPS: 1, limCRPS: 1, limCR: 1, limPz: 1, itens: ['ps', 'crps', 'cr', 'pz'].map((id) => ({ id, valor: '', limite: '', st: 'Aprovado' })) } },
    selo: { tom: 'ok', txt: '' }, aba: 'sim', emp: { nome: '', telaDividida: {} }, codigo: 'BL01-1302', selos: '', compor: () => [], vu: brl, sv: () => '', esc };
  const cartao = (v) => { x.V.valor = v; const h = S.corpo(x); return [h.match(/td-as-v">([^<]+)/)[1], h.includes('<dt>Associativo / Investidor</dt><dd>R$ 416.000,00')]; };
  assert.deepEqual(cartao(416000), ['R$ 416.000,00', false]);
  assert.deepEqual(cartao(386900), ['R$ 386.900,00', true]);
});
test('observacoes so com linhas em branco nao abrem cartao', () => {
  assert.deepEqual(['', undefined, '<p><br></p><p>&nbsp;</p>', '<p>Oi</p>', '<p><img src="a"></p>'].map(S.temObs), [false, false, false, true, true]);
});
test('Simulação | Parcelas usa o menu liquido da pagina e desliga ao fechar', () => {
  const js = ler('assets/tela-dividida.js');
  assert.match(js, /n\.solta = window\.EmpEfeitos\.menuLiquido\(n\.querySelector\('\.vs-abas'\)\)/);
  assert.match(js, /if \(n\.solta\) n\.solta\(\)/);
  assert.match(ler('assets/empreendimento-efeitos.js'), /removeEventListener\('pointermove', mover\)/);
});
