const { test } = require('node:test');
const assert = require('node:assert/strict');
const PDFLib = require('../assets/vendor/pdf-lib/pdf-lib.min.js');
const F = require('../assets/documentacao-ferramentas.js');

const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwClRRRXIfQn/9k=', 'base64'));
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

async function pdf(n) {
  const d = await PDFLib.PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([300, 400]);
  return new Uint8Array(await d.save());
}
const carregar = (bytes) => PDFLib.PDFDocument.load(bytes);

// pagina 1 com texto, pagina 2 so com uma foto "pesada" (JPEG valido com bytes sobrando depois do fim)
async function pdfMisto() {
  const d = await PDFLib.PDFDocument.create();
  const fonte = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  d.addPage([300, 400]).drawText('Declaracao de teste', { x: 20, y: 300, size: 14, font: fonte });
  const pesado = new Uint8Array(JPEG.length + 200000);
  pesado.set(JPEG);
  const img = await d.embedJpg(pesado);
  d.addPage([300, 400]).drawImage(img, { x: 0, y: 0, width: 300, height: 400 });
  return new Uint8Array(await d.save());
}

test('juntar mantem a ordem e soma paginas', async () => assert.equal((await carregar(await F.juntar(PDFLib, [{ bytes: await pdf(2), formato: 'pdf' }, { bytes: await pdf(1), formato: 'pdf' }]))).getPageCount(), 3));
test('dividir gera um arquivo por trecho', async () => { const a = await F.dividir(PDFLib, await pdf(4), [2]); assert.equal(a.length, 2); assert.equal((await carregar(a[1])).getPageCount(), 2); });
test('cortes fora de ordem, repetidos e invalidos', () => assert.deepEqual(F.gruposDeCorte(5, [3, 1, 3, 0, 9]), [[0, 1], [1, 3], [3, 5]]));
test('sem cortes devolve um grupo', () => assert.deepEqual(F.gruposDeCorte(3, []), [[0, 3]]));
test('comprimir nunca entrega arquivo maior', async () => { const b = await pdf(1); const r = await F.comprimir(PDFLib, b, 1, async () => new Uint8Array(b.length * 5)); assert.equal(r.depois, r.antes); });

test('juntar aceita jpg e png como paginas A4', async () => {
  const r = await carregar(await F.juntar(PDFLib, [{ bytes: JPEG, formato: 'jpg' }, { bytes: PNG, formato: 'png' }, { bytes: await pdf(1), formato: 'pdf' }]));
  assert.equal(r.getPageCount(), 3);
  const { width: l, height: a } = r.getPage(0).getSize();
  assert.ok(Math.abs(l - 595.28) < 1 && Math.abs(a - 841.89) < 1 || Math.abs(a - 595.28) < 1);
});
test('juntar recusa formato desconhecido e lista vazia', async () => {
  await assert.rejects(F.juntar(PDFLib, [{ bytes: JPEG, formato: 'gif' }]));
  await assert.rejects(F.juntar(PDFLib, []));
});
test('dividir sem cortes devolve um unico arquivo com tudo', async () => {
  const a = await F.dividir(PDFLib, await pdf(3), []);
  assert.equal(a.length, 1);
  assert.equal((await carregar(a[0])).getPageCount(), 3);
});
test('comprimir troca so a pagina de imagem e fica menor', async () => {
  const b = await pdfMisto();
  const chamadas = [];
  const r = await F.comprimir(PDFLib, b, 2, async (i, n) => { chamadas.push([i, n]); return JPEG; });
  assert.deepEqual(chamadas, [[1, 2]]);
  assert.ok(r.depois < r.antes);
  assert.equal(r.antes, b.length);
  assert.equal(r.depois, r.bytes.length);
  const saida = await carregar(r.bytes);
  assert.equal(saida.getPageCount(), 2);
  const { width: l, height: a } = saida.getPage(1).getSize();
  assert.ok(Math.abs(l - 300) < 0.5 && Math.abs(a - 400) < 0.5);
  assert.equal(r.paginasImagem, 1);
  assert.equal(r.paginasTexto, 1);
});
test('comprimir sem pagina de imagem devolve o original', async () => {
  const d = await PDFLib.PDFDocument.create();
  const fonte = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  d.addPage([300, 400]).drawText('so texto', { x: 20, y: 300, size: 12, font: fonte });
  const b = new Uint8Array(await d.save());
  const r = await F.comprimir(PDFLib, b, 0, async () => { throw new Error('nao deveria chamar'); });
  assert.equal(r.bytes, b);
  assert.equal(r.paginasImagem, 0);
});
test('comprimir se a recompressao falha numa pagina, mantem a original', async () => {
  const b = await pdfMisto();
  const r = await F.comprimir(PDFLib, b, 1, async () => new Uint8Array(10));
  // a pagina pesada continua la; o arquivo reserializado pode diferir do original por alguns bytes (datas, ids)
  assert.ok(Math.abs(r.depois - r.antes) < 1000, 'depois=' + r.depois + ' antes=' + r.antes);
  assert.equal((await carregar(r.bytes)).getPageCount(), 2);
});

test('comprimir nao rasteriza pagina que desenha um Form XObject (texto dentro do form)', async () => {
  const fonte = await PDFLib.PDFDocument.create();
  const f = await fonte.embedFont(PDFLib.StandardFonts.Helvetica);
  fonte.addPage([300, 400]).drawText('Texto dentro do form', { x: 20, y: 300, size: 14, font: f });
  const d = await PDFLib.PDFDocument.create();
  const [emb] = await d.embedPdf(await fonte.save());
  d.addPage([300, 400]).drawPage(emb);
  const b = new Uint8Array(await d.save());
  const chamadas = [];
  const r = await F.comprimir(PDFLib, b, 1, async (i) => { chamadas.push(i); return JPEG; });
  assert.deepEqual(chamadas, []);
  assert.equal(r.paginasImagem, 0);
  assert.equal(r.bytes, b);
});

// ---------- tela ----------
const Ui = require('../assets/documentacao-ui.js');
const tela = (o) => Ui.telaFerramentas(Object.assign({ ferramenta: 'juntar', arquivos: [], cortes: [], nivel: 1 }, o));

test('tela: quatro ferramentas e a selecionada marcada', () => {
  const h = tela({ ferramenta: 'dividir' });
  for (const v of ['juntar', 'dividir', 'comprimir', 'converter']) assert.match(h, new RegExp('data-a="ferr-pick" data-v="' + v + '"'));
  assert.match(h, /data-v="dividir" aria-pressed="true"/);
  assert.match(h, /data-v="juntar" aria-pressed="false"/);
});
test('tela: nome de arquivo e escapado', () => {
  const h = tela({ arquivos: [{ nome: '<img src=x onerror=alert(1)>.pdf', detalhe: '2 páginas', estado: 'ok' }] });
  assert.equal(h.includes('<img src=x'), false);
  assert.match(h, /&lt;img src=x/);
});
test('tela: converter sempre avisa que o layout fica mais simples', () => {
  assert.match(tela({ ferramenta: 'converter' }), /O layout pode ficar mais simples/);
  assert.match(tela({ ferramenta: 'converter' }), /salve como PDF no programa de origem/);
  assert.equal(/O layout pode ficar mais simples/.test(tela({ ferramenta: 'juntar' })), false);
});
test('tela: dividir descreve os arquivos que vao sair', () => {
  const h = tela({ ferramenta: 'dividir', total: 4, cortes: [2], arquivos: [{ nome: 'a.pdf', detalhe: '4 páginas', estado: 'ok' }] });
  assert.match(h, /Vai gerar 2 arquivos: páginas 1 e 2, páginas 3 e 4\./);
  assert.match(h, /data-a="ferr-corte" data-v="2" aria-pressed="true"/);
  assert.match(h, /data-a="ferr-corte" data-v="1" aria-pressed="false"/);
});
test('tela: comprimir mostra antes, depois e a nota das paginas com texto', () => {
  const h = tela({ ferramenta: 'comprimir', antes: 19300000, depois: 6500000, paginasImagem: 3, paginasTexto: 2, arquivos: [{ nome: 'a.pdf', detalhe: '5 páginas', estado: 'ok' }] });
  assert.match(h, /18,4 MB/);
  assert.match(h, /6,2 MB/);
  assert.match(h, /só as páginas de imagem ficam menores/);
  assert.match(h, /data-a="ferr-nivel" data-v="1" aria-pressed="true"/);
});
test('tela: acao desabilitada sem arquivo e com aviso de privacidade', () => {
  const h = tela({});
  assert.match(h, /data-a="ferr-ir"[^>]*disabled/);
  assert.match(h, /Os arquivos não saem do seu aparelho\./);
  assert.match(tela({ arquivos: [{ nome: 'a.pdf', detalhe: '1 página', estado: 'ok' }] }), /data-a="ferr-ir"(?![^>]*disabled)/);
});

test('dividir mostra a previa de cada pagina e o esqueleto enquanto nao chega', () => {
  const h = Ui.telaFerramentas({ ferramenta: 'dividir', arquivos: [{ nome: 'a.pdf', detalhe: '3 páginas', estado: 'ok' }], total: 3, cortes: [], previas: ['blob:x/1', null] });
  assert.match(h, /data-p="0"><img src="blob:x\/1" alt="Prévia da página 1"[^>]*><span class="num">1</);
  assert.equal((h.match(/class="dc-ferr-par"/g) || []).length, 3); // folha e corte quebram de linha juntos
  assert.match(h, /data-p="1"><i /); assert.match(h, /data-p="2"><i /);
});
