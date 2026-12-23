const { test } = require('node:test');
const assert = require('node:assert/strict');
const U = require('../assets/documentacao-ui.js');
const P = require('../assets/documentacao-pasta.js');

const CFG = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: false }] };
const DOIS = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'aut', civil: 'cas' }] };

test('esc neutraliza HTML', () => assert.equal(U.esc('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;'));
test('tabela marca a escolhida', () => {
  const h = U.telaTabela(P.novaPasta(CFG));
  assert.match(h, /class="tile on"[^>]*aria-pressed="true"[\s\S]*Tabela Direta/);
});
test('compradores mostra 5 perfis por comprador', () => assert.equal((U.telaCompradores(P.novaPasta(DOIS)).match(/data-a="perfil"/g) || []).length, 10));
test('inicio oferece montar e continuar', () => {
  const h = U.telaInicio();
  assert.match(h, /data-a="comecar"/);
  assert.match(h, /Continuar uma pasta baixada/);
});
test('voltar no desktop sai da configuracao num toque so', () => {
  assert.equal(U.telaAnterior('compradores', true), 'inicio');
  assert.equal(U.telaAnterior('tabela', true), 'inicio');
  assert.equal(U.telaAnterior('documentos', true), 'compradores');
});
test('voltar no celular anda um passo', () => {
  assert.equal(U.telaAnterior('compradores', false), 'tabela');
  assert.equal(U.telaAnterior('tabela', false), 'inicio');
  assert.equal(U.telaAnterior('ferramentas', false), 'inicio');
});

// ---------- tela de documentos e conferencia ----------
const opts = { hojeISO: '2026-11-08', avisos: [], lendo: null, tamanhoBytes: 0 };
const pagJ = [{ arquivo: 'a', formato: 'jpg', indice: 0, rotacao: 0, envolvida: false, somenteImagem: true }];
const comLeitura = (leitura, cfg = CFG, tipo = 'cnh') => {
  let e = P.adicionarDocumento(P.novaPasta(cfg), { id: 'd', nome: 'doc.jpg', paginas: pagJ, qualidade: [] });
  return P.aceitarSugestao(P.aplicarLeitura(e, 'd', { tipo, confianca: 0.9, campos: leitura }, opts.hojeISO), 'd');
};
const docDe = (cfg) => comLeitura({}, cfg, 'cert_casamento').documentos[0];

test('vazio lista o que pedir antes de anexar', () => { const h = U.telaDocumentos(P.novaPasta(CFG), opts); assert.match(h, /Comprovante de residência/); assert.match(h, /t-falta/); });
test('nome malicioso nao vira HTML', () => {
  const e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: '<img src=x onerror=1>.jpg', paginas: [], qualidade: [] });
  const h = U.telaDocumentos(e, opts) + U.conferir(e.documentos[0], e);
  assert.equal(h.includes('<img src=x'), false);
});
test('nome malicioso de documento a classificar nao vira HTML', () => {
  let e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: '<img src=x onerror=1>.jpg', paginas: pagJ, qualidade: [] });
  e = P.aplicarLeitura(e, 'd', { tipo: null, confianca: 0, campos: {} }, opts.hojeISO);
  const h = U.telaDocumentos(e, opts) + U.conferir(e.documentos[0], e);
  assert.equal(h.includes('<img src=x'), false);
  assert.match(h, /&lt;img src=x/);
});
test('texto lido malicioso nao vira HTML', () => {
  const e = comLeitura({ nome: '<b onclick=1>', empregador: '<i onmouseover=1>' });
  e.compradores[0].dados.nome = '<b onclick=1>';
  const h = U.telaDocumentos(e, opts) + U.conferir(e.documentos[0], e);
  assert.equal(h.includes('<b onclick'), false);
  assert.equal(h.includes('<i onmouseover'), false);
});
test('aviso de qualidade aparece com o nome do arquivo e Usar assim', () => {
  const h = U.telaDocumentos(P.novaPasta(CFG), { ...opts, avisos: [{ nome: 'a.jpg', titulo: 'Foto escura', texto: 't' }] });
  assert.match(h, /Foto escura/); assert.match(h, /a\.jpg/); assert.match(h, /Usar assim/); assert.match(h, /data-a="usar-assim"/);
});
test('aviso de qualidade escapa o nome', () => {
  const h = U.telaDocumentos(P.novaPasta(CFG), { ...opts, avisos: [{ nome: '<s>x.jpg', titulo: '<u>t', texto: '<p>t' }] });
  assert.equal(/<s>x|<u>t|<p>t/.test(h), false);
});
test('Associativo mostra aviso provisorio', () => {
  const h = U.telaDocumentos(P.novaPasta({ modalidade: 'assoc', compradores: [{ perfil: 'assal', civil: 'solt' }] }), opts);
  assert.match(h, /em validação/); assert.match(h, /Regra do Associativo em validação\. Esta lista ainda é uma proposta\./);
});
test('outras tabelas nao mostram o aviso do Associativo', () => assert.equal(/em validação/.test(U.telaDocumentos(P.novaPasta(CFG), opts)), false));
test('avisos gerais aparecem na tela, recolhidos', () => {
  const h = U.telaDocumentos(P.novaPasta(CFG), opts);
  assert.match(h, /FID/); assert.match(h, /<details(?![^>]*\bopen\b)/);
});
test('nao usa a palavra aprovado', () => assert.equal(/aprovad/i.test(U.telaDocumentos(P.novaPasta(CFG), opts)), false));
test('conferir com dois compradores oferece Dos dois', () => assert.match(U.conferir(docDe(DOIS), P.novaPasta(DOIS)), /Dos dois/));
test('conferir com um comprador nao pergunta de quem e', () => assert.equal(/Dos dois|De quem é/.test(U.conferir(docDe(CFG), comLeitura({}, CFG, 'cert_casamento'))), false));
test('conferir mostra pagina atual e os tres ajustes', () => {
  const e = comLeitura({}, CFG, 'cert_casamento');
  const h = U.conferir(e.documentos[0], e, { pagina: 0 });
  assert.match(h, /Página 1 de 1/); assert.match(h, /Girar/); assert.match(h, /Tirar página/); assert.match(h, /Dividir em dois/);
});
test('conferir mostra a previa quando existe', () => {
  const e = comLeitura({}, CFG, 'cert_casamento');
  assert.match(U.conferir(e.documentos[0], e, { pagina: 0, previaUrl: 'blob:http://x/abc' }), /<img[^>]+src="blob:http:\/\/x\/abc"/);
});
test('conferir nao aceita url de previa fora de blob', () => {
  const e = comLeitura({}, CFG, 'cert_casamento');
  assert.equal(/javascript:/.test(U.conferir(e.documentos[0], e, { pagina: 0, previaUrl: 'javascript:alert(1)' })), false);
});
test('dividir fica desligado na primeira pagina', () => {
  const e = comLeitura({}, CFG, 'cert_casamento');
  assert.match(U.conferir(e.documentos[0], e, { pagina: 0 }), /data-a="dividir"[^>]*disabled/);
});
test('conferir mostra o motivo da duvida', () => {
  const e = comLeitura({}, { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }] }, 'cert_casamento');
  assert.match(U.conferir(e.documentos[0], e, { pagina: 0 }), /Confirme se a certidão está atualizada/);
});
test('conferir de documento sem tipo pede para escolher', () => {
  let e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: 'IMG_1.jpg', paginas: pagJ, qualidade: [] });
  e = P.aplicarLeitura(e, 'd', { tipo: null, confianca: 0, campos: {} }, opts.hojeISO);
  const h = U.conferir(e.documentos[0], e, { pagina: 0 });
  assert.match(h, /Não consegui identificar/); assert.match(h, /Outro documento/);
});
test('lista mostra o que esta sendo lido', () => {
  const e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: 'foto.jpg', paginas: [], qualidade: [] });
  assert.match(U.telaDocumentos(e, { ...opts, lendo: { feitos: 1, total: 2 } }), /Lendo 1 arquivo[\s\S]*1 de 2/);
});
test('documento a classificar aparece na lista', () => {
  let e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'd', nome: 'IMG_2041.jpg', paginas: pagJ, qualidade: [] });
  e = P.aplicarLeitura(e, 'd', { tipo: null, confianca: 0, campos: {} }, opts.hojeISO);
  assert.match(U.telaDocumentos(e, opts), /A classificar[\s\S]*IMG_2041\.jpg/);
});
test('mostra o tamanho estimado do PDF', () => assert.match(U.telaDocumentos(P.novaPasta(CFG), { ...opts, tamanhoBytes: 3.1 * 1048576 }), /3,1 MB de 10 MB/));
test('input aceita pdf, imagens e office, varios de uma vez', () => {
  const h = U.telaDocumentos(P.novaPasta(CFG), opts);
  assert.match(h, /<input[^>]*type="file"[^>]*multiple/);
  assert.match(h, /accept="\.pdf,image\/\*,\.doc,\.docx,\.xls,\.xlsx,\.ppt,\.pptx"/);
});
test('mensagem de erro por tipo de falha', () => {
  ['senha', 'antigo', 'heic', 'vazio', 'corrompido', 'desconhecido', 'grande', 'paginas'].forEach(k => assert.ok(U.mensagemErro(k, 'a.pdf').texto.length > 10, k));
  assert.match(U.mensagemErro('antigo', 'a.doc').texto, /\.docx.*\.xlsx.*\.pptx.*PDF/);
});
test('mensagem de erro escapa o nome ao entrar na lista', () => {
  const h = U.telaDocumentos(P.novaPasta(CFG), { ...opts, avisos: [{ nome: '<i>x', ...U.mensagemErro('vazio', '<i>x'), erro: true }] });
  assert.equal(h.includes('<i>x'), false);
});
test('conferir mostra o aviso de divisao e escapa', () => {
  const e = comLeitura({}, CFG, 'cert_casamento');
  const h = U.conferir(e.documentos[0], e, { pagina: 0, info: 'Dividido <b>x</b>' });
  assert.match(h, /Dividido &lt;b&gt;x&lt;\/b&gt;/);
});

// ---------- resumo, baixar e retomada ----------
const HOJE = '2026-11-08';
const comDoc = (e, id, tipo, campos = {}) => P.aceitarSugestao(P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.jpg', paginas: pagJ, qualidade: [] }), id, { tipo, confianca: 0.9, campos }, HOJE), id);
const pastaCompleta = (() => {
  let e = P.novaPasta(CFG);
  e = comDoc(e, 'a', 'cnh', { nome: 'Marina Exemplo', cpf: '529.982.247-25' });
  e = comDoc(e, 'b', 'resid', { dataEmissao: '2026-10-10' });
  e = comDoc(e, 'c', 'holerite', { competencias: ['2026-10'] });
  e = comDoc(e, 'd2', 'holerite', { competencias: ['2026-09'] });
  e = comDoc(e, 'x', 'extrato', { competencias: ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'] });
  e = comDoc(e, 'n', 'cert_nascimento', {});
  return P.confirmar(e, 'n', {});
})();

test('pasta completa do teste nao tem pendencia', () => assert.equal(P.pendencias(pastaCompleta, HOJE).length, 0));
test('resumo mostra a origem de cada campo', () => assert.match(U.telaResumo(comLeitura({ nome: 'Marina Exemplo' })), /Lido da CNH/));
test('resumo marca o campo digitado a mao', () => assert.match(U.telaResumo(P.editarCampo(P.novaPasta(CFG), 0, 'rg', '123')), /Digitado por você/));
test('tabela no resumo e somente leitura', () => assert.match(U.telaResumo(P.novaPasta(CFG)), /id="r-tabela"[^>]*readonly/));
test('valor com aspas nao quebra o campo', () => assert.equal(U.telaResumo(P.editarCampo(P.novaPasta(CFG), 0, 'nome', 'a" onfocus="x')).includes('onfocus="x"'), false));
test('dados da venda escapam aspas', () => assert.equal(U.telaResumo(P.editarVenda(P.novaPasta(CFG), 'unidade', 'a" onfocus="x')).includes('onfocus="x"'), false));
test('resumo com dois compradores tem dois blocos', () => assert.equal((U.telaResumo(P.novaPasta(DOIS)).match(/<h2[^>]*>Comprador \d/g) || []).length, 2));
test('baixar lista pendencias e permite seguir', () => {
  const h = U.telaBaixar(P.novaPasta(CFG), { hojeISO: HOJE, tamanhoBytes: 1 });
  assert.match(h, /Baixar mesmo assim/); assert.match(h, /Voltar e resolver/);
});
test('pasta completa nao fala em pendencia', () => {
  const h = U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1 });
  assert.equal(/pendência/.test(h), false);
  assert.match(h, /Baixar PDF da pasta/);
});
test('acima do limite avisa e mostra o tamanho real', () => {
  const h = U.telaBaixar(P.novaPasta(CFG), { hojeISO: HOJE, tamanhoBytes: 11e6, excedeu: true });
  assert.match(h, /não coube em 10 MB/); assert.match(h, /10,5 MB/); assert.match(h, /Baixar mesmo assim/);
});
test('gerando mostra estado de espera', () => assert.match(U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, gerando: true }), /disabled[^>]*aria-busy="true"|aria-busy="true"[^>]*disabled/));
test('erro ao gerar aparece', () => assert.match(U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, erro: 'Falhou <b>x</b>' }), /Falhou &lt;b&gt;x&lt;\/b&gt;/));
test('sucesso avisa que os documentos somem', () => {
  const h = U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, baixado: true });
  assert.match(h, /Pasta baixada/); assert.match(h, /os documentos somem do aparelho/); assert.match(h, /Montar outra pasta/);
});
test('reanexar parcial nunca substitui sem perguntar', () => {
  assert.equal(U.decidirRetomada(false, true), 'restaurar');
  assert.equal(U.decidirRetomada(true, true), 'confirmar');
  assert.equal(U.decidirRetomada(true, false), 'documento-comum');
  assert.equal(U.decidirRetomada(false, false), 'documento-comum');
});
test('pasta em andamento: documento ou dado digitado', () => {
  assert.equal(U.pastaEmAndamento(P.novaPasta(CFG)), false);
  assert.equal(U.pastaEmAndamento(P.editarCampo(P.novaPasta(CFG), 0, 'rg', '1')), true);
  assert.equal(U.pastaEmAndamento(P.editarVenda(P.novaPasta(CFG), 'corretor', 'Ana')), true);
  assert.equal(U.pastaEmAndamento(pastaCompleta), true);
});
test('sucesso oferece baixar de novo', () => {
  const h = U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, baixado: true });
  assert.match(h, /data-a="rebaixar"[^>]*>Baixar de novo/);
});
test('pasta restaurada abre a tela normal de baixar, nao o sucesso', () => {
  const h = U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, baixado: false });
  assert.equal(/Pasta baixada/.test(h), false);
  assert.match(h, /Baixar PDF da pasta/);
});

test('I3: com leitura em andamento o botao de gerar fica bloqueado e diz quantos faltam', () => {
  const h = U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, lendo: 2 });
  assert.match(h, /<button[^>]*data-a="gerar"[^>]*disabled/);
  assert.match(h, /Ainda lendo 2 arquivos/);
  assert.match(U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1, lendo: 1 }), /Ainda lendo 1 arquivo\b/);
  assert.equal(/Ainda lendo/.test(U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1 })), false);
});

test('I6: baixar lista o nao classificado sem o nome do arquivo', () => {
  let e = P.adicionarDocumento(pastaCompleta, { id: 'q', nome: 'CPF 529.982.247-25.pdf', paginas: pagJ, qualidade: [] });
  e = P.aplicarLeitura(e, 'q', { tipo: null, confianca: 0, campos: {} }, HOJE);
  const h = U.telaBaixar(e, { hojeISO: HOJE, tamanhoBytes: 1 });
  assert.match(h, /Documento não classificado 1/);
  assert.equal(h.includes('529.982'), false);
  assert.match(h, /Baixar mesmo assim/);
});
test('I7: frase de retomar so aparece quando o PDF leva o mapa', () => {
  assert.equal(/reanexar este PDF/.test(U.telaBaixar(pastaCompleta, { hojeISO: HOJE, tamanhoBytes: 1 })), false);
  assert.match(U.telaBaixar(P.novaPasta(CFG), { hojeISO: HOJE, tamanhoBytes: 1 }), /reanexar este PDF/);
});
const AUT_D = { modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'solt', fgts: false }] };
test('I9: opcao informal aparece so para autonomo na Direta', () => {
  for (const f of [U.telaCompradores, U.telaConfigurar]) {
    assert.match(f(P.novaPasta(AUT_D)), /Renda 100% informal\?/);
    assert.match(f(P.novaPasta(AUT_D)), /data-a="informal"/);
    assert.equal(/Renda 100% informal\?/.test(f(P.novaPasta(CFG))), false);
    assert.equal(/Renda 100% informal\?/.test(f(P.novaPasta({ ...AUT_D, modalidade: 'invest' }))), false);
  }
});
test('I10: desktop tem caminho de volta para a configuracao', () => assert.match(U.telaDocumentos(P.novaPasta(CFG), opts), /data-a="voltar"[^>]*>Trocar tabela ou compradores/));
