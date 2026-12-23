const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/documentacao-leitura.js');
const HOJE = '2026-11-08';

test('reconhece documentos pelo texto', () => {
  assert.equal(L.classificar('CARTEIRA NACIONAL DE HABILITACAO REPUBLICA FEDERATIVA DO BRASIL').tipo, 'cnh');
  assert.equal(L.classificar('Demonstrativo de Pagamento Contracheque Salario Base Total de Vencimentos').tipo, 'holerite');
  assert.equal(L.classificar('Declaracao de Ajuste Anual Imposto sobre a Renda Pessoa Fisica').tipo, 'ir');
  assert.equal(L.classificar('Fundo de Garantia do Tempo de Servico Extrato').tipo, 'fgts');
  assert.equal(L.classificar('Certidao de Casamento Registro Civil').tipo, 'cert_casamento');
  assert.equal(L.classificar('Contrato Social da Empresa Exemplo Ltda clausula primeira').tipo, 'contrato_social');
});
test('texto ruim nao classifica', () => {
  assert.deepEqual(L.classificar('x7 ~~ ;; 12'), { tipo: null, confianca: 0 });
  assert.equal(L.classificar('').tipo, null);
});
test('uma palavra solta nao passa do limiar seguro', () => assert.ok(L.classificar('extrato').confianca < L.LIMIAR_SEGURO));
test('CPF valida digito', () => {
  assert.equal(L.validarCpf('529.982.247-25'), true);
  assert.equal(L.validarCpf('529.982.247-24'), false);
  assert.equal(L.validarCpf('111.111.111-11'), false);
});
test('CPF com ruido de OCR e CPF invalido', () => {
  assert.equal(L.extrairCampos('CPF 529 982 247 25', 'cnh', HOJE).cpf, '529.982.247-25');
  assert.equal(L.extrairCampos('CPF 529.982.247-24', 'cnh', HOJE).cpf, undefined);
});
test('nome apos o rotulo e nascimento', () => {
  const c = L.extrairCampos('NOME\nMARINA EXEMPLO\nDATA NASCIMENTO 01/02/1990', 'cnh', HOJE);
  assert.equal(c.nome, 'MARINA EXEMPLO');
  assert.equal(c.nascimento, '1990-02-01');
});
test('emissao usa o rotulo e ignora futuro e impossivel', () => {
  assert.equal(L.extrairCampos('Emissao: 10/10/2026 Vencimento 30/11/2026', 'resid', HOJE).dataEmissao, '2026-10-10');
  assert.equal(L.extrairCampos('Referente 32/13/2026 e 12/12/2030', 'resid', HOJE).dataEmissao, undefined);
});
test('holerite: competencia, renda e empregador', () => {
  const c = L.extrairCampos('Empresa: Empresa Exemplo Ltda\nReferencia Outubro/2026\nTotal de Vencimentos 4.350,75', 'holerite', HOJE);
  assert.deepEqual(c.competencias, ['2026-10']);
  assert.equal(c.rendaBruta, 'R$ 4.350,75');
  assert.equal(c.empregador, 'Empresa Exemplo Ltda');
});
test('extrato lista meses distintos', () =>
  assert.deepEqual(L.extrairCampos('01/08/2026 x 15/08/2026 y 03/09/2026 z', 'extrato', HOJE).competencias, ['2026-08', '2026-09']));

// extras
test('classifica os demais tipos', () => {
  assert.equal(L.classificar('Fatura de energia eletrica conta de luz Concessionaria Exemplo').tipo, 'resid');
  assert.equal(L.classificar('Declaracao de Residencia Declaro para os devidos fins que resido').tipo, 'decl_resid');
  assert.equal(L.classificar('Carteira de Trabalho e Previdencia Social CTPS Contrato de Trabalho').tipo, 'ctps');
  assert.equal(L.classificar('Passaporte Passport Republica Federativa do Brasil').tipo, 'passaporte');
});
test('rotulo de origem', () => {
  assert.equal(L.rotuloOrigem('cnh'), 'CNH');
  assert.equal(L.rotuloOrigem('holerite'), 'holerite');
  assert.equal(L.rotuloOrigem('nada'), 'documento');
});
test('resid devolve o nome do titular quando ha rotulo', () => {
  assert.equal(L.extrairCampos('Cliente: Marina Exemplo\nEmissao 10/10/2026', 'resid', HOJE).nome, 'Marina Exemplo');
});
test('texto vazio nao quebra', () => {
  const c = L.extrairCampos('', 'cnh', HOJE);
  assert.deepEqual(c.competencias, []);
  assert.equal(c.cpf, undefined);
});

// ---------- revisao final: competencia ancorada ----------
test('C3: holerite usa o mes do rotulo e ignora outras datas', () => {
  assert.deepEqual(L.extrairCampos('HOLERITE\nCompetencia: 10/2026\nFerias periodo 01/2026\nTotal de vencimentos 3.000,00', 'holerite', HOJE).competencias, ['2026-10']);
  assert.deepEqual(L.extrairCampos('MES/ANO 09/2026\nFerias 01/2026', 'holerite', HOJE).competencias, ['2026-09']);
  assert.deepEqual(L.extrairCampos('Mês de Referência: Outubro de 2026', 'prolabore', HOJE).competencias, ['2026-10']);
});
test('C3: rotulo com o valor na linha seguinte', () => assert.deepEqual(L.extrairCampos('Competência\n08/2026\nFerias 01/2026', 'holerite', HOJE).competencias, ['2026-08']));
test('C3: PDF com dois holerites rotulados conta os dois meses', () => assert.deepEqual(L.extrairCampos('Competencia 10/2026\nx\nCompetencia 09/2026', 'holerite', HOJE).competencias, ['2026-09', '2026-10']));
test('C3: sem rotulo pega no maximo um mes, o mais recente', () => assert.deepEqual(L.extrairCampos('HOLERITE\n10/2026\nFerias 01/2026', 'holerite', HOJE).competencias, ['2026-10']));
test('C3: competencia futura nao conta', () => assert.deepEqual(L.extrairCampos('Competencia 12/2030', 'holerite', HOJE).competencias, []));
test('C3: extrato ignora datas fora de lancamento', () => {
  assert.deepEqual(L.extrairCampos('EXTRATO BANCARIO\nCliente desde 03/05/2019\n02/10/2026 PIX 10,00\n28/10/2026 PIX 20,00', 'extrato', HOJE).competencias, ['2026-10']);
  assert.deepEqual(L.extrairCampos('Data de emissao: 05/11/2026\n02/10/2026 PIX', 'extrato', HOJE).competencias, ['2026-10']);
});
test('I2: nome e endereco saem de PDF digital quando o texto traz as quebras', () => {
  const c = L.extrairCampos('COMPANHIA DE ENERGIA\nNome: MARIA DA SILVA SOUZA\nEndereco: RUA DAS FLORES 100 CENTRO', 'resid', HOJE);
  assert.equal(c.nome, 'MARIA DA SILVA SOUZA');
  assert.equal(c.endereco, 'RUA DAS FLORES 100 CENTRO');
});

// ---------- letra trocada pela leitura ----------
test('letra trocada nao impede reconhecer', () => {
  assert.equal(L.classificar('CARTE1RA NACI0NAL DE HABILITACA0').tipo, 'cnh');
  assert.equal(L.classificar('DEM0NSTRATIVO DE PAGAMENT0').tipo, 'holerite');
  assert.equal(L.classificar('CERTIDAO DE CASAMENT').tipo, 'cert_casamento');
});
test('nascimento e casamento nao se confundem', () => { assert.equal(L.classificar('CERTIDA0 DE NASCIMENT0').tipo, 'cert_nascimento'); assert.equal(L.classificar('CERTIDA0 DE CASAMENT0').tipo, 'cert_casamento'); });
test('sigla curta continua exata', () => { assert.equal(L.classificar('CNN').tipo, null); assert.equal(L.classificar('RNF').tipo, null); });
test('acento decomposto do PDF e lido igual', () => assert.equal(L.classificar('Certidão de Óbito'.normalize('NFD')).tipo, 'cert_obito'));
test('tolerancia nao conta o mesmo trecho duas vezes nem acha termo no meio da palavra', () => {
  assert.equal(L.classificar('CONTRACHEQUE').confianca, 0.6);
  assert.equal(L.classificar('CONTRACHEQU3').confianca, 0.6);
  assert.equal(L.classificar('XXCONTRATO SOCIALXX').tipo, null);
});
test('acento decomposto tambem nao atrapalha os campos', () => {
  assert.equal(L.extrairCampos('ENDEREÇO: Rua São João, 100'.normalize('NFD'), 'resid', HOJE).endereco, 'Rua São João, 100');
});
test('texto longo e classificado rapido', () => {
  const t0 = Date.now(); L.classificar('SALDO ANTERIOR 1.250,00 COMPRA NO MERCADO EXEMPLO '.repeat(2000)); assert.ok(Date.now() - t0 < 400);
});
