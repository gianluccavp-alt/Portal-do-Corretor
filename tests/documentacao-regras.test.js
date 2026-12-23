const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/documentacao-regras.js');
const itens = (m, p, c = 'solt', fgts = false) => R.listarItens({ modalidade: m, compradores: [{ perfil: p, civil: c, fgts }] });
const ch = (l, k) => l.find(i => i.chave === k);
test('base pessoal e renda da Tabela Direta assalariado', () => {
  const l = itens('direta', 'assal');
  assert.deepEqual(l.map(i => i.chave), ['id', 'civil', 'resid', 'ren1', 'ren2']);
  assert.equal(ch(l, 'ren1').quantidade, 2);
  assert.deepEqual(ch(l, 'ren1').tipos, ['holerite']);
  assert.deepEqual(ch(l, 'ren2').tipos, ['ctps', 'extrato', 'ir', 'fgts']);
});
test('identificacao aceita Carteira Profissional', () => { assert.ok(ch(itens('direta', 'serv'), 'id').tipos.includes('ctps')); });
test('residencia 90 dias; certidao pede confirmacao', () => { const l = itens('direta', 'serv'); assert.equal(ch(l, 'resid').validadeDias, 90); assert.equal(ch(l, 'civil').confirmarAtualizada, true); assert.ok(ch(l, 'resid').tipos.includes('decl_resid')); });
test('titulo da certidao segue o estado civil', () => {
  assert.equal(ch(itens('direta', 'serv', 'solt'), 'civil').titulo, 'Certidão de nascimento');
  assert.equal(ch(itens('direta', 'serv', 'uni'), 'civil').titulo, 'Certidão de união estável');
  assert.match(ch(itens('direta', 'serv', 'div'), 'civil').detalhe, /averbação/);
  assert.match(ch(itens('direta', 'serv', 'viu'), 'civil').detalhe, /óbito/);
});
test('janela de 6 meses na Direta e 3 na Investidor', () => { assert.equal(ch(itens('direta', 'aut'), 'ren2').periodoMeses, 6); assert.equal(ch(itens('invest', 'aut'), 'ren1').periodoMeses, 3); assert.deepEqual(ch(itens('invest', 'aut'), 'ren1').tipos, ['ir', 'extrato']); });
test('a vista igual a investidor', () => { for (const p of ['assal', 'serv', 'emp', 'aut', 'pj']) assert.deepEqual(itens('avista', p), itens('invest', p)); });
test('toda combinacao pede ao menos um comprovante de renda', () => { for (const m of R.MODALIDADES) for (const p of R.PERFIS) assert.ok(itens(m.id, p.id).some(i => i.grupo === 'financeiros'), m.id + p.id); });
test('associativo soma CTPS e marca provisorio', () => { const l = itens('assoc', 'assal'); assert.ok(ch(l, 'ctps')); assert.ok(l.every(i => i.provisorio)); assert.equal(R.ASSOCIATIVO_PROVISORIO, true); });
test('associativo por perfil: empresario com pro-labore e autonomo com extrato de 6 meses', () => {
  const e = itens('assoc', 'emp');
  assert.deepEqual(ch(e, 'ren1').tipos, ['contrato_social', 'cartao_cnpj']);
  assert.deepEqual(ch(e, 'ren2').tipos, ['prolabore']);
  assert.equal(ch(e, 'ren2').quantidade, 3);
  assert.deepEqual(ch(e, 'ren3').tipos, ['ir']);
  const a = itens('assoc', 'aut');
  assert.equal(a.filter(i => i.grupo === 'financeiros').length, 1);
  assert.equal(ch(a, 'ren1').titulo, 'IR ou 6 meses de movimentação');
  assert.deepEqual(ch(a, 'ren1').tipos, ['ir', 'extrato']);
  assert.equal(ch(a, 'ren1').periodoMeses, 6);
});
test('FGTS vale por comprador e exige os tres', () => { const l = R.listarItens({ modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas', fgts: true }, { perfil: 'aut', civil: 'cas', fgts: false }] }); const f = l.filter(i => i.chave === 'fgts'); assert.equal(f.length, 1); assert.equal(f[0].comprador, 0); assert.equal(f[0].todosOsTipos, true); assert.deepEqual(f[0].tipos, ['ctps', 'fgts', 'ir']); });
test('avisos gerais cobrem FID, exterior e estrangeiro', () => { const t = R.AVISOS_GERAIS.join(' '); for (const r of [/FID/, /exterior/, /juramentada/, /CPF válido/]) assert.match(t, r); });
test('ids unicos com dois compradores', () => { const l = R.listarItens({ modalidade: 'invest', compradores: [{ perfil: 'pj', civil: 'cas' }, { perfil: 'emp', civil: 'cas' }] }); assert.equal(new Set(l.map(i => i.id)).size, l.length); });
test('I1: viuvo exige certidao de casamento e de obito', () => { const c = ch(itens('direta', 'serv', 'viu'), 'civil'); assert.equal(c.todosOsTipos, true); assert.deepEqual(c.tipos, ['cert_casamento', 'cert_obito']); });
test('I9: autonomo 100% informal na Direta fica so com os extratos', () => {
  const l = R.listarItens({ modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'solt', informal: true }] });
  assert.deepEqual(l.filter(i => i.grupo === 'financeiros').map(i => i.chave), ['ren2']);
  assert.equal(ch(l, 'ren2').periodoMeses, 6);
  assert.deepEqual(ch(l, 'ren2').tipos, ['extrato']);
});
test('I9: informal so vale para autonomo na Direta', () => {
  const fin = (m, p) => R.listarItens({ modalidade: m, compradores: [{ perfil: p, civil: 'solt', informal: true }] }).filter(i => i.grupo === 'financeiros').length;
  assert.equal(fin('direta', 'assal'), 2);
  assert.equal(fin('invest', 'aut'), 1);
  assert.equal(R.listarItens({ modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'solt', informal: false }] }).filter(i => i.grupo === 'financeiros').length, 2);
});
