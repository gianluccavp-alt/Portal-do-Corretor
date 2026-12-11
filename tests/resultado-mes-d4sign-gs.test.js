// Envios D4Sign da regional inteira: consulta direta (SOQL) nos documentos PCV,
// com a data e hora de criacao do proprio envio.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function contexto() {
  const ctx = { Logger: { log: () => {} } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(require.resolve('../docs/apps-script-vendas-salesforce.gs'), 'utf8'), ctx);
  return ctx;
}
const json = (x) => JSON.parse(JSON.stringify(x));
const CAB = ['Envio D4Sign: Nome de Envio D4Sign', 'Template', 'Envio D4Sign: LInk do documento', 'Envio D4Sign: Oportunidade',
  'Envio D4Sign: Status', 'Envio D4Sign: Cliente assinou?', 'Envio D4Sign: Data de criação'];
const doc = (n) => ({
  Template__r: { Name: 'PCV Direcional' },
  Envio_D4Sign__r: { Name: 'D4S-' + n, link_documento__c: 'https://x/' + n, StatusName__c: 'Finalizado', Cliente_Assinou__c: true,
    CreatedDate: '2026-12-02T21:58:00.000+0000', Oportunidade__r: { Name: 'OP-' + n + ' - Cliente: A' } }
});

test('o carregador usa consulta direta para os envios D4Sign e para as cotacoes', () => {
  assert.deepEqual(json(contexto().CONFIG.relatorios), [
    { aba: 'VENDAS REGIONAL', vendas: 'historico', carga: 'vendas' }, { aba: 'VENDAS REGIONAL 2.0', vendas: 'ano', carga: 'vendas' },
    { aba: 'Envios D4Sign', d4sign: true, carga: 'apoio' }, { aba: 'Cotações', cotacoes: true, carga: 'apoio' }]);
});

test('envios D4Sign: mesmas colunas do relatorio, com data e hora do envio', () => {
  const ctx = contexto();
  const consultas = [];
  ctx.consultar_ = (q) => { consultas.push(q); return { registros: [doc(1)], total: 1 }; };
  const d = ctx.puxarD4sign_();
  assert.deepEqual(json(d.headers), CAB);
  const i = d.headers.indexOf('Envio D4Sign: Data de criação');
  assert.equal(d.types[i], 'datetime');
  assert.equal(d.rows[0][i], '2026-12-02T21:58:00.000+0000');
  assert.equal(d.rows[0][d.headers.indexOf('Envio D4Sign: Oportunidade')], 'OP-1 - Cliente: A');
  assert.match(consultas[0], /FROM Documento_Enviado__c WHERE Template__r\.Name LIKE '%PCV%'/);
  assert.match(consultas[0], /Envio_D4Sign__r\.Cotacao__r\.Empreendimento__r\.Regional_Comercial__c IN \('SP INTERIOR','SP CAPITAL','RJ'\)/);
});

test('envios D4Sign incompletos nao sao gravados', () => {
  const ctx = contexto();
  ctx.consultar_ = () => ({ registros: [doc(1)], total: 2 });
  assert.throws(() => ctx.puxarD4sign_(), /CONTAGEM/);
});

test('o carregador nao roda mais relatorio do Salesforce', () => {
  const ctx = contexto();
  ['porParticoes_', 'achatar_', 'horaDosEnvios_', 'rodar_', 'total_'].forEach((f) => assert.equal(typeof ctx[f], 'undefined', f));
});
