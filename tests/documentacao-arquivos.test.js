const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../assets/documentacao-arquivos.js');

const HOJE = '2026-11-08';
const b = (...x) => Uint8Array.from(x);
const txt = (s) => new TextEncoder().encode(s);
const heicHeader = b(0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0);

// imagem sintetica em tons de cinza (dados ficticios)
function img(media, padrao) {
  const l = 800, a = 800, cinza = new Uint8Array(l * a);
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
    cinza[y * l + x] = padrao === 'xadrez' ? (((x + y) % 2) ? 255 : 0) : media;
  }
  return { cinza, largura: l, altura: a };
}

const entradaPdf = { id: 'p1', nome: 'doc.pdf', bytes: txt('%PDF-1.7 fake') };
const entradaJpg = { id: 'j1', nome: 'foto.jpg', bytes: b(0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3) };
const entradaDoc = { id: 'd1', nome: 'x.doc', bytes: b(0xD0, 0xCF, 0x11, 0xE0, 1) };
const entradaVazia = { id: 'v1', nome: 'x.jpg', bytes: b() };
const entradaGrande = { id: 'g1', nome: 'x.pdf', bytes: new Uint8Array(A.LIMITES.arquivoBytes + 1) };

const linhasDe = (t, c = 1) => t.split('\n').map((texto) => ({ texto, confianca: c }));
const JPEG_FAKE = b(0xFF, 0xD8, 0xFF, 0xE0, 9, 9);
let seq;
const novoRegistro = () => { seq = 0; const mapa = {}; return { mapa, registrarArquivo: (by) => { const id = 'arq' + (++seq); mapa[id] = by; return id; } }; };

function depsBase(extra) {
  const reg = novoRegistro();
  const falha = () => { throw new Error('nao deveria chamar'); };
  return Object.assign({ normalizarImagem: falha, abrirPdf: falha, converter: falha, ocr: falha }, reg, extra);
}
// PDF aberto com N paginas; opcoes: texto, criptografado, ocr
function depsPdfAberto(o) {
  o = o || {};
  const pdf = {
    paginas: o.paginas || 2,
    criptografado: !!o.criptografado,
    texto: async () => o.texto || '',
    renderizar: async () => JPEG_FAKE,
    cinza: async () => img(150, 'xadrez')
  };
  return depsBase({ abrirPdf: async () => pdf, ocr: async () => { if (o.ocr) o.ocr(); return o.linhas ? o.linhas() : []; } });
}
const depsSenha = () => depsBase({ abrirPdf: async () => { const e = new Error('senha'); e.codigo = 'senha'; throw e; } });
function depsImagem(o) {
  o = o || {};
  return depsBase({
    normalizarImagem: async () => Object.assign({ bytes: JPEG_FAKE }, img(150, 'xadrez')),
    ocr: o.ocr || (async () => [])
  });
}
const depsQueFalham = depsBase();

test('bytes valem mais que a extensao', () => {
  assert.equal(A.detectarTipo('foto.pdf', b(0xFF, 0xD8, 0xFF, 0xE0)), 'jpg');
  assert.equal(A.detectarTipo('a.jpg', txt('%PDF-1.7')), 'pdf');
  assert.equal(A.detectarTipo('a.pdf', b(0x89, 0x50, 0x4E, 0x47)), 'png');
  assert.equal(A.detectarTipo('a.pdf', txt('RIFF\0\0\0\0WEBPVP8 ')), 'webp');
});
test('HEIC, formatos antigos e vazio', () => {
  assert.equal(A.detectarTipo('x.heic', heicHeader), 'heic');
  assert.equal(A.detectarTipo('x.doc', b(0xD0, 0xCF, 0x11, 0xE0)), 'antigo');
  assert.equal(A.detectarTipo('x.jpg', b()), 'vazio');
  assert.equal(A.detectarTipo('x.exe', b(1, 2, 3, 4)), 'desconhecido');
});
test('zip do Office pela extensao', () => {
  for (const [n, t] of [['a.docx', 'docx'], ['a.xlsx', 'xlsx'], ['a.pptx', 'pptx']]) assert.equal(A.detectarTipo(n, b(0x50, 0x4B, 3, 4)), t);
  assert.equal(A.detectarTipo('a.zip', b(0x50, 0x4B, 3, 4)), 'desconhecido');
});
test('fila roda em ordem e continua apos erro', async () => {
  const f = A.criarFila(), o = [];
  const p = [f.adicionar('1', async () => { o.push(1); throw new Error('x'); }).catch(() => {}), f.adicionar('2', async () => o.push(2))];
  await Promise.all(p);
  assert.deepEqual(o, [1, 2]);
});
test('um trabalho por vez', async () => {
  const f = A.criarFila(); let ativos = 0, max = 0;
  const j = async () => { ativos++; max = Math.max(max, ativos); await new Promise(r => setTimeout(r, 5)); ativos--; };
  await Promise.all([f.adicionar('a', j), f.adicionar('b', j), f.adicionar('c', j)]);
  assert.equal(max, 1);
  assert.equal(f.tamanho(), 0);
});
test('cancelar tira da fila', async () => {
  const f = A.criarFila(); let rodou = false;
  const p = f.adicionar('a', () => new Promise(r => setTimeout(r, 5)));
  const q = f.adicionar('b', async () => { rodou = true; });
  f.cancelar('b');
  await p; await q.catch(() => {});
  assert.equal(rodou, false);
});
test('imagem escura', () => assert.ok(A.avaliarQualidade(img(30, 'liso')).includes('escura')));
test('imagem estourada', () => assert.ok(A.avaliarQualidade(img(250, 'liso')).includes('estourada')));
test('imagem lisa e borrada; com contraste nao', () => {
  assert.ok(A.avaliarQualidade(img(150, 'liso')).includes('borrada'));
  assert.equal(A.avaliarQualidade(img(150, 'xadrez')).includes('borrada'), false);
});
test('imagem pequena', () => assert.ok(A.avaliarQualidade({ ...img(150, 'xadrez'), largura: 400, altura: 300 }).includes('pequena')));
test('imagem boa nao tem problema', () => assert.deepEqual(A.avaliarQualidade(img(150, 'xadrez')), []));
test('campos esperados ausentes sugerem corte', () => {
  assert.equal(A.camposEsperados('holerite', { competencias: [] }), false);
  assert.equal(A.camposEsperados('holerite', { competencias: ['2026-10'], rendaBruta: 'R$ 1,00' }), true);
});
test('mensagem de corte fala em pode estar cortado', () => assert.match(A.mensagemQualidade([], 'a.jpg', true).titulo, /cortad/));
test('mensagem de foto escura ensina a refazer', () => assert.match(A.mensagemQualidade(['escura'], 'a.jpg', false).texto, /janela/));
test('sem problema nao ha mensagem', () => assert.equal(A.mensagemQualidade([], 'a.jpg', false), null));

test('PDF com senha devolve erro proprio', async () => assert.equal((await A.processar(entradaPdf, depsSenha(), HOJE)).erro, 'senha'));
test('com a senha, segue em imagem', async () => {
  const r = await A.processar({ ...entradaPdf, senha: 'x' }, depsPdfAberto({ criptografado: true }), HOJE);
  assert.equal(r.erro, null);
  assert.equal(r.paginas.length, 2);
  assert.ok(r.paginas.every(p => p.formato === 'jpg' && p.somenteImagem === true));
});
test('PDF com texto nao chama OCR e fica como pdf', async () => {
  let ocr = 0;
  const r = await A.processar(entradaPdf, depsPdfAberto({ texto: 'CARTEIRA NACIONAL DE HABILITACAO\nNOME: MARINA EXEMPLO SOUZA\nCPF 529.982.247-25', ocr: () => ocr++ }), HOJE);
  assert.equal(ocr, 0);
  assert.equal(r.leitura.tipo, 'cnh');
  assert.ok(r.paginas.every(p => p.formato === 'pdf' && p.somenteImagem === false));
  assert.deepEqual(r.paginas.map(p => p.indice), [0, 1]);
});
test('PDF sem texto vira pagina so de imagem e passa por OCR nas 6 primeiras', async () => {
  const lidas = new Set();
  const d = depsPdfAberto({ paginas: 8 });
  const abrir = d.abrirPdf;
  d.abrirPdf = async () => Object.assign(await abrir(), { renderizar: async (i) => { lidas.add(i); return JPEG_FAKE; } });
  const r = await A.processar(entradaPdf, d, HOJE);
  assert.deepEqual([...lidas], [0, 1, 2, 3, 4, 5]);
  assert.equal(r.paginasNaoLidas, 2);
  assert.ok(r.paginas.every(p => p.formato === 'pdf' && p.somenteImagem === true));
});
test('imagem: pagina jpg registrada e OCR classifica', async () => {
  const deps = depsImagem({ ocr: async () => linhasDe('CARTEIRA NACIONAL DE HABILITACAO') });
  const r = await A.processar(entradaJpg, deps, HOJE);
  assert.equal(r.erro, null);
  assert.equal(r.paginas.length, 1);
  assert.deepEqual({ ...r.paginas[0], arquivo: 'x' }, { arquivo: 'x', formato: 'jpg', indice: 0, rotacao: 0, envolvida: false, somenteImagem: true });
  assert.equal(deps.mapa[r.paginas[0].arquivo], JPEG_FAKE);
  assert.equal(r.leitura.tipo, 'cnh');
  assert.ok(r.leitura.confianca > 0);
  assert.ok(r.leitura.campos);
  assert.equal('texto' in r, false);
});
test('Office e convertido em PDF e lido como PDF', async () => {
  const deps = depsBase({ converter: async () => txt('%PDF-conv'), abrirPdf: async () => ({ paginas: 1, criptografado: false, texto: async () => 'DECLARACAO DE RESIDENCIA', renderizar: async () => JPEG_FAKE, cinza: async () => img(150, 'xadrez') }) });
  const r = await A.processar({ id: 'w', nome: 'a.docx', bytes: b(0x50, 0x4B, 3, 4) }, deps, HOJE);
  assert.equal(r.erro, null);
  assert.equal(r.paginas.length, 1);
  assert.equal(r.paginas[0].formato, 'pdf');
});
test('foto escura aparece na qualidade', async () => {
  const deps = depsBase({ normalizarImagem: async () => Object.assign({ bytes: JPEG_FAKE }, img(20, 'liso')), ocr: async () => [] });
  const r = await A.processar(entradaJpg, deps, HOJE);
  assert.ok(r.qualidade.problemas.includes('escura'));
});
test('falha do OCR nao derruba o documento', async () => {
  const r = await A.processar(entradaJpg, depsImagem({ ocr: async () => { throw new Error('sem memoria'); } }), HOJE);
  assert.equal(r.erro, null);
  assert.equal(r.leitura.tipo, null);
  assert.ok(r.paginas.length);
});
test('OCR travado: cancela o trabalho e o documento segue', async () => {
  let cancelou = 0;
  const deps = depsImagem({ ocr: () => new Promise(() => {}) });
  deps.tempoOcrMs = 20;
  deps.cancelarOcr = () => { cancelou++; };
  const r = await A.processar(entradaJpg, deps, HOJE);
  assert.equal(cancelou, 1);
  assert.equal(r.erro, null);
  assert.equal(r.leitura.tipo, null);
  assert.ok(r.paginas.length);
});
test('formatos recusados nao chamam nada', async () => {
  for (const [e, t] of [[entradaDoc, 'antigo'], [entradaVazia, 'vazio'], [entradaGrande, 'grande'], [{ id: 'z', nome: 'a.exe', bytes: b(1, 2, 3, 4) }, 'desconhecido']]) {
    assert.equal((await A.processar(e, depsQueFalham, HOJE)).erro, t);
  }
});
test('HEIC que o navegador nao abre vira erro heic', async () => {
  const deps = depsBase({ normalizarImagem: async () => { throw new Error('nao abre'); } });
  assert.equal((await A.processar({ id: 'h', nome: 'x.heic', bytes: heicHeader }, deps, HOJE)).erro, 'heic');
});
test('arquivo que nao abre vira corrompido', async () => {
  const deps = depsBase({ abrirPdf: async () => { throw new Error('invalido'); } });
  assert.equal((await A.processar(entradaPdf, deps, HOJE)).erro, 'corrompido');
});

test('leitor usa caminhos locais e nenhum cache nem CDN', () => {
  const src = ['navegador', 'leitor'].map((f) => fs.readFileSync(path.join(__dirname, `../assets/documentacao-${f}.js`), 'utf8')).join('\n');
  for (const s of ["url('assets/documentacao-leitor.js')", "'./vendor/paddleocr/'", 'ort.env.wasm.wasmPaths = PASTA.href']) assert.ok(src.includes(s), s);
  assert.equal(/cdn\.|unpkg|huggingface|caches\.|new Function|eval\(/.test(src), false);
});

test('C2: no lote os PDFs vem antes dos demais arquivos', () => {
  const a = { name: 'a.jpg', type: 'image/jpeg' }, c = { name: 'c.PDF', type: '' }, d = { name: 'd', type: 'application/pdf' }, e = { name: 'e.docx', type: '' };
  assert.deepEqual(A.separarLote([a, c, e, d]), { pdfs: [c, d], outros: [a, e] });
});

// ---------- revisao final: leitura ----------
test('I2: texto do pdf.js respeita o fim de linha', () => {
  const t = A.textoDosItens([{ str: 'Nome:', hasEOL: false }, { str: 'MARIA', hasEOL: true }, { str: 'Endereco', hasEOL: false }]);
  assert.equal(t.split('\n')[0].trim(), 'Nome: MARIA');
  assert.equal(t.split('\n')[1].trim(), 'Endereco');
});
function depsContaFechar(o) {
  const d = depsPdfAberto(o);
  const antes = d.abrirPdf;
  d.fechou = 0;
  d.abrirPdf = async () => { const p = await antes(); p.fechar = () => { d.fechou++; }; if (o && o.mexer) o.mexer(p); return p; };
  return d;
}
test('I8: documento do pdf.js e fechado ao terminar', async () => {
  const d = depsContaFechar({ texto: 'CARTEIRA NACIONAL DE HABILITACAO' });
  await A.processar(entradaPdf, d, HOJE);
  assert.equal(d.fechou, 1);
});
test('I8: documento e fechado tambem na falha', async () => {
  const d = depsContaFechar({ criptografado: true, mexer: (p) => { p.renderizar = async () => { throw new Error('sem memoria'); }; } });
  const r = await A.processar(entradaPdf, d, HOJE);
  assert.equal(r.erro, 'corrompido');
  assert.equal(d.fechou, 1);
});
test('I8: navegador destroi a tarefa do pdf.js', () => {
  const src = fs.readFileSync(path.join(__dirname, '../assets/documentacao-navegador.js'), 'utf8');
  assert.ok(src.includes('fechar:'));
  assert.ok(/tarefa\.destroy\(\)/.test(src));
});
test('M1: PDF acima do limite de paginas e recusado inteiro', async () => {
  const d = depsContaFechar({ paginas: A.LIMITES.paginasPorPasta + 1 });
  const r = await A.processar(entradaPdf, d, HOJE);
  assert.equal(r.erro, 'paginas');
  assert.deepEqual(r.paginas, []);
  assert.deepEqual(d.mapa, {});
  assert.equal(d.fechou, 1);
});
test('I11: pagina branca de PDF nao acusa muito brilho; foto acusa', async () => {
  const d = depsContaFechar({ paginas: 1, mexer: (p) => { p.cinza = async () => img(250, 'liso'); } });
  const r = await A.processar(entradaPdf, d, HOJE);
  assert.equal(r.qualidade.problemas.includes('estourada'), false);
  const foto = depsBase({ normalizarImagem: async () => Object.assign({ bytes: JPEG_FAKE }, img(250, 'liso')), ocr: async () => [] });
  assert.ok((await A.processar(entradaJpg, foto, HOJE)).qualidade.problemas.includes('estourada'));
});
test('M4: partida lenta do OCR nao consome o tempo limite', async () => {
  let cancelou = 0;
  const deps = depsImagem({ ocr: async () => linhasDe('CARTEIRA NACIONAL DE HABILITACAO') });
  deps.tempoOcrMs = 15;
  deps.prepararOcr = () => new Promise(r => setTimeout(r, 50));
  deps.cancelarOcr = () => { cancelou++; };
  const r = await A.processar(entradaJpg, deps, HOJE);
  assert.equal(cancelou, 0);
  assert.equal(r.leitura.tipo, 'cnh');
});
test('M4: partida travada cancela e o documento segue', async () => {
  let cancelou = 0, ocr = 0;
  const deps = depsImagem({ ocr: async () => { ocr++; return []; } });
  deps.tempoPartidaMs = 15;
  deps.prepararOcr = () => new Promise(() => {});
  deps.cancelarOcr = () => { cancelou++; };
  const r = await A.processar(entradaJpg, deps, HOJE);
  assert.equal(cancelou, 1);
  assert.equal(ocr, 0);
  assert.equal(r.erro, null);
});

// ---------- leitura por linhas, giro e parada ----------
const CNH = 'CARTEIRA NACIONAL DE HABILITACAO CATEGORIA';
test('extrato escaneado le ate 6 e avisa o resto', async () => {
  let n = 0;
  const r = await A.processar(entradaPdf, depsPdfAberto({ paginas: 9, linhas: () => { n++; return linhasDe('EXTRATO BANCARIO SALDO'); } }), HOJE);
  assert.equal(n, 6); assert.equal(r.paginasNaoLidas, 3);
});
test('CNH completa para na primeira', async () => {
  let n = 0;
  const r = await A.processar(entradaPdf, depsPdfAberto({ paginas: 4, linhas: () => { n++; return linhasDe(CNH + ' CPF 529.982.247-25'); } }), HOJE);
  assert.equal(n, 1); assert.equal(r.paginasNaoLidas, 0);
});
test('foto deitada e lida girada', async () => {
  const r = await A.processar(entradaJpg, depsImagem({ ocr: async (b, o) => o.rotacao === 90 ? linhasDe(CNH) : linhasDe('zx', 0.1) }), HOJE);
  assert.equal(r.leitura.tipo, 'cnh'); assert.deepEqual(r.giroSugerido, [{ pagina: 0, rotacao: 90 }]); assert.equal(r.paginas[0].rotacao, 0);
});
test('foto boa nao tenta outras rotacoes', async () => {
  let n = 0;
  const r = await A.processar(entradaJpg, depsImagem({ ocr: async () => { n++; return linhasDe(CNH); } }), HOJE);
  assert.equal(n, 1); assert.deepEqual(r.giroSugerido, []);
});
test('leitura girada fraca nao sugere girar', async () => {
  const r = await A.processar(entradaJpg, depsImagem({ ocr: async (b, o) => linhasDe(o.rotacao === 90 ? 'abc def' : 'zx', 0.2) }), HOJE);
  assert.deepEqual(r.giroSugerido, []);
});
test('a rotacao que serviu numa pagina e a primeira na seguinte', async () => {
  const pedidos = [];
  const d = depsPdfAberto({ paginas: 2 });
  d.ocr = async (b, o) => { pedidos.push(o.rotacao); return o.rotacao === 270 ? linhasDe('EXTRATO BANCARIO SALDO') : linhasDe('zx', 0.1); };
  await A.processar(entradaPdf, d, HOJE);
  assert.equal(pedidos[pedidos.length - 1], 270);
  assert.equal(pedidos.filter((g) => g === 270).length, 2);
});
test('CNH digital: texto generico no PDF nao impede ler a imagem', async () => {
  let n = 0;
  const generico = 'REPUBLICA FEDERATIVA DO BRASIL SENATRAN QR-CODE Documento assinado com certificado digital';
  const r = await A.processar(entradaPdf, depsPdfAberto({ paginas: 1, texto: generico, linhas: () => { n++; return linhasDe(CNH + '\nCPF 529.982.247-25'); } }), HOJE);
  assert.equal(n, 1);
  assert.equal(r.leitura.tipo, 'cnh');
  assert.equal(r.leitura.campos.cpf, '529.982.247-25');
  assert.equal(r.paginas[0].somenteImagem, false);
});
test('contrato longo com muito texto nao vai para a leitura de imagem', async () => {
  let n = 0;
  await A.processar(entradaPdf, depsPdfAberto({ paginas: 30, texto: 'texto corrido sem tipo conhecido '.repeat(60), ocr: () => n++ }), HOJE);
  assert.equal(n, 0);
});

test('leitor que ja leu a folha deitada tambem sugere girar', async () => {
  const deitada = Object.assign(linhasDe(CNH), { giro: 270 });
  const r = await A.processar(entradaJpg, depsImagem({ ocr: async () => deitada }), HOJE);
  assert.deepEqual(r.giroSugerido, [{ pagina: 0, rotacao: 270 }]);
});
test('tempo esgotado no meio das rotacoes guarda o que ja foi lido', async () => {
  const d = depsImagem({ ocr: (b, o) => o.rotacao ? new Promise(() => {}) : Promise.resolve(linhasDe('EXTRATO SALDO ANTERIOR', 0.3)) });
  d.tempoOcrMs = 30;
  const r = await A.processar(entradaJpg, d, HOJE);
  assert.equal(r.erro, null);
  assert.equal(r.leitura.tipo, 'extrato');
});

// ---------- revisao final: leitor que nao abre ----------
test('leitor que nao abre: tenta uma vez por arquivo e avisa as paginas nao lidas', async () => {
  for (const falha of [() => new Promise(() => {}), () => Promise.reject(new Error('x'))]) {
    let partidas = 0;
    const d = depsPdfAberto({ paginas: 5 });
    d.prepararOcr = () => { partidas++; return falha(); }; d.cancelarOcr = () => {}; d.tempoPartidaMs = 10;
    const r = await A.processar(entradaPdf, d, HOJE);
    assert.equal(partidas, 1); assert.equal(r.paginasNaoLidas, 5); assert.equal(r.erro, null); assert.equal(r.paginas.length, 5);
  }
  const i = depsImagem({}); i.prepararOcr = () => Promise.reject(new Error('x'));
  assert.equal((await A.processar(entradaJpg, i, HOJE)).paginasNaoLidas, 1);
});
test('pagina que falha ou esgota o tempo conta como nao lida; a proxima segue', async () => {
  let n = 0;
  const d = depsPdfAberto({ paginas: 3 });
  d.ocr = async () => { if (++n === 1) throw new Error('memoria'); return linhasDe('TEXTO QUALQUER'); };
  assert.equal((await A.processar(entradaPdf, d, HOJE)).paginasNaoLidas, 1);
});
test('pular leitura: nao comeca pagina nova e o arquivo fica na pasta', async () => {
  let lidas = 0, pulado = false;
  const d = depsPdfAberto({ paginas: 4 });
  d.pulado = () => pulado;
  d.ocr = async () => { lidas++; pulado = true; throw new Error('cancelado'); };
  const r = await A.processar(entradaPdf, d, HOJE);
  assert.equal(lidas, 1); assert.equal(r.paginasNaoLidas, 4); assert.equal(r.paginas.length, 4); assert.equal(r.erro, null);
});
