// correcoes do teste com a pasta real de 23/12/2026; todos os dados abaixo sao ficticios
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/documentacao-leitura.js');
const P = require('../assets/documentacao-pasta.js');
const R = require('../assets/documentacao-regras.js');
const U = require('../assets/documentacao-ui.js');
const A = require('../assets/documentacao-arquivos.js');
const Pdf = require('../assets/documentacao-pdf.js');

const HOJE = '2026-12-23';
const pag = [{ arquivo: 'a', formato: 'pdf', indice: 0, rotacao: 0, envolvida: false, somenteImagem: false }];
const EMP = { modalidade: 'direta', compradores: [{ perfil: 'emp', civil: 'div' }] };
const ASS = { modalidade: 'direta', compradores: [{ perfil: 'serv', civil: 'solt' }] };
const por = (e, id, tipo, campos = {}, conf = 0.9, itemId) => P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.pdf', paginas: pag, qualidade: [], itemId }), id, { tipo, confianca: conf, campos }, HOJE);
const item = (e, k) => R.listarItens(e.config).find((i) => i.chave === k);
const st = (e, k) => P.estadoItem(e, item(e, k), HOJE);
const doc = (e, id) => e.documentos.find((d) => d.id === id);
const extratos = (meses) => meses.reduce((e, m) => por(e, 'x' + m, 'extrato', { competencias: ['2026-' + m] }, 0.9, '0:ren2'), P.novaPasta(EMP));
const op = { hojeISO: HOJE, avisos: [], lendo: null, tamanhoBytes: 0 };

const EXTRATO = ['Banco Celular', 'Data: 10/10/2026 - 09h15', 'Nome: MARINA EXEMPLO SOUZA',
  'Extrato de: Agência: 1 | Conta: 23-4 | Movimentação entre: 01/04/2026 e 30/04/2026   Folha: 1/8',
  '31/03/2026   COD. LANC. 0   0,00   100,00', '05/04/2026   PIX   10,00   90,00', 'Últimos Lançamentos', '09/10/2026   PIX   5,00   85,00'].join('\n');

// ---------- 1. extratos ----------
test('o periodo escrito no extrato vence as datas soltas', () => assert.deepEqual(L.extrairCampos(EXTRATO, 'extrato', HOJE).competencias, ['2026-04']));
test('periodo de varios meses lista todos, sem passar de hoje', () => {
  assert.deepEqual(L.extrairCampos('Extrato\nPeríodo de 15/10/2026 a 31/12/2026', 'extrato', HOJE).competencias, ['2026-10', '2026-11', '2026-12']);
});
test('extrato com periodo escrito e leitura segura', () => { const c = L.classificar(EXTRATO); assert.equal(c.tipo, 'extrato'); assert.ok(c.confianca >= 0.85); });
test('confirmar um extrato nao cobre os outros meses', () => {
  const e = P.confirmar(extratos(['04']), 'x04', {}), r = st(e, 'ren2');
  assert.equal(r.estado, 'duvida'); assert.match(r.motivo, /04\/2026/); assert.match(r.motivo, /[Ff]altam 5 meses/);
});
test('mes que falta no meio e dito pelo nome', () => assert.match(st(extratos(['05', '06', '07', '09', '10']), 'ren2').motivo, /08\/2026/));
test('seis meses antigos pedem conferir, e confirmar o mais novo resolve', () => {
  const e = extratos(['04', '05', '06', '07', '08', '09']), r = st(e, 'ren2');
  assert.equal(r.estado, 'duvida'); assert.match(r.motivo, /09\/2026/);
  assert.equal(st(P.confirmar(e, 'x04', {}), 'ren2').estado, 'duvida');
  assert.equal(st(P.confirmar(e, 'x09', {}), 'ren2').estado, 'conferido');
});
test('extrato confirmado sem mes lido continua perguntando o periodo', () => {
  const e = P.confirmar(por(P.novaPasta(EMP), 'x', 'extrato', {}, 0.9, '0:ren2'), 'x', {});
  assert.equal(P.oQueFalta(e, 'x'), 'periodo');
});
test('o mes lido aparece na lista e na conferencia, onde da para corrigir', () => {
  const e = por(P.novaPasta(EMP), 'x', 'extrato', { competencias: ['2026-04'] });
  assert.match(U.telaDocumentos(e, op), /Extrato de abril de 2026/);
  const h = U.conferir(doc(e, 'x'), e, { hojeISO: HOJE });
  assert.match(h, /id="dc-de"/); assert.match(h, /id="dc-ate"/); assert.match(h, /value="2026-04" selected/);
});

// ---------- 2. pasta misturada ----------
const RESID = 'FATURA DE ENERGIA CONTA DE LUZ KWH CONSUMO UNIDADE CONSUMIDORA';
const CASA = 'CERTIDAO DE CASAMENTO REGISTRO CIVIL REGIME DE BENS CONJUGE';
const deps = (paginas, ocr) => ({
  registrarArquivo: () => 'a1', ocr: async () => (ocr || []).map((texto) => ({ texto, confianca: 0.98 })),
  abrirPdf: async () => ({ paginas: paginas.length, criptografado: false, texto: async (i) => paginas[i], renderizar: async () => new Uint8Array([1]), cinza: async () => null })
});
const pdf = { id: 'p', nome: 'tudo.pdf', bytes: new TextEncoder().encode('%PDF-1.7 exemplo') };
test('varios documentos no mesmo PDF ficam sem tipo e com aviso', async () => {
  const r = await A.processar(pdf, deps([CASA, RESID, EXTRATO]), HOJE);
  assert.equal(r.leitura.tipo, null); assert.deepEqual(r.leitura.campos, {});
  assert.deepEqual(r.mistura, ['cert_casamento', 'resid', 'extrato']);
  const av = U.avisosDaLeitura(r, 'tudo.pdf')[0];
  assert.match(av.titulo, /vários documentos/); assert.match(av.texto, /certidão de casamento, comprovante de residência e extrato/);
});
test('RG e CPF juntos, ou um documento de varias paginas, nao sao mistura', async () => {
  assert.deepEqual(L.mistura(['REGISTRO GERAL CARTEIRA DE IDENTIDADE FILIACAO', 'CADASTRO DE PESSOAS FISICAS CARTAO CPF RECEITA FEDERAL']), []);
  assert.deepEqual(L.mistura([EXTRATO, EXTRATO]), []);
});
test('contrato longo que cita documento de identidade nao e mistura', () => {
  const longo = 'CONTRATO SOCIAL LTDA CAPITAL SOCIAL SOCIOS CLAUSULA PRIMEIRA', p2 = 'REGISTRO GERAL CARTEIRA DE IDENTIDADE NATURALIDADE ' + 'texto do contrato '.repeat(100);
  assert.deepEqual(L.mistura([longo, p2]), []);
});

// ---------- 3. identidade do gov.br ----------
const CIN_TEXTO = 'CARTEIRA DE IDENTIDADE\nESTE DOCUMENTO DIGITAL TEM FE PUBLICA\nCONFORME DECRETO Nº 10.977,\nDE 23 DE FEVEREIRO DE 2022.';
const CIN_OCR = ['REPÚBLICA FEDERATIVA DO BRASIL', 'CARTEIRA DE IDENTIDADE', 'Nome / Name', 'MARINA EXEMPLO DE SOUZA', 'Nome Social / Social Name',
  'Registro Geral - CPF / Personal Number Sexo / Sex', '529.982.247-25 F', 'Data de Nascimento / Date of Birth Nacionalidade / Nationality', '05/03/1990 BRA',
  'Naturalidade / Place of Birth Data de Validade / Date of Expiry', 'CAMPINAS/SP 10/08/2034', 'Local / Place of Issue Data de Emissão / Issue Date DE 23 DE FEVEREIRO DE 2022.', 'SAO PAULO 10/08/2024'];
test('identidade digital: texto curto sem dados manda ler a imagem', async () => {
  const r = await A.processar(pdf, deps([CIN_TEXTO], CIN_OCR), HOJE), c = r.leitura.campos;
  assert.equal(r.leitura.tipo, 'rg');
  assert.deepEqual([c.nome, c.cpf, c.rg, c.nascimento, c.dataEmissao], ['MARINA EXEMPLO DE SOUZA', '529.982.247-25', '529.982.247-25', '1990-03-05', '2024-08-10']);
});
test('sem CPF lido, a mensagem nao afirma que o RG nao mostra', () => {
  const m = st(por(P.novaPasta(EMP), 'r', 'rg', {}, 0.9, '0:id'), 'id').motivo;
  assert.match(m, /Não achei o CPF/);
});

// ---------- 4. endereco ----------
test('endereco de devolucao nao e endereco do cliente', () => {
  assert.equal(L.extrairCampos('ENDEREÇO\nDE DEVOLUÇÃO\nRUA X', 'resid', HOJE).endereco, undefined);
  assert.equal(L.extrairCampos('ENDEREÇO DE DEVOLUÇÃO: RUA X, 10', 'resid', HOJE).endereco, undefined);
  assert.equal(L.extrairCampos('ENDEREÇO INSUFICIENTE', 'resid', HOJE).endereco, undefined);
  assert.equal(L.extrairCampos('Endereço: Rua das Flores, 10', 'resid', HOJE).endereco, 'Rua das Flores, 10');
  assert.equal(L.extrairCampos('Endereço de instalação: Rua das Flores, 10', 'resid', HOJE).endereco, 'Rua das Flores, 10');
});

// ---------- 5. cartao CNPJ e outros documentos ----------
const CNPJ = 'COMPROVANTE DE INSCRIÇÃO E DE SITUAÇÃO CADASTRAL\nCADASTRO NACIONAL DA PESSOA JURÍDICA\nNOME EMPRESARIAL\nNATUREZA JURÍDICA';
test('cartao CNPJ e reconhecido e vai junto do contrato social, sem substituir', () => {
  assert.equal(L.classificar(CNPJ).tipo, 'cartao_cnpj');
  let e = P.aceitarSugestao(por(P.novaPasta(EMP), 'c', 'cartao_cnpj'), 'c');
  assert.equal(doc(e, 'c').itemId, '0:ren1');
  assert.match(st(e, 'ren1').motivo, /não substitui o contrato social/);
  e = por(e, 's', 'contrato_social', {}, 0.9, '0:ren1'); assert.equal(st(e, 'ren1').estado, 'conferido');
  assert.match(U.conferir(doc(e, 'c'), e, { hojeISO: HOJE }), /<option value="cartao_cnpj" selected>Cartão CNPJ/);
});
test('documento fora da lista pode ser confirmado e fica no fim da pasta', () => {
  let e = por(P.novaPasta(ASS), 'o', null, {}, 0); assert.equal(P.aClassificar(e).length, 1);
  assert.match(U.conferir(doc(e, 'o'), e, { hojeISO: HOJE }), /entra no fim da pasta/);
  e = P.confirmar(e, 'o', {});
  assert.equal(P.aClassificar(e).length, 0); assert.equal(P.outrosDocumentos(e).length, 1);
  assert.equal(P.pendencias(e, HOJE).some((p) => p.itemId === null), false);
  assert.match(U.telaDocumentos(e, op), /Outros documentos/);
  assert.deepEqual(Pdf.ordemDocumentos(e, HOJE).map((d) => d.id), ['o']);
});
test('trocar o perfil devolve o confirmado sem lugar para a classificar', () => {
  const e = P.confirmar(por(P.novaPasta(EMP), 's', 'contrato_social', {}, 0.9, '0:ren1'), 's', {});
  assert.equal(P.aClassificar(P.reconfigurar(e, ASS)).length, 1);
});

// ---------- usabilidade ----------
test('certidao pergunta na propria lista se esta atualizada', () => {
  const e = P.aceitarSugestao(por(P.novaPasta(EMP), 'c', 'cert_casamento', { dataEmissao: '2026-10-05' }), 'c'), h = U.telaDocumentos(e, op);
  assert.match(h, /A certidão está atualizada\?/); assert.match(h, /05\/10\/2026/); assert.match(h, /data-a="confirmar-lista" data-d="c"/);
});
test('Empresario e Pessoa Juridica dizem de qual conta e a renda', () => {
  const h = U.telaConfigurar(P.novaPasta(EMP)); assert.match(h, /conta pessoal/); assert.match(h, /conta da empresa/);
});
test('a sugestao diz para onde o arquivo vai', () => assert.match(U.telaDocumentos(por(P.novaPasta(EMP), 'c', 'cert_casamento'), op), /Vai para: Certidão de casamento/));
