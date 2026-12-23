const { test } = require('node:test');
const assert = require('node:assert/strict');
const PDFLib = require('../assets/vendor/pdf-lib/pdf-lib.min.js');
const P = require('../assets/documentacao-pasta.js');
const D = require('../assets/documentacao-pdf.js');

// ciclo completo com dados ficticios: anexar, baixar parcial, retomar, editar e gerar de novo
const HOJE = '2026-11-08';
const CPF1 = '529.982.247-25', CPF2 = '111.444.777-35';
const CFG = {
  modalidade: 'direta',
  compradores: [
    { perfil: 'aut', civil: 'cas', fgts: true, informal: true },
    { perfil: 'assal', civil: 'viu', fgts: false, informal: false }
  ]
};

async function pdfDe(n) {
  const d = await PDFLib.PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([400, 600]);
  return new Uint8Array(await d.save());
}
const pags = (arq, ini, n) => Array.from({ length: n }, (_, i) => ({ arquivo: arq, formato: 'pdf', indice: ini + i, rotacao: 0, envolvida: false, somenteImagem: false }));
const anexar = (e, id, tipo, paginas, campos = {}) =>
  P.aceitarSugestao(P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.pdf', paginas, qualidade: [] }), id, { tipo, confianca: 0.9, campos }, HOJE), id);

// o que precisa sobreviver: identidade, lugar no checklist, leitura e numero de paginas
const conjunto = (e) => e.documentos.map(d => ({
  id: d.id, itemId: d.itemId, compradores: d.compradores, tipo: d.leitura && d.leitura.tipo,
  competencias: d.leitura ? d.leitura.competencias : [], confirmado: d.confirmado, paginas: d.paginas.length
})).sort((a, b) => a.id.localeCompare(b.id));

const totalPaginas = (e) => e.documentos.reduce((n, d) => n + d.paginas.length, 0);

async function geracao(e, arquivos) {
  const bytes = await D.montar(PDFLib, { estado: e, arquivos, hojeISO: HOJE, incluirMapa: true });
  return { bytes, r: await D.restaurar(PDFLib, bytes), paginas: (await PDFLib.PDFDocument.load(bytes)).getPageCount() };
}

test('anexar, PDF parcial, restaurar, editar e gerar de novo nao perde nada', async () => {
  let e = P.novaPasta(CFG);
  e = P.editarCampo(e, 0, 'cpf', CPF1);
  e = P.editarCampo(e, 1, 'cpf', CPF2);
  e = P.editarVenda(e, 'unidade', 'Bloco A, 105');
  e = anexar(e, 'd1', 'cnh', pags('a', 0, 1), { cpf: CPF1, nome: 'Marina Exemplo' });
  e = anexar(e, 'd2', 'fgts', pags('a', 1, 1), { cpf: CPF1 });
  e = anexar(e, 'd3', 'extrato', pags('a', 2, 2), { cpf: CPF1, competencias: ['2026-09', '2026-10'] });
  e = anexar(e, 'd4', 'cert_casamento', pags('a', 4, 1));
  e = P.confirmar(e, 'd4', {});
  e = anexar(e, 'd5', 'holerite', pags('a', 5, 1), { cpf: CPF2, competencias: ['2026-10'] });
  e = anexar(e, 'd6', null, pags('a', 6, 1));
  const arquivos = { a: await pdfDe(7) };

  assert.equal(e.documentos.find(d => d.id === 'd2').itemId, '0:fgts');
  assert.equal(e.documentos.find(d => d.id === 'd5').itemId, '1:ren1');

  // primeira ida e volta
  const g1 = await geracao(e, arquivos);
  assert.deepEqual(g1.r.estado.config, CFG);
  assert.deepEqual(conjunto(g1.r.estado), conjunto(e));
  assert.equal(g1.r.estado.venda.unidade, 'Bloco A, 105');
  assert.equal(g1.r.estado.compradores[0].dados.nome, 'Marina Exemplo');
  assert.deepEqual(P.pendencias(g1.r.estado, HOJE), P.pendencias(e, HOJE));
  assert.deepEqual(D.ordemDocumentos(g1.r.estado, HOJE).map(d => d.id).sort(), ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']);

  // editar a pasta retomada: novo anexo, giro, remocao e dado digitado
  let f = g1.r.estado;
  f = P.editarCampo(f, 1, 'telefone', '(00) 00000-0000');
  f = anexar(f, 'd7', 'ir', pags('b', 0, 2), { cpf: CPF1 });
  f = P.girarPagina(f, 'd1', 0);
  f = P.remover(f, 'd5');
  const arquivos2 = { ...g1.r.arquivos, b: await pdfDe(2) };

  // segunda ida e volta
  const g2 = await geracao(f, arquivos2);
  assert.deepEqual(g2.r.estado.config, CFG);
  assert.deepEqual(conjunto(g2.r.estado), conjunto(f));
  assert.equal(g2.r.estado.compradores[1].dados.telefone, '(00) 00000-0000');
  assert.equal(totalPaginas(g2.r.estado), totalPaginas(f));
  assert.equal(g2.paginas, 1 + totalPaginas(f)); // 1 pagina de resumo + os documentos

  // e o PDF final, sem mapa, ainda traz cada pagina uma vez
  const fim = await PDFLib.PDFDocument.load(await D.montar(PDFLib, { estado: g2.r.estado, arquivos: g2.r.arquivos, hojeISO: HOJE, incluirMapa: false }));
  assert.equal(fim.getPageCount(), g2.paginas);
});
