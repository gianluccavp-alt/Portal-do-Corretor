const { test } = require('node:test');
const assert = require('node:assert/strict');
const PDFLib = require('../assets/vendor/pdf-lib/pdf-lib.min.js');
const P = require('../assets/documentacao-pasta.js');
const D = require('../assets/documentacao-pdf.js');

const HOJE = '2026-11-08';
const CFG = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }] };
const DOIS = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'cas' }, { perfil: 'aut', civil: 'cas' }] };

// JPEG minimo (8x6) gerado so para teste, sem dado real
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwClRRRXIfQn/9k=', 'base64'));

async function criarPdf(n, w, h, rot) {
  const d = await PDFLib.PDFDocument.create();
  for (let i = 0; i < n; i++) {
    const p = d.addPage([w, h]);
    if (rot) p.setRotation(PDFLib.degrees(rot));
  }
  return new Uint8Array(await d.save());
}
const carregar = (bytes) => PDFLib.PDFDocument.load(bytes);

async function contarBT(pagina) {
  const ctx = pagina.doc.context;
  let refs = pagina.node.Contents();
  if (!refs) return 0;
  const lista = refs instanceof PDFLib.PDFArray ? refs.asArray() : [refs];
  let total = 0;
  for (const r of lista) {
    const s = ctx.lookup(r);
    const txt = Buffer.from(PDFLib.decodePDFRawStream(s).decode()).toString('latin1');
    total += (txt.match(/\bBT\b/g) || []).length;
  }
  return total;
}

const pagJpg = (arq) => [{ arquivo: arq, formato: 'jpg', indice: 0, rotacao: 0, envolvida: false, somenteImagem: true }];
const pagPdf = (arq, n, rot) => Array.from({ length: n }, (_, i) => ({ arquivo: arq, formato: 'pdf', indice: i, rotacao: rot || 0, envolvida: false, somenteImagem: false }));
const com = (e, id, tipo, paginas, campos = {}) =>
  P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.pdf', paginas, qualidade: [] }), id, { tipo, confianca: 0.9, campos }, HOJE);

function estadoCom(dados, cfg) {
  let e = P.novaPasta(cfg || CFG);
  Object.keys(dados).forEach(k => { e = P.editarCampo(e, 0, k, dados[k]); });
  return e;
}

function baseDe(e, arquivos) {
  return { estado: e, arquivos, hojeISO: HOJE, incluirMapa: false };
}

let baseCom2Docs;
function montaBase2() {
  let e = estadoCom({ nome: 'Marina Exemplo' });
  e = com(e, 'a', 'cnh', pagJpg('a'), { cpf: '529.982.247-25' });
  e = com(e, 'b', 'resid', pagPdf('b', 1), { dataEmissao: '2026-10-10' });
  return baseDe(e, { a: JPEG });
}
async function prepara2() {
  baseCom2Docs = montaBase2();
  baseCom2Docs.arquivos.b = await criarPdf(1, 595, 842);
  return baseCom2Docs;
}

async function baseCom(n) {
  let e = estadoCom({ nome: 'Marina Exemplo' });
  for (let i = 0; i < n; i++) e = com(e, 'h' + i, 'holerite', pagJpg('a'), { competencias: ['2026-10'] });
  return baseDe(e, { a: JPEG });
}

async function baseComPdf(w, h, rot) {
  let e = estadoCom({ nome: 'Marina Exemplo' });
  e = com(e, 'p', 'cnh', pagPdf('p', 1, 0), { cpf: '529.982.247-25' });
  return baseDe(e, { p: await criarPdf(1, w, h, rot) });
}

test('seguroWinAnsi mantem portugues e troca o resto', () => assert.equal(D.seguroWinAnsi('São João → 日本'), 'São João ? ??'));
test('nome do arquivo sem CPF nem acento', () => {
  const n = D.nomeArquivo(estadoCom({ nome: 'Marina Éxemplo', cpf: '529.982.247-25' }));
  assert.equal(n, 'Pasta-Marina-Exemplo-Tabela-Direta.pdf');
});
test('nome de arquivo sem nome do cliente', () => assert.equal(D.nomeArquivo(estadoCom({})), 'Pasta-do-cliente-Tabela-Direta.pdf'));
test('uma pagina de resumo e os documentos', async () => {
  const d = await carregar(await D.montar(PDFLib, await prepara2()));
  assert.equal(d.getPageCount(), 3);
});
test('resumo longo vira duas paginas e indice continua certo', async () => {
  const d = await carregar(await D.montar(PDFLib, await baseCom(45)));
  assert.equal(d.getPageCount(), 47);
  assert.ok(await contarBT(d.getPage(1)) > 0);
});
test('documento compartilhado entra uma vez', () => {
  const e = com(P.novaPasta(DOIS), 'c', 'cert_casamento', pagJpg('a'), {});
  assert.equal(D.ordemDocumentos(e, HOJE).length, 1);
});
test('ordem: comprador 1, comprador 2, a classificar por ultimo', () => {
  let e = P.editarCampo(P.novaPasta(DOIS), 1, 'cpf', '529.982.247-25');
  e = com(e, 'x', null, pagJpg('a'), {});
  e = com(e, 'b', 'cnh', pagJpg('a'), { cpf: '529.982.247-25' });
  e = P.editarCampo(e, 0, 'cpf', '111.444.777-35');
  e = com(e, 'a', 'cnh', pagJpg('a'), { cpf: '111.444.777-35' });
  assert.deepEqual(D.ordemDocumentos(e, HOJE).map(d => d.id), ['a', 'b', 'x']);
});
test('pagina em pe vira A4 em pe e deitada vira A4 deitado', async () => {
  const d = await carregar(await D.montar(PDFLib, await baseComPdf(841, 595, 0)));
  const { width, height } = d.getPage(1).getSize();
  assert.ok(width > height);
  assert.equal(Math.round(height), 595);
  const e = await carregar(await D.montar(PDFLib, await baseComPdf(595, 841, 0)));
  assert.ok(e.getPage(1).getSize().height > e.getPage(1).getSize().width);
});
test('rotacao do PDF de origem e respeitada', async () => {
  const d = await carregar(await D.montar(PDFLib, await baseComPdf(595, 841, 90)));
  const { width, height } = d.getPage(1).getSize();
  assert.ok(width > height);
});
test('rotacao do corretor soma a do original', async () => {
  const b = await baseComPdf(595, 841, 0);
  b.estado.documentos[0].paginas[0].rotacao = 270;
  const d = await carregar(await D.montar(PDFLib, b));
  assert.ok(d.getPage(1).getSize().width > d.getPage(1).getSize().height);
});
test('posicionar compensa a rotacao', () => {
  assert.deepEqual(D.posicionar(100, 50, 90, 10, 20, 2), { x: 10, y: 220, rotate: -90 });
  assert.deepEqual(D.posicionar(100, 50, 180, 10, 20, 2), { x: 210, y: 120, rotate: -180 });
  assert.deepEqual(D.posicionar(100, 50, 270, 10, 20, 2), { x: 110, y: 20, rotate: -270 });
  assert.deepEqual(D.posicionar(100, 50, 0, 10, 20, 2), { x: 10, y: 20, rotate: 0 });
});
test('sem mapa quando nao pediu', async () => {
  const d = await carregar(await D.montar(PDFLib, { ...(await prepara2()), incluirMapa: false }));
  assert.equal(d.catalog.get(PDFLib.PDFName.of('PortalDocCliente')), undefined);
});
test('cada pagina de documento tem rodape e arquivo ausente falha', async () => {
  const b = await prepara2();
  const d = await carregar(await D.montar(PDFLib, b));
  assert.ok(await contarBT(d.getPage(1)) > 0);
  assert.ok(await contarBT(d.getPage(2)) > 0);
  await assert.rejects(D.montar(PDFLib, { ...b, arquivos: {} }));
});
test('constantes', () => {
  assert.deepEqual(D.A4, [595.28, 841.89]);
  assert.equal(D.FAIXA_RODAPE, 24);
  assert.equal(D.LIMITE_BYTES, 10485760);
});
test('endereco de 90 caracteres quebra em 2 linhas sem reticencias (dois compradores)', async () => {
  const end = 'Avenida Exemplo das Palmeiras Douradas, 1234, Bloco C, apto 502, Bairro Jardim Fictício, Cidade Modelo';
  const endereco = end.slice(0, 90);
  assert.equal(endereco.length, 90);
  const pdf = await PDFLib.PDFDocument.create();
  const fonte = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const larguraBox = (595.28 - 72 - 12) / 2;
  const max = larguraBox - 20 - 40 - 10;
  const linhas = D.quebrarValor(fonte, 8.5, endereco, max, larguraBox - 20);
  assert.equal(linhas.length, 2);
  linhas.forEach(l => assert.ok(!l.endsWith('...')));
  assert.equal(linhas.join(' '), endereco);
  // e o PDF com dois compradores e esse endereco monta normalmente
  let e = P.editarCampo(P.novaPasta(DOIS), 0, 'endereco', endereco);
  e = P.editarCampo(e, 1, 'endereco', endereco);
  const d = await carregar(await D.montar(PDFLib, baseDe(e, {})));
  assert.equal(d.getPageCount(), 1);
});
