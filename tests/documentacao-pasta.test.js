const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../assets/documentacao-pasta.js');
const R = require('../assets/documentacao-regras.js');

const HOJE = '2026-11-08', CFG = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas', fgts: false }] };
const pag = [{ arquivo: 'a', formato: 'jpg', indice: 0, rotacao: 0, envolvida: false, somenteImagem: true }];
const lerDoc = (e, id, tipo, campos, conf) => P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.jpg', paginas: pag, qualidade: [] }), id, { tipo, confianca: conf, campos }, HOJE);
const com = (e, id, tipo, campos = {}, conf = 0.9) => { const r = lerDoc(e, id, tipo, campos, conf); return conf < 0.7 ? r : P.aceitarSugestao(r, id); };
const item = (e, k) => R.listarItens(e.config).find(i => i.chave === k);
const st = (e, k) => P.estadoItem(e, item(e, k), HOJE).estado;

test('item sem documento falta', () => assert.equal(st(P.novaPasta(CFG), 'resid'), 'falta'));
test('leitura segura confere sem toque do corretor', () => assert.equal(st(com(P.novaPasta(CFG), 'd', 'cnh', { nome: 'A', cpf: '529.982.247-25' }), 'id'), 'conferido'));
test('confianca baixa pede confirmacao e confirmar resolve', () => { const e = com(P.novaPasta(CFG), 'd', 'cnh', { cpf: '529.982.247-25' }, 0.5); assert.equal(st(e, 'id'), 'duvida'); assert.equal(st(P.confirmar(e, 'd', {}), 'id'), 'conferido'); });
test('tipo nulo vai para a classificar', () => { const e = com(P.novaPasta(CFG), 'd', null, {}, 0); assert.equal(P.aClassificar(e).length, 1); });
test('residencia: 90 dias ok, 91 vencido', () => { assert.equal(st(com(P.novaPasta(CFG), 'd', 'resid', { dataEmissao: '2026-08-10' }), 'resid'), 'conferido'); assert.equal(st(com(P.novaPasta(CFG), 'd', 'resid', { dataEmissao: '2026-08-09' }), 'resid'), 'vencido'); });
test('residencia sem data pede confirmar', () => assert.equal(st(com(P.novaPasta(CFG), 'd', 'resid', {}), 'resid'), 'duvida'));
test('residencia em outro nome avisa declaracao', () => { let e = P.editarCampo(P.novaPasta(CFG), 0, 'nome', 'Marina Exemplo'); e = com(e, 'd', 'resid', { dataEmissao: '2026-10-10', nome: 'Joao Terceiro' }); const r = P.estadoItem(e, item(e, 'resid'), HOJE); assert.equal(r.estado, 'duvida'); assert.match(r.motivo, /declaração/); });
test('declaracao de residencia anexada resolve o outro nome', () => { let e = P.editarCampo(P.novaPasta(CFG), 0, 'nome', 'Marina Exemplo'); e = com(e, 'd', 'resid', { dataEmissao: '2026-10-10', nome: 'Joao Terceiro' }); e = com(e, 'x', 'decl_resid', { dataEmissao: '2026-10-10' }); assert.equal(st(e, 'resid'), 'conferido'); });
test('nome do comprovante com primeiro e ultimo iguais confere', () => { let e = P.editarCampo(P.novaPasta(CFG), 0, 'nome', 'Marina Exemplo'); e = com(e, 'd', 'resid', { dataEmissao: '2026-10-10', nome: 'MARINA DA SILVA EXEMPLO' }); assert.equal(st(e, 'resid'), 'conferido'); });
test('confirmar nao resolve vencimento', () => { const e = P.confirmar(com(P.novaPasta(CFG), 'd', 'resid', { dataEmissao: '2026-01-01' }), 'd', {}); assert.equal(st(e, 'resid'), 'vencido'); });
test('confirmar com data corrige a emissao', () => { const e = P.confirmar(com(P.novaPasta(CFG), 'd', 'resid', {}), 'd', { dataEmissao: '2026-10-01' }); assert.equal(st(e, 'resid'), 'conferido'); });
test('certidao sempre pede confirmar ate o toque', () => { const e = com(P.novaPasta(CFG), 'd', 'cert_casamento', { dataEmissao: '2026-10-10' }); assert.equal(st(e, 'civil'), 'duvida'); assert.equal(st(P.confirmar(e, 'd', {}), 'civil'), 'conferido'); });
test('2 holerites exigem 2 competencias', () => { let e = com(P.novaPasta(CFG), 'a', 'holerite', { competencias: ['2026-10'] }); assert.equal(st(e, 'ren1'), 'duvida'); e = com(e, 'b', 'holerite', { competencias: ['2026-09'] }); assert.equal(st(e, 'ren1'), 'conferido'); });
test('holerite antigo alerta', () => { let e = com(P.novaPasta(CFG), 'a', 'holerite', { competencias: ['2026-05'] }); e = com(e, 'b', 'holerite', { competencias: ['2026-04'] }); assert.equal(st(e, 'ren1'), 'duvida'); });
test('RG sem CPF pede o CPF', () => assert.equal(st(com(P.novaPasta(CFG), 'd', 'rg', {}), 'id'), 'duvida'));
test('RG sem CPF e resolvido por CPF digitado', () => assert.equal(st(com(P.editarCampo(P.novaPasta(CFG), 0, 'cpf', '529.982.247-25'), 'd', 'rg', {}), 'id'), 'conferido'));
test('RG com CPF lido confere', () => assert.equal(st(com(P.novaPasta(CFG), 'd', 'rg', { cpf: '529.982.247-25' }), 'id'), 'conferido'));
test('digitado a mao nao e sobrescrito pela leitura', () => { const e = com(P.editarCampo(P.novaPasta(CFG), 0, 'nome', 'Digitado'), 'd', 'cnh', { nome: 'LIDO' }); assert.equal(e.compradores[0].dados.nome, 'Digitado'); assert.equal(e.compradores[0].origem.nome, 'manual'); });
test('campo lido registra a origem', () => assert.equal(com(P.novaPasta(CFG), 'd', 'cnh', { nome: 'LIDO' }).compradores[0].origem.nome, 'Lido da CNH'));
test('origem usa o artigo certo', () => assert.equal(com(P.novaPasta(CFG), 'd', 'holerite', { empregador: 'Empresa Exemplo' }).compradores[0].origem.empregador, 'Lido do holerite'));
test('nao guarda texto bruto nem dado do comprovante em outro nome', () => { const e = com(P.novaPasta(CFG), 'd', 'resid', { nome: 'Joao Terceiro', dataEmissao: '2026-10-10' }); assert.equal(e.compradores[0].dados.nome, undefined); assert.deepEqual(Object.keys(e.documentos[0].leitura).sort(), ['campos', 'competencias', 'confianca', 'dataEmissao', 'nomeLido', 'temCpf', 'tipo']); });
const DOIS = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'aut', civil: 'cas' }] };
test('certidao de casamento vale para os dois', () => { const e = com(P.novaPasta(DOIS), 'd', 'cert_casamento', {}); assert.deepEqual(e.documentos[0].compradores, [0, 1]); });
test('certidao compartilhada conta no item dos dois', () => { const e = P.confirmar(com(P.novaPasta(DOIS), 'd', 'cert_casamento', {}), 'd', {}); assert.equal(P.estadoItem(e, R.listarItens(e.config).find(i => i.id === '1:civil'), HOJE).estado, 'conferido'); });
test('comprador sugerido pelo CPF', () => { let e = P.editarCampo(P.novaPasta(DOIS), 1, 'cpf', '529.982.247-25'); e = com(e, 'd', 'cnh', { cpf: '529.982.247-25' }); assert.deepEqual(e.documentos[0].compradores, [1]); assert.equal(e.documentos[0].itemId, '1:id'); });
test('sem pista de comprador com dois fica em duvida', () => { const e = com(P.novaPasta(DOIS), 'd', 'holerite', { competencias: ['2026-10'] }); assert.equal(e.documentos[0].confirmado, false); assert.equal(P.pendencias(e, HOJE).some(p => p.tipo === 'duvida'), true); });
test('duvida e vencido entram nas pendencias', () => { const e = com(com(P.novaPasta(CFG), 'a', 'resid', { dataEmissao: '2026-01-01' }), 'b', 'cert_casamento', {}); const t = P.pendencias(e, HOJE).map(p => p.tipo); assert.ok(t.includes('vencido') && t.includes('duvida') && t.includes('falta')); });
test('progresso conta so conferidos', () => { const r = P.progresso(com(P.novaPasta(CFG), 'd', 'cnh', { cpf: '529.982.247-25' }), HOJE); assert.deepEqual(r, { prontos: 1, total: 5, pct: 20 }); });
test('trocar perfil nao perde documento', () => { let e = com(P.novaPasta(CFG), 'd', 'holerite', { competencias: ['2026-10'] }); e = P.reconfigurar(e, { modalidade: 'direta', compradores: [{ perfil: 'emp', civil: 'cas' }] }); assert.equal(e.documentos.length, 1); assert.equal(e.documentos[0].itemId, null); assert.equal(P.aClassificar(e).length, 1); });
test('tirar o comprador 2 devolve o documento dele', () => { let e = P.editarCampo(P.novaPasta(DOIS), 1, 'cpf', '529.982.247-25'); e = com(e, 'd', 'cnh', { cpf: '529.982.247-25' }); e = P.reconfigurar(e, CFG); assert.equal(P.aClassificar(e).length, 1); assert.equal(e.compradores.length, 1); });
test('estado e JSON puro', () => { const e = com(P.novaPasta(CFG), 'd', 'cnh', {}); assert.deepEqual(JSON.parse(JSON.stringify(e)), e); });
test('funcoes nao mutam o estado recebido', () => { const e = P.novaPasta(CFG); const antes = JSON.stringify(e); com(e, 'd', 'cnh', {}); P.editarCampo(e, 0, 'nome', 'X'); P.editarVenda(e, 'unidade', '1'); assert.equal(JSON.stringify(e), antes); });
test('editarVenda grava o campo', () => assert.equal(P.editarVenda(P.novaPasta(CFG), 'unidade', 'Bloco A, 105').venda.unidade, 'Bloco A, 105'));
test('mover e remover', () => {
  let e = com(P.novaPasta(CFG), 'd', 'cnh', { cpf: '529.982.247-25' });
  e = P.mover(e, 'd', { itemId: null, compradores: [] }); assert.equal(P.aClassificar(e).length, 1);
  e = P.mover(e, 'd', { itemId: '0:id', compradores: [0] }); assert.equal(st(e, 'id'), 'conferido');
  e = P.remover(e, 'd'); assert.equal(e.documentos.length, 0);
});
test('CTPS prefere o item dedicado no Associativo', () => { const e = com(P.novaPasta({ modalidade: 'assoc', compradores: [{ perfil: 'assal', civil: 'solt' }] }), 'd', 'ctps', {}); assert.equal(e.documentos[0].itemId, '0:ctps'); });
test('sugestao prefere item ainda nao conferido', () => { let e = com(P.novaPasta(CFG), 'a', 'cnh', { cpf: '529.982.247-25' }); e = com(e, 'b', 'ctps', {}); assert.equal(e.documentos[1].itemId, '0:ren2'); });
test('documento em leitura nao conta como anexado', () => { const e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'x', nome: 'x.jpg', paginas: pag, qualidade: [] }); assert.equal(e.documentos[0].processando, true); assert.equal(P.aClassificar(e).length, 0); assert.equal(st(e, 'id'), 'falta'); });
test('extrato precisa cobrir o periodo', () => {
  const C = { modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'solt' }] };
  let e = com(P.novaPasta(C), 'x', 'extrato', { competencias: ['2026-09', '2026-10'] }); assert.equal(st(e, 'ren2'), 'duvida');
  e = com(P.novaPasta(C), 'x', 'extrato', { competencias: ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'] }); assert.equal(st(e, 'ren2'), 'conferido');
});
test('FGTS exige todos os tipos', () => {
  const C = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  const no = (e, id) => P.mover(e, id, { itemId: '0:fgts', compradores: [0] });
  let e = no(com(P.novaPasta(C), 'x', 'fgts', {}), 'x'); assert.equal(st(e, 'fgts'), 'duvida');
  e = no(com(e, 'y', 'ctps', {}), 'y'); e = no(com(e, 'z', 'ir', {}), 'z'); assert.equal(st(e, 'fgts'), 'conferido');
});
test('checklist agrupa por comprador e grupo', () => {
  const c = P.checklist(com(P.novaPasta(CFG), 'd', 'cnh', { cpf: '529.982.247-25' }), HOJE);
  assert.deepEqual(c.map(g => [g.comprador, g.grupo, g.itens.length]), [[0, 'pessoais', 3], [0, 'financeiros', 2]]);
  assert.equal(c[0].itens[0].status.estado, 'conferido'); assert.equal(c[0].itens[0].documentos.length, 1);
});
test('linhas de pendencias seguem o resumo do canvas', () => {
  let e = com(com(P.novaPasta(DOIS), 'a', 'resid', { dataEmissao: '2026-07-07' }), 'b', 'cert_casamento', {});
  const l = P.linhasPendencias(e, HOJE);
  assert.ok(l.includes('Comprador 1: comprovante de residência vencido (emitido há 124 dias)'), l.join('|'));
  assert.ok(l.includes('Comprador 1: confirmar a data da certidão de casamento'), l.join('|'));
  assert.ok(l.some(x => /^Comprador 2: faltam identificação, /.test(x)), l.join('|'));
});

test('dois compradores: leitura sem comprador nao preenche; mover para o 1 preenche', () => {
  let e = com(P.novaPasta(DOIS), 'd', 'cnh', { nome: 'LIDO', cpf: '529.982.247-25' });
  assert.deepEqual(e.documentos[0].compradores, []);
  assert.deepEqual(e.compradores[0].dados, {}); assert.deepEqual(e.compradores[1].dados, {});
  e = P.mover(e, 'd', { itemId: '1:id', compradores: [1] });
  assert.equal(e.compradores[1].dados.nome, 'LIDO');
  assert.equal(e.compradores[1].origem.nome, 'Lido da CNH');
  assert.deepEqual(e.compradores[0].dados, {});
});
test('mover do comprador 0 para o 1 limpa o 0 e preserva o manual', () => {
  let e = P.editarCampo(P.novaPasta(DOIS), 0, 'cpf', '529.982.247-25');
  e = com(e, 'd', 'cnh', { nome: 'LIDO', cpf: '529.982.247-25' });
  assert.deepEqual(e.documentos[0].compradores, [0]);
  assert.equal(e.compradores[0].dados.nome, 'LIDO');
  e = P.mover(e, 'd', { itemId: '1:id', compradores: [1] });
  assert.equal(e.compradores[0].dados.nome, undefined);
  assert.equal(e.compradores[0].dados.cpf, '529.982.247-25');
  assert.equal(e.compradores[0].origem.cpf, 'manual');
  assert.equal(e.compradores[1].dados.nome, 'LIDO');
});
test('remover limpa o que o documento preencheu, menos o manual', () => {
  let e = P.editarCampo(com(P.novaPasta(CFG), 'd', 'cnh', { nome: 'LIDO', rg: '12.345.678-9' }), 0, 'rg', 'Digitado');
  assert.equal(e.compradores[0].dados.nome, 'LIDO');
  e = P.remover(e, 'd');
  assert.equal(e.compradores[0].dados.nome, undefined);
  assert.equal(e.compradores[0].origem.nome, undefined);
  assert.equal(e.compradores[0].dados.rg, 'Digitado');
});
test('confirmar nao decide o comprador', () => {
  let e = com(P.novaPasta(DOIS), 'd', 'holerite', { competencias: ['2026-10', '2026-09'] });
  e = P.confirmar(e, 'd', {});
  assert.deepEqual(e.documentos[0].compradores, []);
  assert.equal(P.estadoItem(e, R.listarItens(e.config).find(i => i.id === '0:ren1'), HOJE).estado, 'duvida');
});

// ---------- tela de documentos: girar, tirar pagina, dividir, tipo ----------
const P3 = [0, 1, 2].map(i => ({ arquivo: 'f', formato: 'pdf', indice: i, rotacao: 0, envolvida: false, somenteImagem: false }));
const com3 = () => P.aplicarLeitura(P.adicionarDocumento(P.novaPasta(CFG), { id: 'm', nome: 'multi.pdf', paginas: P3, qualidade: [] }), 'm', { tipo: 'cnh', confianca: 0.9, campos: { cpf: '529.982.247-25' } }, HOJE);

test('girar soma 90 graus e volta a zero depois de 360', () => {
  let e = com3();
  e = P.girarPagina(e, 'm', 1); assert.equal(e.documentos[0].paginas[1].rotacao, 90);
  e = P.girarPagina(P.girarPagina(P.girarPagina(e, 'm', 1), 'm', 1), 'm', 1); assert.equal(e.documentos[0].paginas[1].rotacao, 0);
  assert.equal(e.documentos[0].paginas[0].rotacao, 0);
});
test('tirar pagina remove so aquela', () => {
  const e = P.tirarPagina(com3(), 'm', 1);
  assert.deepEqual(e.documentos[0].paginas.map(p => p.indice), [0, 2]);
});
test('tirar a ultima pagina remove o documento e o que ele preencheu', () => {
  let e = P.aplicarLeitura(P.adicionarDocumento(P.novaPasta(CFG), { id: 'u', nome: 'u.jpg', paginas: pag, qualidade: [] }), 'u', { tipo: 'cnh', confianca: 0.9, campos: { nome: 'LIDO' } }, HOJE);
  assert.equal(e.compradores[0].dados.nome, 'LIDO');
  e = P.tirarPagina(e, 'u', 0);
  assert.equal(e.documentos.length, 0);
  assert.equal(e.compradores[0].dados.nome, undefined);
});
test('dividir cria um documento a classificar com as paginas do corte em diante', () => {
  const e = P.dividirDocumento(com3(), 'm', 1, 'm2');
  assert.deepEqual(e.documentos.map(d => d.id), ['m', 'm2']);
  assert.deepEqual(e.documentos[0].paginas.map(p => p.indice), [0]);
  assert.deepEqual(e.documentos[1].paginas.map(p => p.indice), [1, 2]);
  assert.equal(e.documentos[1].leitura.tipo, null);
  assert.equal(e.documentos[1].itemId, null);
  assert.equal(P.aClassificar(e).length, 1);
  assert.equal(P.aClassificar(e)[0].id, 'm2');
  assert.match(e.documentos[1].nome, /multi/);
});
test('dividir na primeira pagina ou alem da ultima nao muda nada', () => {
  const e = com3();
  assert.deepEqual(P.dividirDocumento(e, 'm', 0, 'x'), e);
  assert.deepEqual(P.dividirDocumento(e, 'm', 3, 'x'), e);
});
test('girar, tirar e dividir nao mutam o estado recebido', () => {
  const e = com3(), antes = JSON.stringify(e);
  P.girarPagina(e, 'm', 0); P.tirarPagina(e, 'm', 0); P.dividirDocumento(e, 'm', 1, 'x');
  assert.equal(JSON.stringify(e), antes);
});
test('total de paginas soma todos os documentos', () => assert.equal(P.totalPaginas(P.dividirDocumento(com3(), 'm', 1, 'm2')), 3));
test('definirTipo troca o tipo e leva o documento ao item que aceita', () => {
  let e = com(P.novaPasta(CFG), 'd', null, {}, 0);
  assert.equal(P.aClassificar(e).length, 1);
  e = P.definirTipo(e, 'd', 'resid', HOJE);
  assert.equal(e.documentos[0].leitura.tipo, 'resid');
  assert.equal(e.documentos[0].itemId, '0:resid');
  assert.equal(P.aClassificar(e).length, 0);
  e = P.definirTipo(e, 'd', null, HOJE);
  assert.equal(e.documentos[0].itemId, null);
});
test('definirTipo com dois compradores mantem os compradores ja escolhidos', () => {
  let e = com(P.novaPasta(DOIS), 'd', null, {}, 0);
  e = P.mover(e, 'd', { itemId: null, compradores: [1] });
  e = P.definirTipo(e, 'd', 'cnh', HOJE);
  assert.deepEqual(e.documentos[0].compradores, [1]);
  assert.equal(e.documentos[0].itemId, '1:id');
});
test('pergunta de comprador nao repete "documento de"', () => {
  const l = P.linhasPendencias(com(P.novaPasta(DOIS), 'd', 'cnh', { cpf: '529.982.247-25' }), HOJE).join('|');
  assert.match(l, /confirmar de qual comprador é: documento de identificação/);
  assert.equal(/documento de documento/.test(l), false);
});
test('baixa confianca nao repete "documento de"', () => {
  const l = P.linhasPendencias(com(P.novaPasta(CFG), 'd', 'cnh', {}, 0.4), HOJE).join('|');
  assert.match(l, /confirmar: documento de identificação/);
  assert.equal(/documento de documento/.test(l), false);
});
test('com FGTS, ctps vai ao item do FGTS enquanto faltar esse tipo', () => {
  const C = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  let e = com(P.novaPasta(C), 'a', 'ctps', {}); assert.equal(e.documentos[0].itemId, '0:fgts');
  e = com(e, 'b', 'fgts', {}); assert.equal(e.documentos[1].itemId, '0:fgts');
  e = com(e, 'c', 'ir', {}); assert.equal(e.documentos[2].itemId, '0:fgts');
  e = com(e, 'd', 'ctps', {}); assert.equal(e.documentos[3].itemId, '0:id');
});
test('sem FGTS a ctps nao vai ao item do FGTS', () => assert.notEqual(com(P.novaPasta(CFG), 'a', 'ctps', {}).documentos[0].itemId, '0:fgts'));
test('linhas de duvida de item feminino ou plural ficam sem artigo', () => {
  const CAS = { modalidade: 'assoc', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'assal', civil: 'cas' }] };
  let l = P.linhasPendencias(com(P.novaPasta(CAS), 'd', 'ctps', {}), HOJE);
  assert.ok(l.includes('Comprador 1: confirmar de qual comprador é: carteira de Trabalho'), l.join('|'));
  l = P.linhasPendencias(com(P.novaPasta({ modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }] }), 'c', 'cert_casamento', {}, 0.4), HOJE);
  assert.ok(l.includes('Comprador 1: confirmar: certidão de casamento'), l.join('|'));
});

// ---------- revisao final: regras de conferencia ----------
const MESES6 = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
const AUT = { modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'solt' }] };
const ST_EXT = (e) => st(e, 'ren2');

test('C3: extrato de janeiro e junho nao cobre 6 meses', () => {
  const e = com(com(P.novaPasta(AUT), 'a', 'extrato', { competencias: ['2026-01'] }), 'b', 'extrato', { competencias: ['2026-06'] });
  assert.equal(ST_EXT(e), 'duvida');
});
test('C3: 6 meses de 2023 nao contam', () => assert.equal(ST_EXT(com(P.novaPasta(AUT), 'a', 'extrato', { competencias: ['2023-01', '2023-02', '2023-03', '2023-04', '2023-05', '2023-06'] })), 'duvida'));
test('C3: sequencia pode terminar ate 2 meses antes de hoje, nao 3', () => {
  const seq = (fim) => { const o = []; for (let m = fim - 5; m <= fim; m++) o.push('2026-' + String(m).padStart(2, '0')); return o; };
  assert.equal(ST_EXT(com(P.novaPasta(AUT), 'a', 'extrato', { competencias: seq(9) })), 'conferido');
  assert.equal(ST_EXT(com(P.novaPasta(AUT), 'a', 'extrato', { competencias: seq(8) })), 'duvida');
});
test('C3: meses somam entre arquivos e um buraco reprova', () => {
  let e = com(P.novaPasta(AUT), 'a', 'extrato', { competencias: MESES6.slice(0, 3) });
  e = com(e, 'b', 'extrato', { competencias: MESES6.slice(3) });
  assert.equal(ST_EXT(e), 'conferido');
  const buraco = MESES6.filter(m => m !== '2026-08').concat('2026-04');
  assert.equal(ST_EXT(com(P.novaPasta(AUT), 'a', 'extrato', { competencias: buraco })), 'duvida');
});
const SOLT = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt' }] };
test('I1: so o cartao do CPF nao identifica, nem confirmado', () => {
  let e = com(P.novaPasta(SOLT), 'a', 'cpf', { cpf: '529.982.247-25' });
  assert.equal(st(e, 'id'), 'duvida');
  assert.equal(st(P.confirmar(e, 'a', {}), 'id'), 'duvida');
  e = com(e, 'b', 'cnh', { cpf: '529.982.247-25' });
  assert.equal(st(e, 'id'), 'conferido');
});
test('I1: declaracao sozinha nao comprova residencia', () => {
  let e = com(P.novaPasta(SOLT), 'a', 'decl_resid', { dataEmissao: '2026-11-01' });
  assert.equal(st(e, 'resid'), 'duvida');
  assert.equal(st(P.confirmar(e, 'a', {}), 'resid'), 'duvida');
  e = com(e, 'b', 'resid', { dataEmissao: '2026-11-01' });
  assert.equal(st(e, 'resid'), 'conferido');
});
test('I1: viuvo precisa da certidao de obito', () => {
  const V = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'viu' }] };
  let e = P.confirmar(com(P.novaPasta(V), 'a', 'cert_casamento', {}), 'a', {});
  assert.equal(st(e, 'civil'), 'duvida');
  e = P.confirmar(com(e, 'b', 'cert_obito', {}), 'b', {});
  assert.equal(st(e, 'civil'), 'conferido');
});
test('I1: documento dos dois so vale no item do outro se o tipo servir', () => {
  const D2 = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt' }, { perfil: 'emp', civil: 'solt' }] };
  let e = com(P.novaPasta(D2), 'a', 'holerite', { competencias: ['2026-10'] });
  e = P.mover(e, 'a', { itemId: '0:ren1', compradores: [0, 1] });
  assert.equal(P.estadoItem(e, R.listarItens(e.config).find(i => i.id === '1:ren1'), HOJE).estado, 'falta');
  let f = P.confirmar(com(P.novaPasta({ modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'assal', civil: 'solt' }] }), 'c', 'cert_casamento', {}), 'c', {});
  assert.equal(P.estadoItem(f, R.listarItens(f.config).find(i => i.id === '1:civil'), HOJE).estado, 'falta');
});
test('I5: confirmar sem data nao resolve item com validade', () => {
  const e = com(P.novaPasta(SOLT), 'a', 'resid', {});
  assert.equal(P.faltaData(e, 'a'), true);
  assert.equal(st(P.confirmar(e, 'a', {}), 'resid'), 'duvida');
  const f = P.confirmar(e, 'a', { dataEmissao: '2026-11-01' });
  assert.equal(P.faltaData(f, 'a'), false);
  assert.equal(st(f, 'resid'), 'conferido');
  assert.equal(P.faltaData(com(P.novaPasta(SOLT), 'b', 'cnh', {}), 'b'), false);
});
test('I6: a classificar conta como pendencia sem expor o nome do arquivo', () => {
  let e = P.adicionarDocumento(P.novaPasta(SOLT), { id: 'x', nome: 'CPF 529.982.247-25.pdf', paginas: pag, qualidade: [] });
  e = P.aplicarLeitura(e, 'x', { tipo: null, confianca: 0, campos: {} }, HOJE);
  const p = P.pendencias(e, HOJE).filter(q => q.comprador == null);
  assert.equal(p.length, 1);
  assert.equal(p[0].titulo, 'Documento não classificado 1');
  assert.equal(p[0].tipo, 'duvida');
  const l = P.linhasPendencias(e, HOJE);
  assert.ok(l.some(x => /^Documento não classificado 1/.test(x)), l.join('|'));
  assert.equal(l.join('|').includes('529'), false);
});
test('definirTipo nao conta o proprio documento no item do FGTS', () => {
  const C = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  let e = com(P.novaPasta(C), 'a', 'ctps', {});
  assert.equal(e.documentos[0].itemId, '0:fgts');
  e = P.definirTipo(e, 'a', 'ir', HOJE);
  assert.equal(e.documentos[0].itemId, '0:fgts');
});

// ---------- lugar definido pelo corretor e sugestoes ----------
const no = (e, id, itemId, tipo, campos = {}, conf = 0.9) => P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.jpg', paginas: pag, qualidade: [], itemId }), id, { tipo, confianca: conf, campos }, HOJE);
const doc = (e, id) => e.documentos.find(d => d.id === id);
const ASSOC_FGTS = { modalidade: 'assoc', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };

test('item de um tipo so: sem leitura nenhuma fica no lugar certo', () => {
  const e = no(P.novaPasta(DOIS), 'd', '1:civil', null, {}, 0);
  assert.equal(doc(e, 'd').itemId, '1:civil'); assert.equal(doc(e, 'd').leitura.tipo, 'cert_casamento'); assert.equal(P.aClassificar(e).length, 0);
});
test('item do comprador 2 nao cai no comprador 1', () => assert.deepEqual(doc(no(P.novaPasta(DOIS), 'd', '1:id', 'cnh', { cpf: '529.982.247-25' }), 'd').compradores, [1]));
test('item de varios tipos sem leitura segura pergunta o tipo', () => { const e = no(P.novaPasta(CFG), 'd', '0:id', 'rg', {}, 0.4); assert.equal(P.oQueFalta(e, 'd'), 'tipo'); assert.equal(st(e, 'id'), 'duvida'); });
test('divergencia avisa, nao move e nao preenche', () => {
  const e = no(P.novaPasta(CFG), 'd', '0:resid', 'cnh', { nome: 'MARINA EXEMPLO' });
  assert.equal(doc(e, 'd').itemId, '0:resid'); assert.equal(doc(e, 'd').divergencia, 'cnh');
  assert.equal(e.compradores[0].dados.nome, undefined); assert.equal(st(e, 'resid'), 'duvida');
  assert.equal(doc(P.resolverDivergencia(e, 'd', 'mover', HOJE), 'd').itemId, '0:id');
  const m = P.resolverDivergencia(e, 'd', 'manter', HOJE); assert.equal(doc(m, 'd').divergencia, null); assert.equal(doc(m, 'd').itemId, '0:resid'); assert.equal(P.oQueFalta(m, 'd'), 'tipo');
});
test('tipo definido nao dispensa o conteudo', () => {
  let e = no(P.novaPasta(CFG), 'a', '0:ren1', null, {}, 0);
  assert.equal(P.oQueFalta(e, 'a'), 'mes'); assert.equal(st(e, 'ren1'), 'duvida');
  e = P.informar(e, 'a', { competencias: ['2026-10'] }); e = P.informar(no(e, 'b', '0:ren1', null, {}, 0), 'b', { competencias: ['2026-09'] });
  assert.equal(st(e, 'ren1'), 'conferido');
});
test('residencia pelo item sem data pergunta a data', () => { const e = no(P.novaPasta(CFG), 'd', '0:resid', 'resid', {}); assert.equal(P.oQueFalta(e, 'd'), 'data'); assert.equal(st(P.informar(e, 'd', { dataEmissao: '2026-10-10' }), 'resid'), 'conferido'); });
test('solto fica em duvida ate aceitar', () => {
  let e = no(P.novaPasta(CFG), 'd', undefined, 'cnh', { cpf: '529.982.247-25' });
  assert.equal(st(e, 'id'), 'duvida'); assert.equal(P.sugestoes(e, HOJE)[0].segura, true); assert.ok(P.pendencias(e, HOJE).some(p => p.itemId === '0:id'));
  e = P.aceitarSugestao(e, 'd'); assert.equal(st(e, 'id'), 'conferido'); assert.equal(P.sugestoes(e, HOJE).length, 0);
});
test('confirmar todas aceita so as seguras', () => {
  let e = no(P.novaPasta(CFG), 'a', undefined, 'cnh', { cpf: '529.982.247-25' }); e = no(e, 'b', undefined, 'holerite', {}, 0.4);
  assert.deepEqual(P.sugestoes(P.aceitarSeguras(e, HOJE), HOJE).map(s => s.doc.id), ['b']);
});
test('IR anexado uma vez conta no item dele e no do FGTS', () => {
  const e = no(P.novaPasta(ASSOC_FGTS), 'd', '0:ren3', 'ir', {}); assert.equal(st(e, 'ren3'), 'conferido');
  assert.equal(/Imposto de Renda/.test(P.estadoItem(e, item(e, 'fgts'), HOJE).motivo), false);
});
test('tipo escolhido no item de varios tipos mantem o item', () => {
  const C = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  const e = P.definirTipo(no(P.novaPasta(C), 'd', '0:ren2', null, {}, 0), 'd', 'ctps', HOJE);
  assert.equal(doc(e, 'd').itemId, '0:ren2'); assert.equal(doc(e, 'd').lugar, 'aceito'); assert.equal(P.oQueFalta(e, 'd'), null);
});
test('documento posto no item do FGTS conta no outro item, mas CTPS nao vira identificacao', () => {
  const C = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  const e = no(P.novaPasta(C), 'd', '0:fgts', 'ctps', {});
  assert.equal(st(e, 'ren2'), 'conferido'); assert.equal(st(e, 'id'), 'falta');
});
test('manter aproveita so os campos do tipo que ficou', () => {
  const e = P.resolverDivergencia(no(P.novaPasta(CFG), 'd', '0:ren1', 'cnh', { nome: 'MARINA EXEMPLO', rg: '12.345.678-9' }), 'd', 'manter', HOJE);
  assert.equal(e.compradores[0].dados.nome, 'MARINA EXEMPLO'); assert.equal(e.compradores[0].dados.rg, undefined);
});
test('mover pela divergencia preenche com o que foi lido', () => {
  const e = P.resolverDivergencia(no(P.novaPasta(CFG), 'd', '0:resid', 'cnh', { nome: 'MARINA EXEMPLO' }), 'd', 'mover', HOJE);
  assert.equal(e.compradores[0].dados.nome, 'MARINA EXEMPLO'); assert.equal(doc(e, 'd').divergencia, null);
});
test('certidao de casamento anexada no item vale para os dois', () => assert.deepEqual(doc(no(P.novaPasta(DOIS), 'd', '1:civil', 'cert_casamento'), 'd').compradores, [0, 1]));
test('um holerite pedido, sem mes, fica em duvida', () => {
  const S = { modalidade: 'direta', compradores: [{ perfil: 'serv', civil: 'solt' }] };
  const e = no(P.novaPasta(S), 'd', '0:ren1', 'holerite', {}); assert.equal(st(e, 'ren1'), 'duvida');
  assert.equal(st(P.informar(e, 'd', { competencias: ['2026-10'] }), 'ren1'), 'conferido');
});
test('extrato sem meses pergunta o periodo', () => {
  const e = no(P.novaPasta(AUT), 'd', '0:ren2', null, {}, 0); assert.equal(P.oQueFalta(e, 'd'), 'periodo');
  assert.equal(st(P.informar(e, 'd', { competencias: MESES6 }), 'ren2'), 'conferido');
});
test('as funcoes de lugar nao mutam o estado e ele segue JSON puro', () => {
  const e = no(no(P.novaPasta(CFG), 'd', '0:resid', 'cnh', {}), 's', undefined, 'cnh', {}), antes = JSON.stringify(e);
  P.resolverDivergencia(e, 'd', 'mover', HOJE); P.aceitarSugestao(e, 's'); P.aceitarSeguras(e, HOJE); P.informar(e, 'd', { dataEmissao: '2026-10-10' });
  assert.equal(JSON.stringify(e), antes); assert.deepEqual(JSON.parse(antes), e);
});
test('aceitar uma sugestao incerta confirma o tipo, nao o conteudo', () => {
  let e = P.aceitarSugestao(no(P.novaPasta(CFG), 'd', undefined, 'cnh', { cpf: '529.982.247-25' }, 0.4), 'd');
  assert.equal(st(e, 'id'), 'conferido'); assert.equal(doc(e, 'd').confirmado, false);
  e = P.aceitarSugestao(no(P.novaPasta(CFG), 'd', undefined, 'resid', {}, 0.4), 'd'); assert.equal(P.oQueFalta(e, 'd'), 'data');
});

// ---------- concluir a leitura no item escolhido ----------
const lido = { paginas: pag, qualidade: [], leitura: { tipo: 'resid', confianca: 0.9, campos: { dataEmissao: '2026-10-10' } } };
const lendo = (cfg, itemId) => P.adicionarDocumento(P.novaPasta(cfg), { id: 'd', nome: 'd.jpg', paginas: [], qualidade: [], itemId });
test('concluir mantem o item escolhido', () => { const e = P.concluirLeitura(lendo(DOIS, '1:resid'), 'd', lido, HOJE); assert.equal(doc(e, 'd').itemId, '1:resid'); assert.equal(doc(e, 'd').processando, false); assert.equal(doc(e, 'd').paginas.length, 1); });
test('item sumiu durante a leitura: vai para a classificar', () => {
  const e = P.concluirLeitura(P.reconfigurar(lendo(DOIS, '1:resid'), CFG), 'd', { ...lido, leitura: { tipo: null, confianca: 0, campos: {} } }, HOJE);
  assert.equal(e.documentos.length, 1); assert.equal(P.aClassificar(e).length, 1);
});
test('trocar o comprador no mesmo item mantem o aviso de divergencia', () => {
  const e = P.mover(no(P.novaPasta(DOIS), 'd', '0:resid', 'cnh', {}), 'd', { itemId: '1:resid', compradores: [1] });
  assert.equal(doc(e, 'd').divergencia, 'cnh'); assert.equal(doc(e, 'd').itemId, '1:resid');
});
test('conclusao de documento que ja foi tirado nao muda a pasta', () => { const e = P.novaPasta(CFG); assert.deepEqual(P.concluirLeitura(e, 'x', lido, HOJE), e); });

test('girar sugerido acha a pagina mesmo depois de dividir ou remover', () => {
  const pg = (i) => ({ arquivo: 'g', formato: 'pdf', indice: i, rotacao: 90 * i, envolvida: false, somenteImagem: true });
  const e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'g1', nome: 'g.pdf', paginas: [pg(1)], qualidade: [] });
  const r = P.girarSugerido(e, [{ arquivo: 'g', indice: 1, rotacao: 270 }, { arquivo: 'g', indice: 0, rotacao: 90 }]);
  assert.equal(r.documentos[0].paginas[0].rotacao, 270); // o giro conta a partir do arquivo original
  assert.equal(e.documentos[0].paginas[0].rotacao, 90);
});

// ---------- revisao final ----------
const CFG_AUT = { modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'cas', fgts: false }] };
const LEITURA_FRACA = { paginas: pag, qualidade: [], leitura: { tipo: null, confianca: 0.3, campos: {} } };
test('perfil trocado durante a leitura: item com o mesmo id e outro sentido solta o documento', () => {
  let e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: 'h.jpg', itemId: '0:ren1' });
  e = P.concluirLeitura(P.reconfigurar(e, CFG_AUT), 'd', LEITURA_FRACA, HOJE);
  assert.equal(e.documentos[0].leitura.tipo, null); assert.equal(P.aClassificar(e).length, 1); assert.notEqual(st(e, 'ren1'), 'conferido');
});
test('mudar so o estado civil nao solta o documento do item que continua igual', () => {
  const e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: 'h.jpg', itemId: '0:ren1' });
  assert.equal(P.reconfigurar(e, { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: false }] }).documentos[0].itemId, '0:ren1');
});
test('PDF com senha: perfil trocado antes da senha solta o documento', () => {
  const tipos = P.tiposDoItem(P.novaPasta(CFG), '0:ren1');
  const novo = (cfg) => P.adicionarDocumento(P.novaPasta(cfg), { id: 'd', nome: 'h.pdf', itemId: '0:ren1', tiposDoItem: tipos }).documentos[0];
  assert.equal(novo(CFG).itemId, '0:ren1'); assert.equal(novo(CFG_AUT).itemId, null); assert.equal(novo(CFG_AUT).lugar, 'sugestao');
});
test('dizer o tipo aproveita o que ja foi lido', () => {
  let e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: 'c.jpg', paginas: pag, itemId: '0:id' });
  e = P.aplicarLeitura(e, 'd', { tipo: 'cnh', confianca: 0.6, campos: { nome: 'MARINA EXEMPLO', cpf: '529.982.247-25', endereco: 'RUA X' } }, HOJE);
  assert.equal(e.documentos[0].leitura.tipo, null); assert.deepEqual(e.compradores[0].dados, {});
  e = P.definirTipo(e, 'd', 'cnh', HOJE);
  assert.deepEqual(e.compradores[0].dados, { nome: 'MARINA EXEMPLO', cpf: '529.982.247-25' });
  assert.deepEqual(P.remover(e, 'd').compradores[0].dados, {});
});
test('documento solto pela troca de perfil leva junto os dados que preencheu', () => {
  let e = com(P.novaPasta(CFG), 'd', 'holerite', { nome: 'OUTRA PESSOA', cpf: '529.982.247-25', competencias: ['2026-10'] });
  assert.equal(e.compradores[0].dados.nome, 'OUTRA PESSOA');
  e = P.reconfigurar(e, CFG_AUT);
  assert.deepEqual(e.compradores[0].dados, {}); assert.deepEqual(P.remover(e, 'd').compradores[0].dados, {});
});
test('pasta da versao anterior: holerite conferido sem mes continua conferido', () => {
  const CFG_SERV = { modalidade: 'direta', compradores: [{ perfil: 'serv', civil: 'cas', fgts: false }] };
  const e = com(P.novaPasta(CFG_SERV), 'd', 'holerite', { competencias: [] });
  assert.equal(st(e, 'ren1'), 'duvida');
  delete e.documentos[0].lugar;
  assert.equal(st(e, 'ren1'), 'conferido'); assert.equal(P.oQueFalta(e, 'd'), null);
});
test('girar pelo aviso depois de girar a mao nao passa do ponto', () => {
  let e = P.girarPagina(com(P.novaPasta(CFG), 'd', 'cnh', {}), 'd', 0);
  e = P.girarSugerido(e, [{ arquivo: 'a', indice: 0, rotacao: 90 }]);
  assert.equal(e.documentos[0].paginas[0].rotacao, 90);
});
test('confirmar o tipo de um documento solto mal lido mantem os dados', () => {
  let e = lerDoc(P.novaPasta(CFG), 'd', 'cnh', { nome: 'MARINA EXEMPLO', cpf: '529.982.247-25' }, 0.6);
  e = P.definirTipo(e, 'd', 'cnh', HOJE);
  assert.equal(e.compradores[0].dados.nome, 'MARINA EXEMPLO'); assert.equal('lidos' in e.documentos[0].leitura, false);
});
