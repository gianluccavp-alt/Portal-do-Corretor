// plano 2026-12-23-documentacao-cliente-correcoes-2; todos os dados abaixo sao ficticios
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/documentacao-leitura.js');
const P = require('../assets/documentacao-pasta.js');
const R = require('../assets/documentacao-regras.js');
const U = require('../assets/documentacao-ui.js');
const A = require('../assets/documentacao-arquivos.js');
const Pdf = require('../assets/documentacao-pdf.js');

const HOJE = '2026-12-23', M = 'MARINA EXEMPLO SOUZA', PA = 'PAULO MODELO LIMA', CM = '529.982.247-25', CP = '111.444.777-35';
const pag = [{ arquivo: 'a', formato: 'pdf', indice: 0, rotacao: 0, envolvida: false, somenteImagem: false }];
const UM = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt' }] };
const DOIS = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'assal', civil: 'cas' }] };
const por = (e, id, tipo, campos = {}, itemId) => P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.pdf', paginas: pag, qualidade: [], itemId }), id, { tipo, confianca: 0.9, campos }, HOJE);
const st = (e, k, i = 0) => P.estadoItem(e, R.listarItens(e.config).find((x) => x.id === i + ':' + k), HOJE);
const doc = (e, id) => e.documentos.find((d) => d.id === id);
const hol = (nome, mes, renda) => ({ nome, competencias: ['2026-' + mes], rendaBruta: renda, empregador: 'LOJA ' + mes });
const op = { hojeISO: HOJE, avisos: [], lendo: null, tamanhoBytes: 0 };
const base = () => por(P.novaPasta(UM), 'cnh', 'cnh', { nome: M, cpf: CM }, '0:id');

// ---------- 1. documento de outra pessoa ----------
test('holerite de outra pessoa pede conferencia e nao preenche os dados', () => {
  let e = por(por(base(), 'h1', 'holerite', hol(PA, '10', 'R$ 9'), '0:ren1'), 'h2', 'holerite', hol(PA, '11', 'R$ 9'), '0:ren1');
  assert.equal(st(e, 'ren1').estado, 'duvida'); assert.match(st(e, 'ren1').motivo, /nome de outra pessoa/);
  assert.equal(e.compradores[0].dados.rendaBruta, undefined);
  const h = U.telaDocumentos(e, op); assert.match(h, /nome de outra pessoa/); assert.match(h, /data-a="confirmar-lista" data-d="h1"/);
  e = P.confirmar(P.confirmar(e, 'h1', {}), 'h2', {});
  assert.equal(st(e, 'ren1').estado, 'conferido'); assert.equal(e.compradores[0].dados.rendaBruta, 'R$ 9');
});
test('CNH de outra pessoa junto da do cliente pede conferencia', () => {
  assert.match(st(por(base(), 'c2', 'cnh', { nome: PA, cpf: CP }, '0:id'), 'id').motivo, /nome de outra pessoa/);
});
test('mesmo CPF, nome cortado ou uma letra trocada continuam sendo a mesma pessoa', () => {
  const ok = (campos) => assert.equal(st(por(base(), 'f', 'fgts', campos, '0:ren2'), 'ren2').estado, 'conferido', JSON.stringify(campos));
  ok({ nome: 'MARINA CASADA LIMA', cpf: CM }); ok({ nome: 'MARINA EXEMPLO SOU' }); ok({ nome: 'MARlNA EXEMPLO SOUZA' }); ok({ nome: 'MARINA E SOUSA' }); ok({});
  assert.equal(st(por(base(), 'f', 'fgts', { nome: PA }, '0:ren2'), 'ren2').estado, 'duvida');
});
test('extrato da empresa na Pessoa Juridica nao e de outra pessoa', () => {
  const PJ = { modalidade: 'invest', compradores: [{ perfil: 'pj', civil: 'solt' }] };
  let e = por(P.novaPasta(PJ), 'cnh', 'cnh', { nome: M }, '0:id');
  e = por(e, 'x', 'extrato', { nome: 'LOJA FICTICIA', competencias: ['2026-10', '2026-11', '2026-12'] }, '0:ren2');
  assert.equal(st(e, 'ren2').estado, 'conferido');
});

// ---------- 2. dois compradores ----------
test('soltar tudo de dois compradores ja reparte por pessoa, para confirmar', () => {
  let e = por(P.novaPasta(DOIS), 'hP', 'holerite', hol(PA, '11', 'R$ 2'));
  e = por(e, 'cM', 'cnh', { nome: M, cpf: CM }); e = por(e, 'cP', 'cnh', { nome: PA, cpf: CP });
  e = por(e, 'hM', 'holerite', hol(M, '11', 'R$ 1')); e = por(e, 'rP', 'resid', { nome: PA, endereco: 'RUA X, 1', dataEmissao: '2026-12-01' });
  assert.deepEqual(['cM', 'hM', 'cP', 'hP', 'rP'].map((id) => doc(e, id).itemId), ['0:id', '0:ren1', '1:id', '1:ren1', '1:resid']);
  assert.deepEqual(['cM', 'hM', 'cP', 'hP', 'rP'].map((id) => doc(e, id).compradores[0]), [0, 0, 1, 1, 1]);
  assert.equal(e.compradores[1].dados.rendaBruta, 'R$ 2'); assert.equal(e.compradores[1].dados.endereco, 'RUA X, 1');
  assert.ok(e.documentos.every((d) => d.lugar === 'sugestao'));
  assert.match(U.telaDocumentos(e, op), /CNH de PAULO MODELO LIMA/);
});
test('trocar o dono de uma identificacao leva as sugestoes junto', () => {
  let e = por(por(P.novaPasta(DOIS), 'cM', 'cnh', { nome: M, cpf: CM }), 'cP', 'cnh', { nome: PA, cpf: CP });
  e = por(e, 'hP', 'holerite', hol(PA, '11', 'R$ 2')); assert.equal(doc(e, 'hP').compradores[0], 1);
  e = P.redistribuir(P.mover(e, 'cP', { itemId: '0:id', compradores: [0] }), HOJE);
  assert.deepEqual([doc(e, 'cP').compradores, doc(e, 'cM').compradores, doc(e, 'hP').compradores], [[0], [1], [0]]);
  assert.equal(e.compradores[0].dados.nome, PA); assert.equal(e.compradores[1].dados.nome, M);
});
test('terceira pessoa e documento sem nome continuam perguntando de quem e', () => {
  let e = por(por(P.novaPasta(DOIS), 'cM', 'cnh', { nome: M }), 'cP', 'cnh', { nome: PA });
  e = por(por(e, 'c3', 'cnh', { nome: 'CARLA TERCEIRA DIAS' }), 'h', 'holerite', { competencias: ['2026-11'] });
  assert.deepEqual([doc(e, 'c3').compradores, doc(e, 'h').compradores], [[], []]);
});
test('o que o corretor ja aceitou nao muda de lugar', () => {
  let e = por(P.novaPasta(DOIS), 'cM', 'cnh', { nome: M });
  assert.deepEqual(doc(e, 'cM').compradores, []); // sozinha, ainda pergunta de quem e
  e = P.mover(e, 'cM', { itemId: '0:id', compradores: [0] });
  e = P.editarCampo(e, 0, 'telefone', '99'); e = por(e, 'cP', 'cnh', { nome: PA });
  assert.deepEqual([doc(e, 'cM').compradores, doc(e, 'cP').compradores], [[0], [1]]); assert.equal(e.compradores[0].dados.telefone, '99');
});

// ---------- 3. CPF ----------
test('o numero de registro da CNH nao vira CPF', () => {
  assert.equal(L.extrairCampos('No REGISTRO 01234567890\nCPF 529.982.247-25', 'cnh', HOJE).cpf, CM);
  assert.equal(L.extrairCampos('012.345.678-90\nCPF 52998224725', 'cnh', HOJE).cpf, CM);
  assert.equal(L.extrairCampos('01234567890\n529.982.247-25', 'holerite', HOJE).cpf, CM);
  assert.equal(L.extrairCampos('No REGISTRO 01234567890', 'cnh', HOJE).cpf, undefined);
  assert.equal(L.extrairCampos('REGISTRO GERAL - CPF 529.982.247-25', 'rg', HOJE).cpf, CM);
  assert.equal(L.extrairCampos('NOME X 52998224725', 'extrato', HOJE).cpf, CM);
});

// ---------- 5. repetido ----------
test('arquivo repetido e reconhecido pelo conteudo', () => {
  const b = (t) => new TextEncoder().encode(t);
  assert.equal(A.impressao(b('abc')), A.impressao(b('abc'))); assert.notEqual(A.impressao(b('abc')), A.impressao(b('abd')));
  const h = U.telaDocumentos(base(), { ...op, avisos: [U.avisoRepetido('x.pdf', 'd2')] });
  assert.match(h, /já está na pasta/); assert.match(h, /data-a="remover-repetido"/); assert.match(h, /Manter os dois/);
});

// ---------- 6. renda ----------
test('a renda vem do holerite mais recente, em qualquer ordem, e o digitado nunca muda', () => {
  const dois = (a, b) => por(por(P.novaPasta(UM), 'h' + a, 'holerite', hol(M, a, 'R$ ' + a), '0:ren1'), 'h' + b, 'holerite', hol(M, b, 'R$ ' + b), '0:ren1');
  assert.equal(dois('10', '11').compradores[0].dados.rendaBruta, 'R$ 11'); assert.equal(dois('11', '10').compradores[0].dados.rendaBruta, 'R$ 11');
  assert.equal(P.remover(dois('10', '11'), 'h11').compradores[0].dados.rendaBruta, 'R$ 10');
  const e = P.editarCampo(por(P.novaPasta(UM), 'h10', 'holerite', hol(M, '10', 'R$ 10'), '0:ren1'), 0, 'rendaBruta', 'R$ 7');
  assert.equal(por(e, 'h11', 'holerite', hol(M, '11', 'R$ 11'), '0:ren1').compradores[0].dados.rendaBruta, 'R$ 7');
});

// ---------- leves ----------
test('empresa que tem EMPRESA no nome fica inteira', () => {
  const emp = (t) => L.extrairCampos(t, 'holerite', HOJE).empregador;
  assert.equal(emp('EMPRESA BRASILEIRA DE EXEMPLOS'), 'EMPRESA BRASILEIRA DE EXEMPLOS');
  assert.equal(emp('EMPRESA: LOJA FICTICIA LTDA'), 'LOJA FICTICIA LTDA'); assert.equal(emp('EMPRESA LOJA FICTICIA LTDA'), 'LOJA FICTICIA LTDA');
});
test('PDF danificado nao vira "tipo nao aceito", e PDF com sobra no comeco abre', () => {
  const b = (t) => new TextEncoder().encode(t);
  assert.equal(A.detectarTipo('a.pdf', b('xxxx')), 'corrompido'); assert.equal(A.detectarTipo('a.exe', b('xxxx')), 'desconhecido');
  assert.equal(A.detectarTipo('a.pdf', b('\r\n%PDF-1.7')), 'pdf');
});
test('o indice do PDF diz o mes de cada holerite e extrato', () => {
  let e = por(P.novaPasta(UM), 'h', 'holerite', hol(M, '10', 'R$ 1'), '0:ren1');
  e = por(e, 'x', 'extrato', { competencias: ['2026-09', '2026-10'] }, '0:ren2');
  assert.deepEqual(Pdf.entradasOrdenadas(e, HOJE).map((x) => x.rotulo), ['Comprador 1 · Holerite de 10/2026', 'Comprador 1 · Extrato de 09/2026 a 10/2026']);
});

// ---------- o que a correcao nao pode quebrar ----------
test('CPF em tabela, com rotulo na linha de cima', () => {
  assert.equal(L.extrairCampos('No REGISTRO CPF\n01234567890 529.982.247-25', 'cnh', HOJE).cpf, CM);
  assert.equal(L.extrairCampos('CPF DATA NASCIMENTO\n529.982.247-25 10/05/1990', 'cnh', HOJE).cpf, CM);
});
test('CPFs diferentes com nome so parecido sao pessoas diferentes', () => {
  const e = por(base(), 'c2', 'cnh', { nome: 'MARINO EXEMPLO SOUZA', cpf: CP }, '0:id');
  assert.equal(st(e, 'id').estado, 'duvida');
});
test('passar de um para dois compradores reparte o que ainda e sugestao', () => {
  let e = por(por(P.novaPasta(UM), 'cM', 'cnh', { nome: M }), 'cP', 'cnh', { nome: PA });
  e = P.redistribuir(P.reconfigurar(e, DOIS), HOJE);
  assert.deepEqual([doc(e, 'cM').compradores, doc(e, 'cP').compradores], [[0], [1]]);
});
