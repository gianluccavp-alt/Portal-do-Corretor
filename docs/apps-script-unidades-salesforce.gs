/**
 * Unidades do site de produtos: Salesforce -> uma aba por empreendimento na
 * "Planilha para SITE PRODUTO SPI" (a mesma da aba "base").
 *
 * ONDE FICA: arquivo UnidadesSalesforce.gs no MESMO projeto Apps Script de
 * docs/apps-script-vendas-salesforce.gs. Usa dele o login e a consulta (consultar_, campo_,
 * dentroDoHorario_ e CONFIG), entao usuario, senha e token continuam so nas Propriedades
 * daquele projeto e nao aparecem para quem edita a planilha do site.
 *
 * INSTALACAO (uma vez): cole o arquivo, execute atualizarUnidadesAgora (cria/preenche as
 * abas) e depois instalarGatilhoUnidades (a cada 15 minutos, das 7h as 22h).
 *
 * EMPREENDIMENTO NOVO: acrescente um item em UNI_EMPREENDIMENTOS, crie a aba, e ponha o gid dela em
 * assets/config.js (abaGid). O site le a aba pelo gid: nao apague nem recrie as abas.
 */

var UNI_PLANILHA = '1hXgz1AbzYeaP2xLbM5Vj9wcM-0CWd98FG4PY5ZusJac'; // == SHEET_CSV_URL (assets/config.js)
var UNI_GATILHO_MINUTOS = 15;

/* Unidades retomadas saem do empreendimento e vao para este, misturadas com as de outros
   produtos. O campo Bloco/Etapa delas guarda o codigo da obra de origem. */
var UNI_BNDU = 'Compra e Venda de Bens Imóveis V - BNDU SPI';

/* aba e nome na planilha = nome no Salesforce; obra = CodigoObra__c do empreendimento */
var UNI_EMPREENDIMENTOS = [
  { nome: 'Conquista Horizonte', obra: '449VB' },
  { nome: 'Conquista Macaúba', obra: '449V' }
];

/* Mesmos cabecalhos da aba "base", que o site ja le. [cabecalho, campo, formato] */
var UNI_COLUNAS = [
  ['Nome do Empreendimento', null, '@'],
  ['Produto Direcional: ID', 'Id', '@'],
  ['Produto Direcional: Produto Direcional', 'Name', '@'],
  ['Identificador', 'Identificador__c', '@'],
  ['Bloco/Etapa', 'BlocoEtapa__c', '@'],
  ['Final unidade', 'FinalUnidade__c', '0'],
  ['Andar', 'Andar__c', '0'],
  ['Tipo Planta/Área', 'Area__c', '@'],
  ['Valor Final Com Kit', 'ValorFinalComKit__c', '#,##0.00'],
  ['Valor de Avaliação Bancária', 'Valor_de_Avalia_o_Banc_ria__c', '#,##0.00'],
  ['Bônus Adimplência', 'B_nus_Adimpl_ncia__c', '#,##0.00'],
  ['B.A. da Unidade', 'B_A_da_Unidade__c', '#,##0.00'],
  ['Folga Promocional', 'B_A_Adicional__c', '#,##0.00'],
  ['Folga Volta ao Caixa', 'Folga_Volta_ao_Caixa__c', '#,##0.00'],
  ['Folga de Tabela', 'Valor_Folga__c', '#,##0.00'],
  ['Folga Campanha "G"', 'Folga_Campanha_G__c', '#,##0.00'],
  ['Desconto Campanha', 'Desconto_Campanha__c', '#,##0.00'],
  ['Folga Comercial', 'Folga_Comercial__c', '#,##0.00'],
  ['Valor Comercial Mínimo', 'Valor_Comercial_m_nimo__c', '#,##0.00'],
  ['VCM considerando Desconto Campanha', 'VCM_considerando_Desconto_Campanha__c', '#,##0.00'],
  ['Área privativa total', 'AreaCobertaFinal__c', '#,##0.00'],
  ['Área comum total', 'AreaComumTotal__c', '#,##0.00'],
  ['Status da unidade', 'StatusUnidade__c', '@'],
  ['Quantidade de vagas', 'QuantidadeVagas__c', '0'],
  ['Origem no Salesforce', 'Empreendimento__r.Name', '@']
];

/* ============================ PONTOS DE ENTRADA ============================ */

/** Gatilho automatico (respeita o horario do CONFIG). */
function atualizarUnidades() { if (dentroDoHorario_()) uniExecutar_(); }

/** Botao manual: atualiza agora, em qualquer horario. */
function atualizarUnidadesAgora() { uniExecutar_(); }

/** Liga a atualizacao automatica (nao mexe no gatilho das vendas). */
function instalarGatilhoUnidades() {
  removerGatilhoUnidades();
  ScriptApp.newTrigger('atualizarUnidades').timeBased().everyMinutes(UNI_GATILHO_MINUTOS).create();
}

function removerGatilhoUnidades() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'atualizarUnidades') ScriptApp.deleteTrigger(t);
  });
}

/* ================================= CARGA ================================== */

function uniExecutar_() {
  // consulta tudo antes de gravar: se o Salesforce falhar, as abas ficam como estavam
  var vivas = uniConsultar_(uniSoqlVivas_());
  if (!vivas.length) throw new Error('Nenhuma unidade veio do Salesforce: abas mantidas como estavam.');
  var retomadas = vivas.filter(function (r) { return campo_(r, 'Empreendimento__r.Name') === UNI_BNDU; });
  var originais = retomadas.length ? uniConsultar_(uniSoqlOriginais_(retomadas)) : [];
  var ss = SpreadsheetApp.openById(UNI_PLANILHA);
  Logger.log(UNI_EMPREENDIMENTOS.map(function (emp) {
    var linhas = uniLinhas_(emp, vivas, originais);
    uniGravar_(ss, emp.nome, linhas);
    return emp.nome + ': ' + linhas.length + ' unidades';
  }).join(' | '));
}

function uniConsultar_(soql) {
  var c = consultar_(soql);
  if (c.registros.length !== c.total) {
    throw new Error('CONTAGEM: vieram ' + c.registros.length + ' unidades e o Salesforce informa ' + c.total + '.');
  }
  return c.registros;
}

function uniLista_(valores) {
  return "('" + valores.map(function (v) { return String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }).join("','") + "')";
}

/** Unidades a venda ou reservadas. LIKE 'BL%' tira vagas de garagem e a unidade "1-Teste". */
function uniSoqlVivas_() {
  var campos = UNI_COLUNAS.map(function (c) { return c[1]; }).filter(Boolean);
  var nomes = UNI_EMPREENDIMENTOS.map(function (e) { return e.nome; }).concat(UNI_BNDU);
  return 'SELECT ' + campos.join(', ') + ' FROM Produto__c WHERE Empreendimento__r.Name IN ' + uniLista_(nomes) +
    " AND Identificador__c LIKE 'BL%' AND StatusUnidade__c NOT IN ('Vendida','Vendido','Quitado')" +
    " AND (NOT StatusUnidade__c LIKE 'Fora de venda%') ORDER BY Identificador__c";
}

/** Cadastro original das unidades retomadas, no proprio empreendimento. */
function uniSoqlOriginais_(retomadas) {
  return 'SELECT Identificador__c, BlocoEtapa__c, Andar__c, Empreendimento__r.Name FROM Produto__c' +
    ' WHERE Empreendimento__r.Name IN ' + uniLista_(UNI_EMPREENDIMENTOS.map(function (e) { return e.nome; })) +
    ' AND Identificador__c IN ' + uniLista_(retomadas.map(function (r) { return r.Identificador__c; }));
}

/** Linhas de um empreendimento: as proprias + as retomadas cuja obra de origem e a dele.
    Bloco e andar das retomadas vem do cadastro original: no BNDU o bloco e o codigo da obra
    e o andar pode estar errado (BL10-0307 estava no 3o e e do 2o, 2026-12-21). */
function uniLinhas_(emp, vivas, originais) {
  var porCodigo = {};
  originais.forEach(function (o) {
    if (campo_(o, 'Empreendimento__r.Name') === emp.nome) porCodigo[o.Identificador__c] = o;
  });
  return vivas.filter(function (r) {
    var dono = campo_(r, 'Empreendimento__r.Name');
    return dono === emp.nome || (dono === UNI_BNDU && String(campo_(r, 'BlocoEtapa__c')).trim() === emp.obra);
  }).map(function (r) {
    var retomada = campo_(r, 'Empreendimento__r.Name') === UNI_BNDU;
    var original = retomada ? porCodigo[r.Identificador__c] : null;
    return UNI_COLUNAS.map(function (c) {
      if (!c[1]) return emp.nome;
      if (retomada && c[1] === 'BlocoEtapa__c') {
        return (original && original.BlocoEtapa__c) || String(r.Identificador__c).split('-')[0];
      }
      if (original && c[1] === 'Andar__c' && original.Andar__c !== null) return original.Andar__c;
      return campo_(r, c[1]);
    });
  });
}

/** Grava por cima, numa chamada so, sem recriar a aba (o site le pelo gid). As linhas que
    sobraram da carga anterior sao apagadas na mesma gravacao. */
function uniGravar_(ss, aba, linhas) {
  var sh = ss.getSheetByName(aba) || ss.insertSheet(aba);
  var colunas = UNI_COLUNAS.length;
  var valores = [UNI_COLUNAS.map(function (c) { return c[0]; })].concat(linhas);
  var vazia = UNI_COLUNAS.map(function () { return ''; });
  while (valores.length < sh.getLastRow()) valores.push(vazia);
  if (sh.getMaxRows() < valores.length) sh.insertRowsAfter(sh.getMaxRows(), valores.length - sh.getMaxRows());
  if (sh.getMaxColumns() < colunas) sh.insertColumnsAfter(sh.getMaxColumns(), colunas - sh.getMaxColumns());
  var formatos = valores.map(function (_, i) { return UNI_COLUNAS.map(function (c) { return i ? c[2] : '@'; }); });
  sh.getRange(1, 1, valores.length, colunas).setNumberFormats(formatos).setValues(valores);
  sh.getRange(1, 1, 1, colunas).setFontWeight('bold').setBackground('#1F3864').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
  sh.getRange(1, 1).setNote('Atualizado em ' + Utilities.formatDate(new Date(), CONFIG.fuso, 'dd/MM/yyyy HH:mm') +
    ' direto do Salesforce. Nao edite: a proxima atualizacao sobrescreve.');
}
