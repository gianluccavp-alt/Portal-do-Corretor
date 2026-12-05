// Envios D4Sign: o relatorio so entrega o dia da criacao; a data e hora vem do registro.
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
const dados = () => ({
  headers: ['Envio D4Sign: Nome de Envio D4Sign', 'Envio D4Sign: Status', 'Envio D4Sign: Data de criação'],
  types: ['string', 'picklist', 'date'],
  rows: [['D4S-1', 'Finalizado', '2026-12-03'], ['D4S-2', 'Cancelado', '2026-12-01']]
});

test('a criacao do envio passa a ser a data e hora do registro, em todas as paginas', () => {
  const ctx = contexto();
  const caminhos = [];
  ctx.sfFetchAll_ = ([p]) => {
    caminhos.push(p.path);
    return caminhos.length === 1
      ? [{ done: false, nextRecordsUrl: '/services/data/v62.0/query/01g-1', records: [{ Name: 'D4S-1', CreatedDate: '2026-12-03T00:58:00.000+0000' }] }]
      : [{ done: true, records: [{ Name: 'D4S-2', CreatedDate: '2026-12-01T15:00:00.000+0000' }] }];
  };
  const d = ctx.horaDosEnvios_(dados());
  assert.match(decodeURIComponent(caminhos[0]), /SELECT Name, CreatedDate FROM EnvioD4Sign__c/);
  assert.equal(caminhos[1], '/query/01g-1');
  assert.equal(d.types[2], 'datetime');
  assert.deepEqual(json(d.rows.map((r) => r[2])), ['2026-12-03T00:58:00.000+0000', '2026-12-01T15:00:00.000+0000']);
});

test('consulta so a regional e busca pelo nome o envio que ficou de fora', () => {
  const ctx = contexto();
  const consultas = [];
  ctx.sfFetchAll_ = ([p]) => {
    consultas.push(decodeURIComponent(p.path));
    return [{ done: true, records: [{ Name: 'D4S-' + consultas.length, CreatedDate: '2026-12-01T15:00:00.000+0000' }] }];
  };
  const d = ctx.horaDosEnvios_(dados());
  assert.equal(consultas.length, 2);
  assert.match(consultas[0], /WHERE Oportunidade__r\.RegionalComercial__c = 'SP INTERIOR'$/);
  assert.match(consultas[1], /WHERE Name IN \('D4S-2'\)$/);
  assert.ok(d.rows.every((r) => r[2].includes('T')));
});

test('envio que a consulta nao devolve continua no mesmo dia, sem virar o dia anterior', () => {
  const ctx = contexto();
  ctx.sfFetchAll_ = () => [{ done: true, records: [] }];
  const d = ctx.horaDosEnvios_(dados());
  const v = ctx.converterLinha_(d.rows[0], d.types)[2];
  assert.deepEqual([v.getFullYear(), v.getMonth() + 1, v.getDate(), v.getHours()], [2026, 12, 3, 0]);
});

test('se a consulta falhar, fica o dia do relatorio e a carga segue', () => {
  const ctx = contexto();
  ctx.sfFetchAll_ = () => { throw new Error('sem acesso ao objeto'); };
  const d = ctx.horaDosEnvios_(dados());
  assert.equal(d.types[2], 'date');
  assert.equal(d.rows[0][2], '2026-12-03');
});
