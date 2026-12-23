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
  const t0 = Date.now(); L.classificar('SALDO ANTERIOR 1.250,00 COMPRA NO MERCADO EXEMPLO '.repeat(2000)); assert.ok(Date.now() - t0 < 3000); // folgado: so pega regex que explode, nao a carga da maquina
});

// ---------- so dados lidos com seguranca ----------
const ln = (...p) => p.map(([texto, confianca]) => ({ texto, confianca }));
test('nome com leitura fraca fica em branco; CPF valido entra', () => {
  const r = L.lerLinhas(ln(['CARTEIRA NACIONAL DE HABILITACAO CATEGORIA', 1], ['NOME', 1], ['MAR1NA EXEMPL', 0.2], ['CPF 529.982.247-25', 0.3]), HOJE, 0.8);
  assert.equal(r.tipo, 'cnh'); assert.equal(r.campos.nome, undefined); assert.equal(r.campos.cpf, '529.982.247-25');
});
test('linha fraca nao faz pegar a de baixo', () => assert.equal(L.lerLinhas(ln(['CARTEIRA NACIONAL DE HABILITACAO', 1], ['NOME', 1], ['x', 0.1], ['JOSE FILIACAO EXEMPLO', 1]), HOJE, 0.8).campos.nome, undefined));
test('valor e mes so de linha segura', () => {
  const r = L.lerLinhas(ln(['DEMONSTRATIVO DE PAGAMENTO', 1], ['COMPETENCIA 10/2026', 0.3], ['TOTAL DE VENCIMENTOS 3.500,00', 0.3]), HOJE, 0.8);
  assert.deepEqual(r.campos.competencias, []); assert.equal(r.campos.rendaBruta, undefined);
});
test('sem tipo reconhecido nao ha campos', () => assert.deepEqual(L.lerLinhas(ln(['CPF 529.982.247-25', 1]), HOJE).campos, {}));

// ---------- rotulos dos documentos reais (dados ficticios) ----------
const CNH_NOVA = ['REPUBLICA FEDERATIVA DO BRASIL', 'CARTEIRA NACIONAL DE HABILITAÇÃO / DRIVER LICENSE / PERMISO DE CONDUCCIÓN', '2 e 1 NOME E SOBRENOME 1ª HABILITAÇÃO', 'MARINA EXEMPLO SOUZA 04/05/2008',
  '3 DATA, LOCAL E UF DE NASCIMENTO', '09/01/1984, CIDADE EXEMPLO, SP', '4a DATA EMISSÃO 4b VALIDADE ACC', '22/05/2025 22/05/2035 D', '4c DOC IDENTIDADE / ÓRG EMISSOR / UF', '12345678 SSP SP',
  '4d CPF 5 Nº REGISTRO 9 CAT HAB', '529.982.247-25 00123456789 AB', 'FILIAÇÃO', 'PAULO EXEMPLO SOUZA', 'ANA EXEMPLO'].join('\n');
test('CNH nova: nome, nascimento, emissao e RG na linha de baixo do rotulo', () => {
  const c = L.extrairCampos(CNH_NOVA, 'cnh', HOJE);
  assert.equal(c.nome, 'MARINA EXEMPLO SOUZA');
  assert.equal(c.nascimento, '1984-01-09');
  assert.equal(c.dataEmissao, '2025-05-22');
  assert.equal(c.rg, '12345678');
  assert.equal(c.cpf, '529.982.247-25');
});
test('CNH com a data da primeira habilitacao em linha separada', () => {
  assert.equal(L.extrairCampos('2 e 1 NOME E SOBRENOME\n1ª HABILITAÇÃO\nMARINA EXEMPLO SOUZA\n04/05/2008', 'cnh', HOJE).nome, 'MARINA EXEMPLO SOUZA');
});
test('nome da CNH nunca vira rotulo nem o nome dos pais', () => {
  assert.equal(L.extrairCampos('2 e 1 NOME E SOBRENOME\n¬\nFILIAÇÃO\nPAULO EXEMPLO SOUZA', 'cnh', HOJE).nome, undefined);
  assert.equal(L.extrairCampos('NOME\nDOC IDENTIDADE\nPAULO EXEMPLO', 'cnh', HOJE).nome, undefined);
});
test('holerite em tabela: rotulo no meio da linha e valor embaixo', () => {
  const c = L.extrairCampos(['DEMONSTRATIVO DE PAGAMENTO MENSAL', 'Razão Social CNPJ', 'EMPRESA EXEMPLO S/A - FILIAL 16.614.075/0050-80', 'Matrícula Nome', '0123456 MARINA EXEMPLO SOUZA',
    'Função Data de Admissão Endereço', 'ANALISTA 23/02/2024 RUA DO EXEMPLO, 215', 'PIS CPF Identidade Competência Dep. Sal. Família', '52998224725 123456789 Outubro/2025 0'].join('\n'), 'holerite', HOJE);
  assert.equal(c.nome, 'MARINA EXEMPLO SOUZA');
  assert.equal(c.admissao, '2024-02-23');
  assert.deepEqual(c.competencias, ['2025-10']);
  assert.equal(c.empregador, 'EMPRESA EXEMPLO S/A - FILIAL');
});
test('conta de luz: emissao na linha de baixo, sem confundir com vencimento e proxima leitura', () => {
  assert.equal(L.extrairCampos('Data de Apresentação Leitura Próximo Mês Data de Vencimento\n16/06/2026 13/07/2026 25/06/2026\nNOTA FISCAL Nº 044 - SÉRIE 0 / DATA DE EMISSÃO:\n11/06/2026', 'resid', HOJE).dataEmissao, '2026-06-11');
});
test('CNH: rotulo vizinho mal lido nao esconde o nome', () => {
  assert.equal(L.extrairCampos('CARTEIRA NACIONAL DE HABILITACAO\n2e1 NOME E SOBRENOME * *HARLUTACAQ\nMARINA EXEMPLO SOUZA 10/05/2010', 'cnh', HOJE).nome, 'MARINA EXEMPLO SOUZA');
});
test('extrato: nome no cabecalho com CPF, agencia e conta', () => {
  assert.equal(L.extrairCampos('MARINA EXEMPLO SOUZA 529.982.247-25 AGENCIA: 0001 CONTA: 123456-7\nEXTRATO', 'extrato', HOJE).nome, 'MARINA EXEMPLO SOUZA');
  assert.equal(L.extrairCampos('EXTRATO\nPIX RECEBIDO JOSE EXEMPLO LIMA 529.982.247-25', 'extrato', HOJE).nome, undefined);
});

// ---------- revisao final: dado trocado e pior que campo em branco ----------
const ruim = (t) => [t, 0.3], bom = (t) => [t, 0.95];
const lido = (...p) => L.lerLinhas(ln(...p), HOJE).campos;
test('RG ilegivel nao vira o CPF nem a data da linha de baixo', () => {
  const topo = [bom('CARTEIRA DE IDENTIDADE'), bom('FILIACAO NATURALIDADE'), bom('REGISTRO GERAL')];
  assert.equal(lido(...topo, ruim('12.345.678-9'), bom('529.982.247-25')).rg, undefined);
  assert.equal(lido(...topo, ruim('12.345.678-9'), bom('10.05.2015')).rg, undefined);
  assert.equal(lido(...topo, ruim('12.345.678-9'), bom('98.765.432-1')).rg, undefined);
  assert.equal(lido(...topo, bom('529.982.247-25')).rg, undefined);
  assert.equal(lido(...topo, bom('12.345.678-9')).rg, '12.345.678-9');
});
test('emissao ilegivel fica em branco em vez de usar outra data', () => {
  const conta = [bom('CONTA DE ENERGIA CONSUMO KWH')];
  assert.equal(lido(...conta, ruim('DATA DE EMISSAO 01/03/2026'), bom('IMPRESSO EM 20/10/2026')).dataEmissao, undefined);
  assert.equal(lido(...conta, bom('DATA DE EMISSAO'), bom('IMPRESSO EM 2O'), bom('LEITURA 20/10/2026')).dataEmissao, undefined);
  assert.equal(lido(...conta, bom('LEITURA 20/10/2026')).dataEmissao, '2026-10-20');
});
test('competencia ilegivel fica em branco em vez de usar outro mes', () => {
  const h = [bom('DEMONSTRATIVO DE PAGAMENTO INSS')];
  assert.deepEqual(lido(...h, ruim('COMPETENCIA 08/2025'), bom('FERIAS ATE 10/2026')).competencias, []);
  assert.deepEqual(lido(...h, bom('COMPETENCIA O8/2O25'), bom('FERIAS ATE 10/2026')).competencias, []);
  assert.deepEqual(lido(...h, bom('CODIGO DESCRICAO REFERENCIA VENCIMENTOS'), bom('MENSALISTA 10/2026')).competencias, ['2026-10']);
});
test('cargo ao lado do nome na tabela nao entra no nome', () => {
  const h = [bom('RECIBO DE PAGAMENTO DE SALARIO INSS')];
  assert.equal(lido(...h, bom('CODIGO NOME FUNCAO'), bom('0012 MARINA SOUZA EXEMPLO VENDEDORA')).nome, undefined);
  assert.equal(lido(...h, bom('CODIGO NOME'), bom('0012 MARINA SOUZA EXEMPLO')).nome, 'MARINA SOUZA EXEMPLO');
});
test('nome fantasia e endereco nao viram nome do cliente', () => {
  const h = [bom('RECIBO DE PAGAMENTO DE SALARIO INSS')];
  assert.equal(lido(...h, bom('NOME FANTASIA PADARIA BOA VISTA')).nome, undefined);
  assert.equal(lido(...h, bom('NOME FANTASIA'), bom('PADARIA BOA VISTA')).nome, undefined);
  assert.equal(lido(bom('CONTA DE ENERGIA CONSUMO KWH'), bom('CLIENTE'), bom('RUA DAS FLORES')).nome, undefined);
});
