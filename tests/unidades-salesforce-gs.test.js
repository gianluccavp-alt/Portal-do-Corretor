// Carga das unidades (Salesforce -> uma aba por empreendimento) e leitura dessas abas pelo site.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ler = (f) => fs.readFileSync(require.resolve('../' + f), 'utf8');
const json = (x) => JSON.parse(JSON.stringify(x));

function gs() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(ler('docs/apps-script-vendas-salesforce.gs'), ctx);
  vm.runInContext(ler('docs/apps-script-unidades-salesforce.gs'), ctx);
  return ctx;
}
const BNDU = 'Compra e Venda de Bens Imóveis V - BNDU SPI';
const un = (dono, cod, bloco, andar, mais) => ({
  Id: 'x' + cod, Name: `Apartamento ${cod} - ${dono}`, Identificador__c: cod, BlocoEtapa__c: bloco, Andar__c: andar,
  FinalUnidade__c: +cod.slice(-2), Area__c: 'TIPO 2Q', StatusUnidade__c: 'Disponível', ValorFinalComKit__c: 200000,
  Empreendimento__r: { Name: dono }, ...mais
});
const VIVAS = [
  un('Conquista Horizonte', 'BL02-0207', 'BL-02', 1, { StatusUnidade__c: 'Mirror' }),
  un(BNDU, 'BL10-0307', '449VB', 3), un(BNDU, 'BL07-0312', '449V', 3), un(BNDU, 'BL05-0207', '466V', 2)
];
const ORIGINAIS = [
  un('Conquista Horizonte', 'BL10-0307', 'BL-10', 2), un('Conquista Macaúba', 'BL10-0307', 'BL10', 3),
  un('Conquista Macaúba', 'BL07-0312', 'BL07', 3)
];

test('BNDU é separado pela obra de origem; outras obras ficam de fora', () => {
  const g = gs();
  const cods = (i) => json(g.uniLinhas_(g.UNI_EMPREENDIMENTOS[i], VIVAS, ORIGINAIS)).map((l) => l[3]);
  assert.deepEqual(cods(0), ['BL02-0207', 'BL10-0307']);
  assert.deepEqual(cods(1), ['BL07-0312']);
});

test('retomada usa nome do produto, e bloco e andar do cadastro original do mesmo empreendimento', () => {
  const g = gs();
  const l = json(g.uniLinhas_(g.UNI_EMPREENDIMENTOS[0], VIVAS, ORIGINAIS))[1];
  assert.equal(l[0], 'Conquista Horizonte');
  assert.equal(l[4], 'BL-10');
  assert.equal(l[6], 2);
  assert.equal(l[24], BNDU);
  const semOriginal = json(g.uniLinhas_(g.UNI_EMPREENDIMENTOS[0], VIVAS, []))[1];
  assert.equal(semOriginal[4], 'BL10');
  assert.equal(semOriginal[6], 3);
});

test('consulta tira vendidas, fora de venda e a unidade de teste', () => {
  const q = gs().uniSoqlVivas_();
  for (const t of ["'Vendida','Vendido','Quitado'", "'Fora de venda%'", "LIKE 'BL%'", BNDU]) assert.ok(q.includes(t), t);
});

test('gravar apaga na mesma chamada as linhas que sobraram da carga anterior', () => {
  const g = gs();
  let gravado;
  const faixa = new Proxy({}, { get: (_, k) => (v) => { if (k === 'setValues') gravado = v; return faixa; } });
  const sh = { getLastRow: () => 5, getMaxRows: () => 5, getMaxColumns: () => 26, getRange: () => faixa, setFrozenRows() {} };
  g.Utilities = { formatDate: () => '' };
  g.uniGravar_({ getSheetByName: () => sh }, 'Conquista Macaúba', g.uniLinhas_(g.UNI_EMPREENDIMENTOS[1], VIVAS, ORIGINAIS));
  assert.equal(gravado.length, 5);
  assert.equal(gravado[1][3], 'BL07-0312');
  assert.ok(gravado.slice(2).every((l) => l.every((v) => v === '')));
});

test('site: cabeçalhos da aba batem com os da base e cada empreendimento novo aponta para a sua aba', () => {
  const g = gs();
  const ctx = { window: { location: { search: '' } }, document: { addEventListener() {} }, setTimeout() {}, console, Image: function () {} };
  vm.createContext(ctx);
  vm.runInContext(ler('assets/config.js'), ctx);
  vm.runInContext(ler('assets/data.js'), ctx);
  const w = ctx.window;
  const gids = [];
  g.UNI_EMPREENDIMENTOS.forEach((e, i) => {
    const emp = w.CITIES.flatMap((c) => c.empreendimentos).find((x) => x.sheetName === e.nome);
    assert.ok(emp && emp.abaGid, e.nome);
    gids.push(emp.abaGid);
    assert.ok(w.csvUnidadesUrl(emp).endsWith('gid=' + emp.abaGid));
    w.CURRENT_EMP = w.findEmpreendimento(emp.id);
    const cab = g.UNI_COLUNAS.map((c) => c[0]);
    const rows = json(g.uniLinhas_(e, VIVAS, ORIGINAIS)).map((l) => Object.fromEntries(cab.map((c, j) => [c, String(l[j])])));
    const us = ctx.rowsToUnits(rows, e.nome);
    assert.equal(us.length, i === 0 ? 2 : 1);
    /* meio ou ponta sai do final e do numero de finais do bloco (912 unidades conferidas pela area no Salesforce) */
    const bloco = Number(/BL(\d+)/.exec(rows[0]['Identificador'])[1]), final = Number(rows[0]['Final unidade']);
    const ponta = (emp.blocosDe8.includes(bloco) ? [2, 3, 6, 7] : [3, 4, 9, 10]).includes(final);
    assert.equal(us[0].tipoLabel, ponta ? '2Q Tipo - Ponta' : '2Q Tipo - Meio');
  });
  assert.equal(new Set(gids).size, gids.length);
  assert.equal(w.csvUnidadesUrl(w.findEmpreendimento('village-gaia')), w.SHEET_CSV_URL);
});

test('site: meio e ponta seguem o número de finais do bloco', () => {
  const ctx = { window: { location: { search: '' } }, document: { addEventListener() {} }, setTimeout() {}, console, Image: function () {} };
  vm.createContext(ctx);
  vm.runInContext(ler('assets/config.js') + ';' + ler('assets/data.js'), ctx);
  const w = ctx.window;
  const tipo = (id, cod, planta) => {
    w.CURRENT_EMP = w.findEmpreendimento(id);
    return ctx.rowsToUnits([{ 'Nome do Empreendimento': w.CURRENT_EMP.sheetName, 'Status da Unidade': 'Disponível', 'Identificador': cod,
      'Andar': String(Number(cod.slice(5, 7)) - 1), 'Final unidade': String(Number(cod.slice(-2))), 'Tipo Planta/Área': planta, 'Bloco/Etapa': cod.slice(0, 4), 'Valor Final Com Kit': '200.000,00' }], w.CURRENT_EMP.sheetName)[0].tipoLabel;
  };
  assert.equal(tipo('conquista-horizonte', 'BL03-0102', 'Terreo 2Q C/ AP'), '2Q Garden - Ponta');
  assert.equal(tipo('conquista-horizonte', 'BL03-0406', 'TIPO 2Q'), '2Q Tipo - Ponta');
  assert.equal(tipo('conquista-horizonte', 'BL04-0204', 'TIPO 2Q'), '2Q Tipo - Meio');
  assert.equal(tipo('conquista-horizonte', 'BL02-0206', 'TIPO 2Q'), '2Q Tipo - Meio');
  assert.equal(tipo('conquista-horizonte', 'BL02-0404', 'TIPO 2Q'), '2Q Tipo - Ponta');
  assert.equal(tipo('conquista-macauba', 'BL01-0207', 'TIPO 2Q'), '2Q Tipo - Ponta');
});
