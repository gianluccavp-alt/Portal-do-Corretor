const { test } = require('node:test');
const assert = require('node:assert/strict');
const PDFLib = require('../assets/vendor/pdf-lib/pdf-lib.min.js');
const JSZip = require('../assets/vendor/jszip/jszip.min.js');
const C = require('../assets/documentacao-conversao.js');

// monta um pptx ficticio so com os slides indicados
async function pptx(slides, extras) {
  const z = new JSZip();
  Object.keys(slides).forEach((nome) => {
    z.file('ppt/slides/' + nome, '<p:sld><a:p><a:r><a:t>' + slides[nome] + '</a:t></a:r></a:p></p:sld>');
  });
  Object.keys(extras || {}).forEach((k) => z.file(k, extras[k]));
  return new Uint8Array(await z.generateAsync({ type: 'uint8array' }));
}
const carregar = (bytes) => PDFLib.PDFDocument.load(bytes);

test('html do mammoth vira blocos na ordem', () => assert.deepEqual(C.htmlParaBlocos('<h1>A &amp; B</h1><p>Texto <strong>x</strong></p><ul><li>Item</li></ul>').map(b => [b.tipo, b.texto]), [['titulo', 'A & B'], ['paragrafo', 'Texto x'], ['paragrafo', 'Item']]));
test('imagem embutida no Word nao se perde', () => { const b = C.htmlParaBlocos('<p><img src="data:image/png;base64,iVBOR" /></p>'); assert.equal(b[0].tipo, 'imagem'); assert.equal(b[0].formato, 'png'); assert.ok(b[0].dados instanceof Uint8Array); });
test('planilha ignora linhas vazias', () => assert.equal(C.planilhaParaBlocos([['a', 'b'], [], [null, ''], ['c']]).length, 2));
test('slides em ordem numerica', async () => { const b = await C.pptxParaBlocos(JSZip, await pptx({ 'slide10.xml': 'DEZ', 'slide2.xml': 'DOIS' })); assert.deepEqual(b.filter(x => x.tipo === 'paragrafo').map(x => x.texto), ['DOIS', 'DEZ']); });
test('texto longo pagina', async () => assert.ok((await carregar(await C.blocosParaPdf(PDFLib, Array(200).fill({ tipo: 'paragrafo', texto: 'linha de texto' })))).getPageCount() > 1));
test('planilha larga cabe na pagina', async () => { const d = await carregar(await C.blocosParaPdf(PDFLib, [{ tipo: 'linha', celulas: Array(30).fill('valor longo da coluna') }])); assert.ok(d.getPage(0).getWidth() > d.getPage(0).getHeight()); });
test('documento vazio gera pagina com aviso em vez de quebrar', async () => assert.equal((await carregar(await C.blocosParaPdf(PDFLib, []))).getPageCount(), 1));
test('caractere fora do WinAnsi nao quebra', async () => assert.ok(await C.blocosParaPdf(PDFLib, [{ tipo: 'paragrafo', texto: '→ 日本' }])));
test('celula gigante continua nas paginas seguintes sem perder texto', async () => {
  const pg = async (n) => (await carregar(await C.blocosParaPdf(PDFLib, [{ tipo: 'linha', celulas: ['a', 'x'.repeat(n)] }]))).getPageCount();
  const curta = await pg(500), longa = await pg(55000);
  assert.ok(longa > 1);
  assert.ok(longa > curta);
});

const PLACEHOLDER = '[imagem não convertida]';
const hexDe = (t) => Buffer.from(t, 'latin1').toString('hex').toUpperCase();
function conteudoPdf(doc) {
  let txt = '';
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFLib.PDFRawStream) { try { txt += Buffer.from(PDFLib.decodePDFRawStream(o).decode()).toString('latin1'); } catch (e) { /* nao e conteudo */ } }
  }
  return txt;
}
test('M3: imagem em formato nao suportado no Word vira aviso', () => assert.deepEqual(C.htmlParaBlocos('<p><img src="data:image/gif;base64,R0lGOD" /></p>'), [{ tipo: 'paragrafo', texto: PLACEHOLDER }]));
test('M3: imagem suportada continua imagem', () => assert.equal(C.htmlParaBlocos('<p><img src="data:image/jpeg;base64,/9j/" /></p>')[0].tipo, 'imagem'));
test('M3: slide com imagem em formato nao suportado vira aviso', async () => {
  const rels = '<Relationships><Relationship Id="r1" Type="http://x/relationships/image" Target="../media/a.emf"/></Relationships>';
  const b = await C.pptxParaBlocos(JSZip, await pptx({ 'slide1.xml': 'UM' }, { 'ppt/slides/_rels/slide1.xml.rels': rels }));
  assert.ok(b.some(x => x.tipo === 'paragrafo' && x.texto === PLACEHOLDER));
});
test('M3: imagem que nao embute aparece como aviso no PDF', async () => {
  const d = await carregar(await C.blocosParaPdf(PDFLib, [{ tipo: 'imagem', formato: 'png', dados: Uint8Array.from([1, 2, 3]) }]));
  assert.ok(conteudoPdf(d).includes(hexDe(PLACEHOLDER)));
});
