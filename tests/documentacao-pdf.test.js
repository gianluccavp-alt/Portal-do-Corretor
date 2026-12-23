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
  P.aceitarSugestao(P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.pdf', paginas, qualidade: [] }), id, { tipo, confianca: 0.9, campos }, HOJE), id);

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

// ---------- Task 6: pasta parcial e limite de 10 MB ----------

const { PDFName, PDFHexString } = PDFLib;

// JPEG valido com lixo apos o EOI, so para atingir um tamanho em bytes
function jpegDeTamanho(n) {
  const out = new Uint8Array(Math.max(n, JPEG.length));
  out.set(JPEG);
  return out;
}
const jpegPequeno = JPEG;

async function mkBase() {
  const b = await prepara2();
  return { ...b, incluirMapa: false };
}

async function mkBaseComTexto() {
  const b = await mkBase();
  const e = JSON.parse(JSON.stringify(b.estado));
  e.texto = 'TEXTO-BRUTO-ESTADO';
  e.compradores[0].texto = 'TEXTO-BRUTO-COMPRADOR';
  e.documentos[0].textoOcr = 'TEXTO-BRUTO-DOC';
  e.documentos[0].leitura.texto = 'TEXTO-BRUTO-LEITURA';
  e.documentos[0].paginas[0].texto = 'TEXTO-BRUTO-PAGINA';
  return { ...b, estado: e };
}

function baseGrandeImagem(n) {
  let e = estadoCom({ nome: 'Marina Exemplo' });
  e = com(e, 'g', 'cnh', pagJpg('g'), { cpf: '529.982.247-25' });
  return baseDe(e, { g: jpegDeTamanho(n) });
}

async function baseMistaGrande() {
  let e = estadoCom({ nome: 'Marina Exemplo' });
  e = com(e, 'g', 'cnh', pagJpg('g'), { cpf: '529.982.247-25' });
  e = com(e, 'p', 'resid', pagPdf('p', 1), { dataEmissao: '2026-10-10' });
  return baseDe(e, { g: jpegDeTamanho(11 * 1048576), p: await criarPdf(1, 595, 842) });
}

const pdfComum = (n) => criarPdf(n, 595, 842);

async function pdfComMapa(json) {
  const d = await PDFLib.PDFDocument.create();
  d.addPage([595, 842]);
  d.catalog.set(PDFName.of('PortalDocCliente'), PDFHexString.fromText(json));
  return new Uint8Array(await d.save());
}

test('mapa volta com a pasta inteira', async () => {
  const base = await mkBase();
  const r = await D.restaurar(PDFLib, await D.montar(PDFLib, { ...base, incluirMapa: true }));
  assert.deepEqual(r.estado.config, base.estado.config);
  assert.equal(r.estado.compradores[0].dados.nome, 'Marina Exemplo');
  assert.equal(r.estado.documentos.length, base.estado.documentos.length);
  assert.ok(r.estado.documentos[0].paginas[0].envolvida);
});
test('resumo nao volta como documento', async () => {
  const base = await mkBase();
  const r = await D.restaurar(PDFLib, await D.montar(PDFLib, { ...base, incluirMapa: true }));
  const d = await D.montar(PDFLib, { estado: r.estado, arquivos: r.arquivos, hojeISO: HOJE, incluirMapa: false });
  assert.equal((await carregar(d)).getPageCount(), (await carregar(await D.montar(PDFLib, { ...base, incluirMapa: false }))).getPageCount());
});
test('rodape nao acumula em duas geracoes', async () => {
  const base = await mkBase();
  let b = await D.montar(PDFLib, { ...base, incluirMapa: true });
  const g1 = await contarBT((await carregar(b)).getPage(1));
  assert.ok(g1 > 0);
  for (let i = 0; i < 2; i++) {
    const r = await D.restaurar(PDFLib, b);
    b = await D.montar(PDFLib, { estado: r.estado, arquivos: r.arquivos, hojeISO: HOJE, incluirMapa: true });
  }
  assert.equal(await contarBT((await carregar(b)).getPage(1)), g1);
});
test('pagina restaurada nao encolhe', async () => {
  const base = await mkBase();
  const a = await D.montar(PDFLib, { ...base, incluirMapa: true });
  const r = await D.restaurar(PDFLib, a);
  const b = await D.montar(PDFLib, { estado: r.estado, arquivos: r.arquivos, hojeISO: HOJE, incluirMapa: false });
  assert.deepEqual((await carregar(b)).getPage(1).getSize(), (await carregar(a)).getPage(1).getSize());
});
test('PDF comum nao restaura', async () => assert.equal(await D.restaurar(PDFLib, await pdfComum(1)), null));
test('mapa corrompido e tratado como PDF comum', async () => assert.equal(await D.restaurar(PDFLib, await pdfComMapa('{quebrado')), null));
test('mapa nao guarda texto lido', async () => {
  const base = await mkBaseComTexto();
  const bytes = await D.montar(PDFLib, { ...base, incluirMapa: true });
  const r = await D.restaurar(PDFLib, bytes);
  assert.equal(JSON.stringify(r.estado).includes('TEXTO-BRUTO'), false);
  // nem no proprio mapa gravado
  const d = await carregar(bytes);
  assert.equal(d.catalog.lookup(PDFName.of('PortalDocCliente')).decodeText().includes('TEXTO-BRUTO'), false);
});
test('mapa guarda a leitura estruturada que o resumo usa', async () => {
  const base = await mkBase();
  const r = await D.restaurar(PDFLib, await D.montar(PDFLib, { ...base, incluirMapa: true }));
  assert.deepEqual(r.estado.documentos[0].leitura, base.estado.documentos[0].leitura);
  assert.deepEqual(r.estado.compradores[0].origemDoc, base.estado.compradores[0].origemDoc);
  assert.deepEqual(r.estado.compradores[0].origem, base.estado.compradores[0].origem);
});
test('sem compressao quando ja cabe', async () => {
  const base = await mkBase();
  const r = await D.comprimirAteCaber(PDFLib, base, async () => { throw new Error('nao deveria'); });
  assert.equal(r.nivel, null);
  assert.equal(r.excedeu, false);
});
test('desce os niveis ate caber', async () => {
  const niveis = [];
  const base = baseGrandeImagem(11 * 1048576);
  const r = await D.comprimirAteCaber(PDFLib, base, async (p, n) => { niveis.push(n); return jpegDeTamanho(n === 1 ? 1000 : 11 * 1048576); });
  assert.equal(r.nivel, 1);
  assert.equal(r.excedeu, false);
  assert.deepEqual(niveis, [0, 1]);
  assert.equal(base.arquivos.g.length, 11 * 1048576); // arquivos do chamador intactos
});
test('avisa quando nem o ultimo nivel cabe', async () => {
  const r = await D.comprimirAteCaber(PDFLib, baseGrandeImagem(11 * 1048576), async () => jpegDeTamanho(11 * 1048576));
  assert.equal(r.excedeu, true);
  assert.equal(r.nivel, 2);
  assert.ok(r.bytes.length > D.LIMITE_BYTES);
});
test('so recomprime paginas de imagem', async () => {
  const vistos = [];
  await D.comprimirAteCaber(PDFLib, await baseMistaGrande(), async (p) => { vistos.push(p); return jpegPequeno; });
  assert.ok(vistos.length > 0);
  assert.ok(vistos.every(p => p.somenteImagem));
});
test('niveis de compressao', () => assert.deepEqual(D.NIVEIS, [{ maxLado: 2000, q: 0.82 }, { maxLado: 1600, q: 0.72 }, { maxLado: 1300, q: 0.6 }]));
test('estimarBytes soma arquivos distintos mais 2 KB por pagina', async () => {
  const e = (await baseCom(3)).estado;
  assert.equal(D.estimarBytes(e, { a: JPEG }), JPEG.length + 3 * 2048);
});
test('formatarMB', () => assert.equal(D.formatarMB(7130316), '6,8 MB'));

test('PDF de varias paginas so de imagem: cada pagina recomprimida com o proprio arquivo', async () => {
  const src = await PDFLib.PDFDocument.create();
  for (let i = 0; i < 3; i++) src.addPage([595, 842]);
  const ruido = new Uint8Array(11 * 1048576);
  for (let i = 0; i < ruido.length; i += 65536) crypto.getRandomValues(ruido.subarray(i, Math.min(i + 65536, ruido.length)));
  src.getPage(0).node.set(PDFName.of('Contents'), src.context.register(src.context.flateStream(ruido)));
  const bytes = new Uint8Array(await src.save());
  const paginas = [0, 1, 2].map(i => ({ arquivo: 'scan', formato: 'pdf', indice: i, rotacao: 0, envolvida: false, somenteImagem: true }));
  let e = estadoCom({ nome: 'Marina Exemplo' });
  e = com(e, 's', 'cnh', paginas, { cpf: '529.982.247-25' });
  const entrada = baseDe(e, { scan: bytes });
  const chamadas = [];
  const r = await D.comprimirAteCaber(PDFLib, entrada, async (p, n) => { chamadas.push([p.indice, n]); return jpegDeTamanho(JPEG.length + 100 * (p.indice + 1)); });
  assert.deepEqual(chamadas, [[0, 0], [1, 0], [2, 0]]);
  assert.equal(r.excedeu, false);
  const d = await carregar(r.bytes);
  const imgs = d.context.enumerateIndirectObjects().filter(([, o]) => o.dict && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
  assert.equal(imgs.length, 3);
  assert.equal(entrada.estado.documentos[0].paginas[1].arquivo, 'scan'); // chamador intacto
  assert.equal(entrada.estado.documentos[0].paginas[1].formato, 'pdf');
});

// ---------- revisao final: retomada e mapa ----------

function todosOsConteudos(doc) {
  let txt = '';
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFLib.PDFRawStream) {
      try { txt += Buffer.from(PDFLib.decodePDFRawStream(o).decode()).toString('latin1') + '\n'; } catch (e) { /* stream que nao e conteudo */ }
    }
  }
  return txt;
}
const contarLinhas = (txt) => (txt.match(/ l\s+S\s+Q/g) || []).length;

test('C1: FGTS volta no mapa e o documento continua no item e no PDF', async () => {
  const cfg = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  let e = com(P.novaPasta(cfg), 'd1', 'fgts', pagPdf('a', 1));
  assert.equal(e.documentos[0].itemId, '0:fgts');
  const a = await D.montar(PDFLib, { ...baseDe(e, { a: await criarPdf(1, 400, 600) }), incluirMapa: true });
  const r = await D.restaurar(PDFLib, a);
  assert.equal(r.estado.config.compradores[0].fgts, true);
  assert.equal(r.estado.documentos[0].itemId, '0:fgts');
  const b = await D.montar(PDFLib, { estado: r.estado, arquivos: r.arquivos, hojeISO: HOJE });
  assert.equal((await carregar(b)).getPageCount(), (await carregar(a)).getPageCount());
});
test('C1: informal volta no mapa', async () => {
  const cfg = { modalidade: 'direta', compradores: [{ perfil: 'aut', civil: 'solt', informal: true }] };
  const a = await D.montar(PDFLib, { ...baseDe(P.novaPasta(cfg), {}), incluirMapa: true });
  assert.equal((await D.restaurar(PDFLib, a)).estado.config.compradores[0].informal, true);
});
test('C1: itemId que nao existe mais e anulado ao restaurar e o documento nao some', async () => {
  const cfg = { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  const e = com(P.novaPasta(cfg), 'd1', 'fgts', pagPdf('a', 1));
  const a = await D.montar(PDFLib, { ...baseDe(e, { a: await criarPdf(1, 400, 600) }), incluirMapa: true });
  // mapa gravado por uma versao que nao guardava o fgts
  const d = await carregar(a);
  const nome = PDFName.of('PortalDocCliente');
  const m = JSON.parse(d.catalog.lookup(nome).decodeText());
  delete m.estado.config.compradores[0].fgts;
  d.catalog.set(nome, PDFHexString.fromText(JSON.stringify(m)));
  const r = await D.restaurar(PDFLib, new Uint8Array(await d.save()));
  assert.equal(r.estado.documentos[0].itemId, null);
  assert.equal(P.aClassificar(r.estado).length, 1);
  assert.deepEqual(D.ordemDocumentos(r.estado, HOJE).map(x => x.id), ['d1']);
});
test('C1: documento com item fora do checklist ainda sai no PDF', () => {
  const e = com(P.novaPasta(CFG), 'd1', 'cnh', pagJpg('a'));
  e.documentos[0].itemId = '0:nao-existe';
  assert.deepEqual(D.ordemDocumentos(e, HOJE).map(x => x.id), ['d1']);
});
test('I3: documento em leitura nao entra no mapa nem volta preso', async () => {
  let e = com(P.novaPasta(CFG), 'd1', 'cnh', pagPdf('a', 1));
  e = P.adicionarDocumento(e, { id: 'd2', nome: 'lendo.pdf', paginas: [], qualidade: [] });
  const a = await D.montar(PDFLib, { ...baseDe(e, { a: await criarPdf(1, 400, 600) }), incluirMapa: true });
  assert.equal((await carregar(a)).catalog.lookup(PDFName.of('PortalDocCliente')).decodeText().includes('lendo.pdf'), false);
  assert.deepEqual((await D.restaurar(PDFLib, a)).estado.documentos.map(d => d.id), ['d1']);
});
test('M2: nome original vai ao mapa sem digitos', async () => {
  const e = P.aplicarLeitura(P.adicionarDocumento(P.novaPasta(CFG), { id: 'd1', nome: 'CPF 529.982.247-25 cliente.pdf', paginas: pagPdf('a', 1), qualidade: [] }), 'd1', { tipo: 'cnh', confianca: 0.9, campos: {} }, HOJE);
  const a = await D.montar(PDFLib, { ...baseDe(e, { a: await criarPdf(1, 400, 600) }), incluirMapa: true });
  const nome = (await D.restaurar(PDFLib, a)).estado.documentos[0].nome;
  assert.equal(/\d/.test(nome), false, nome);
  assert.match(nome, /cliente\.pdf$/);
});
test('M2: nome sem digitos fica como esta', async () => {
  const e = P.aplicarLeitura(P.adicionarDocumento(P.novaPasta(CFG), { id: 'd1', nome: 'holerite-marina.pdf', paginas: pagPdf('a', 1), qualidade: [] }), 'd1', { tipo: 'cnh', confianca: 0.9, campos: {} }, HOJE);
  const a = await D.montar(PDFLib, { ...baseDe(e, { a: await criarPdf(1, 400, 600) }), incluirMapa: true });
  assert.equal((await D.restaurar(PDFLib, a)).estado.documentos[0].nome, 'holerite-marina.pdf');
});
test('I4: girar pagina retomada vale no PDF e nao deixa o rodape antigo', async () => {
  let e = com(P.novaPasta(CFG), 'd1', 'cnh', pagPdf('a', 1));
  const a = await D.montar(PDFLib, { ...baseDe(e, { a: await criarPdf(1, 400, 600) }), incluirMapa: true });
  const r = await D.restaurar(PDFLib, a);
  const g = P.girarPagina(r.estado, 'd1', 0);
  const y = await carregar(await D.montar(PDFLib, { estado: g, arquivos: r.arquivos, hojeISO: HOJE }));
  const t = y.getPage(1).getSize();
  assert.ok(t.width > t.height, 'pagina girada fica deitada');
  // resumo tem varios blocos; a pagina girada so tem os 2 do rodape novo, nenhum dentro do conteudo embutido
  const novoSoRodape = await contarBT(y.getPage(1));
  assert.equal(novoSoRodape, 2);
  const naoGirada = await carregar(await D.montar(PDFLib, { estado: r.estado, arquivos: r.arquivos, hojeISO: HOJE }));
  assert.equal((todosOsConteudos(y).match(/\bBT\b/g) || []).length, (todosOsConteudos(naoGirada).match(/\bBT\b/g) || []).length);
});
test('I4: linha do rodape nao acumula em geracoes', async () => {
  const base = await mkBase();
  const linhasDe = async (bytes) => contarLinhas(todosOsConteudos(await carregar(bytes)));
  let b = await D.montar(PDFLib, { ...base, incluirMapa: true });
  const g1 = await linhasDe(b);
  for (let i = 0; i < 2; i++) {
    const r = await D.restaurar(PDFLib, b);
    b = await D.montar(PDFLib, { estado: r.estado, arquivos: r.arquivos, hojeISO: HOJE, incluirMapa: true });
  }
  assert.equal(await linhasDe(b), g1);
});
test('I6: indice e rodape usam o rotulo, nunca o nome do arquivo', async () => {
  let e = P.adicionarDocumento(P.novaPasta(CFG), { id: 'x', nome: 'CPF 529.982.247-25.pdf', paginas: pagPdf('a', 1), qualidade: [] });
  e = P.aplicarLeitura(e, 'x', { tipo: null, confianca: 0, campos: {} }, HOJE);
  const d = await carregar(await D.montar(PDFLib, baseDe(e, { a: await criarPdf(1, 400, 600) })));
  const hex = (t) => Buffer.from(t, 'latin1').toString('hex').toUpperCase();
  const txt = todosOsConteudos(d);
  assert.ok(txt.includes(hex('Documento não classificado 1')));
  assert.equal(txt.includes(hex('529.982')), false);
});

// ---------- lugar definido pelo corretor ----------
const noItem = (e, id, itemId, tipo, paginas, campos = {}) =>
  P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.pdf', paginas, qualidade: [], itemId }), id, { tipo, confianca: 0.9, campos }, HOJE);
test('a pasta parcial preserva lugar, tipo definido e divergencia', async () => {
  let e = noItem(P.novaPasta(CFG), 'a', '0:civil', 'cnh', pagJpg('a'));
  e = noItem(e, 'b', undefined, 'cnh', pagJpg('a'));
  const r = await D.restaurar(PDFLib, await D.montar(PDFLib, { estado: e, arquivos: { a: JPEG }, hojeISO: HOJE, incluirMapa: true }));
  const pega = (est) => est.documentos.map(d => [d.id, d.lugar, d.tipoDefinido, d.divergencia]);
  assert.deepEqual(pega(r.estado), [['a', 'item', true, 'cnh'], ['b', 'sugestao', false, null]]);
});
test('pasta de versao anterior, sem esses campos, continua conferida', async () => {
  const e = noItem(P.novaPasta(CFG), 'a', undefined, 'cnh', pagJpg('a'), { cpf: '529.982.247-25' });
  ['lugar', 'tipoDefinido', 'divergencia'].forEach(k => { delete e.documentos[0][k]; });
  const r = await D.restaurar(PDFLib, await D.montar(PDFLib, { estado: e, arquivos: { a: JPEG }, hojeISO: HOJE, incluirMapa: true }));
  assert.equal('lugar' in r.estado.documentos[0], false);
  assert.equal(P.checklist(r.estado, HOJE)[0].itens[0].status.estado, 'conferido');
});
test('IR que conta em dois itens sai uma vez no PDF', async () => {
  const C = { modalidade: 'assoc', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };
  const e = noItem(P.novaPasta(C), 'a', '0:ren3', 'ir', pagJpg('a'));
  assert.equal(P.checklist(e, HOJE).flatMap(g => g.itens).filter(i => i.documentos.length).length, 2);
  assert.equal(D.ordemDocumentos(e, HOJE).length, 1);
});
