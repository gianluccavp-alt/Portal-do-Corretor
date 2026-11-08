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
