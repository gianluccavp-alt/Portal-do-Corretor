// Vendas da regional inteira (SPC, SPI e RJ): o carregador consulta o Salesforce
// direto (SOQL), sem rodar relatorio, e grava uma linha por OP.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ler = (f) => fs.readFileSync(require.resolve('../docs/' + f), 'utf8');

function contexto() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(ler('apps-script-vendas-salesforce.gs'), ctx);
  vm.runInContext(ler('apps-script-resultado-mes.gs'), ctx);
  return ctx;
}
const json = (x) => JSON.parse(JSON.stringify(x));

test('carregador traz vendas por consulta, sem relatorio', () => {
  const rel = contexto().CONFIG.relatorios.filter((r) => r.vendas);
  assert.deepEqual(json(rel), [{ aba: 'VENDAS REGIONAL', vendas: 'historico', carga: 'vendas' }, { aba: 'VENDAS REGIONAL 2.0', vendas: 'ano', carga: 'vendas' }]);
});

test('consulta do historico repete os filtros do relatorio', () => {
  const q = contexto().vendasSoql_('historico');
  ['Proposta Reprovada', "Name LIKE '%taxa%'", "Name LIKE '%COMAP%'", "Imobiliaria__r.Name != '--'",
    'DirecionalVendas__c = true OR Termo_de_reserva__c = true', "Regional_Comercial__c = 'RJ' AND Regional__c = 'RJ'",
    'FROM Contratos__r'].forEach((t) => assert.ok(q.includes(t), t));
  assert.ok(!q.includes('DataConfirmacaoVenda2__c = THIS_YEAR'));
});

test('consulta 2.0 nao exclui Proposta Reprovada e pega o ano corrente', () => {
  const q = contexto().vendasSoql_('ano');
  assert.ok(!q.includes("'Proposta Reprovada'"));
  assert.ok(q.includes('DataConfirmacaoVenda2__c = THIS_YEAR'));
});

test('uma linha por OP: contrato cancelado ignorado, OP so com cancelado sai, sem contrato entra', () => {
  const c = contexto();
  const op = (n, contratos) => ({
    Name: 'OP-' + n,
    Cotacao__r: { TotalRecebidoBoleto__c: n === 1 ? 1 : 0.5, Total_Recebido_Cartao__c: null },
    Empreendimento__r: { Name: 'E', Regional_Comercial__c: 'SP CAPITAL', UnidadeDeNegocio__c: 'Riva', CidadeObra__c: 'SÃO PAULO' },
    Contratos__r: contratos === null ? null : { records: contratos }
  });
  const linhas = c.linhasVendas_([
    op(1, [{ Status: 'Cancelado', Data_1_envio_secretaria__c: '2026-01-01T10:00:00.000+0000' },
      { Status: 'Ativado', Data_1_envio_secretaria__c: '2026-02-01T10:00:00.000+0000' }]),
    op(2, [{ Status: 'Cancelado', Data_1_envio_secretaria__c: null }]),
    op(3, null)
  ]);
  const cab = c.VENDAS_COLUNAS.map((x) => x[0]);
  const col = (l, h) => l[cab.indexOf(h)];
  assert.deepEqual(json(linhas.map((l) => col(l, 'Nome da oportunidade'))), ['OP-1', 'OP-3']);
  assert.equal(col(linhas[0], 'Data 1º envio secretaria'), '2026-02-01T10:00:00.000+0000');
  assert.equal(col(linhas[0], 'Boleto/PIX Pago'), 'Sim');
  assert.equal(col(linhas[1], 'Boleto/PIX Pago'), 'Não');
  assert.equal(col(linhas[0], 'Cartão Pago'), 'Não');
  assert.equal(col(linhas[0], 'Regional comercial'), 'SP CAPITAL');
  assert.equal(col(linhas[0], 'Unidade de Negócio'), 'Riva');
  assert.equal(col(linhas[0], 'Cidade'), 'SÃO PAULO');
  assert.ok(!cab.includes('Oportunidade: Status Contrato'));
});

test('puxarVendas_ confere a contagem e devolve cabecalho, tipos e linhas', () => {
  const c = contexto();
  c.consultar_ = () => ({ registros: [{ Name: 'OP-9', Empreendimento__r: null, Contratos__r: null, Cotacao__r: null }], total: 1 });
  const d = c.puxarVendas_({ aba: 'VENDAS REGIONAL', vendas: 'historico' });
  assert.deepEqual(json(d.headers), json(c.VENDAS_COLUNAS.map((x) => x[0])));
  assert.equal(d.types.length, d.headers.length);
  assert.equal(d.rows.length, 1);
  c.consultar_ = () => ({ registros: [], total: 3 });
  assert.throws(() => c.puxarVendas_({ aba: 'VENDAS REGIONAL', vendas: 'historico' }), /CONTAGEM/);
});

/* A planilha nao aguenta gravar a regional inteira desde 2010 (46,5 mil vendas) numa execucao:
   historico a partir de 2025, pela mesma data que poe a venda no mes (2026-12-11). */
test('historico e cotacoes so a partir de 2025, pela confirmacao 2.0 ou pela data da venda', () => {
  const c = contexto();
  const q = c.vendasSoql_('historico');
  assert.ok(q.includes('(DataVenda__c >= 2025-01-01 OR DataConfirmacaoVenda2__c >= 2025-01-01)'), q);
  assert.ok(c.COTACOES_FILTRO.includes('(Opportunity.DataVenda__c >= 2025-01-01 OR Opportunity.DataConfirmacaoVenda2__c >= 2025-01-01)'), c.COTACOES_FILTRO);
});
