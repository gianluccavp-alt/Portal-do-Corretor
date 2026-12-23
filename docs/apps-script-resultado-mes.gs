/* ============================================================
   RESULTADO DO MES - Google Apps Script Web App
   ------------------------------------------------------------
   Backend da pagina /resultado-mes do Portal do Corretor.
   Fica no MESMO projeto do script que copia os relatorios do Salesforce
   (docs/apps-script-vendas-salesforce.gs) e usa o CONFIG de la.
   Le as abas "VENDAS REGIONAL" e "VENDAS REGIONAL 2.0" (SPC, SPI e RJ) e devolve so
   as linhas do mes pedido, mais os envios D4Sign dessas OPs (aba "Envios D4Sign")
   e as cotacoes delas (aba "Cotações"). A senha e conferida AQUI, no servidor: sem ela
   nenhum dado sai da planilha.
   Tambem grava as marcacoes do comercial ("ato pago, nao vinculado" e RTC)
   na aba "Marcacoes", criada sozinha na primeira marcacao. Nao apague a aba:
   as vendas RTC voltariam a contar no resultado.
   O botao de atualizar da pagina chama atualizarPeloBotao (do script de vendas),
   no maximo uma vez a cada RES_INTERVALO_MIN minutos para todo mundo: o
   Salesforce limita a 500 execucoes de relatorio por hora na empresa inteira.
   Cada atualizacao gasta ~19 (vendas e D4Sign; as cotacoes vem por consulta
   direta, fora da cota). No pior caso, 14 x 19 = ~270 por hora.

   ---------- COMO PUBLICAR (uma vez) ----------
   1. No editor do Apps Script: Arquivos > "+" > Script > nome "ResultadoMes"
      > cole este arquivo > salvar.
   2. Em configurarSenhaResultado, troque COLOQUE_A_SENHA_AQUI pela senha,
      Executar, e apague a senha do codigo de novo.
   3. Selecione testeResultado > Executar > confira o log.
   4. Implantar > Nova implantacao > Tipo: App da Web
        Executar como: Eu
        Quem tem acesso: Qualquer pessoa
   5. Copie a URL que termina em /exec e cole em
      window.RESULTADO_MES_APPS_SCRIPT_URL (assets/config.js).

   Mudou o codigo depois? Implantar > Gerenciar implantacoes > editar >
   Nova versao (a URL /exec continua a mesma).
   Trocar a senha: edite configurarSenhaResultado e rode de novo.
   ============================================================ */

var RES_PROP_SENHA = 'RESULTADO_MES_SENHA';
var RES_CACHE_MIN = 10;
var RES_CACHE_PEDACO = 45000;       // o cache aceita 100 KB por chave; acento ocupa 2 bytes
var RES_INTERVALO_MIN = 5;          // entre atualizacoes pedidas pelo botao
var RES_ESPERA_MS = 4 * 60 * 1000;  // quanto esperar uma atualizacao que ja esta rodando
var RES_ABA_MARCAS = 'Marcacoes';
var RES_CAB_MARCAS = ['OP', 'Ato pago nao vinculado em', 'RTC em'];

/* O repositorio e PUBLICO: a senha real NAO fica aqui. No editor do Apps
   Script, troque o texto abaixo pela senha, rode uma vez e apague de novo
   (ela fica guardada nas Propriedades do script). */
function configurarSenhaResultado() {
  PropertiesService.getScriptProperties().setProperty(RES_PROP_SENHA, 'COLOQUE_A_SENHA_AQUI');
  Logger.log('Senha da pagina /resultado-mes configurada.');
}

function testeResultado() {
  var mes = Utilities.formatDate(new Date(), CONFIG.fuso, 'yyyy-MM');
  var r = resMes_(mes);
  Logger.log('Mes ' + mes + ': ' + r.abas.map(function (a) { return a.aba + ' ' + a.linhas.length + ' linhas'; }).join(' | ') +
    ' | D4Sign: ' + (r.d4sign ? r.d4sign.linhas.length + ' envios' : 'aba Envios D4Sign ainda nao existe') +
    ' | meses disponiveis: ' + r.meses.length + ' | atualizado: ' + r.atualizadoEm);
}

function ResFalha(codigo, mensagem) { this.codigo = codigo; this.message = mensagem; }

function doPost(e) {
  var resposta;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var senha = PropertiesService.getScriptProperties().getProperty(RES_PROP_SENHA);
    if (!senha || req.senha !== senha) throw new ResFalha('senha', 'Senha incorreta.');
    if (req.acao === 'marcar') {
      resposta = resMarcar_(String(req.op || ''), String(req.campo || ''), req.valor === true);
      resposta.ok = true;
      return resJson_(resposta);
    }
    if (req.acao === 'atualizar') {
      resposta = resAtualizar_();
      resposta.ok = true;
      return resJson_(resposta);
    }
    if (req.acao !== 'mes') throw new ResFalha('interno', 'Acao desconhecida.');
    var mes = String(req.mes || '');
    // mes (2026-11), trimestre (2026-T4) ou ano (2026)
    if (!/^\d{4}(-(\d{2}|T[1-4]))?$/.test(mes)) mes = Utilities.formatDate(new Date(), CONFIG.fuso, 'yyyy-MM');
    resposta = resMesComCache_(mes);
    // fora do cache: uma marcacao nova aparece na hora para todo mundo
    resposta.marcas = resLerMarcas_();
    resposta.baseAutomatica = resBaseAutomatica_();
    resposta.ok = true;
  } catch (err) {
    resposta = err instanceof ResFalha
      ? { ok: false, erro: err.codigo, mensagem: err.message }
      : { ok: false, erro: 'interno', mensagem: String((err && err.message) || err) };
  }
  return resJson_(resposta);
}

function resJson_(resposta) {
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

/* Busca os relatorios no Salesforce a pedido da pagina. Devolve
   { situacao: 'atualizado' | 'recente', atualizadoEm, aguardeSeg }. */
function resAtualizar_() {
  var props = PropertiesService.getScriptProperties();
  var ler = function () { return props.getProperty('ULTIMA_ATUALIZACAO') || ''; };
  var antes = ler();
  var base = resBaseAutomatica_();

  var trava = LockService.getScriptLock(); // a mesma que atualizarPeloBotao usa
  if (!trava.tryLock(1000)) return resEsperar_(trava, antes, ler);
  trava.releaseLock();

  var intervalo = RES_INTERVALO_MIN * 60;
  var idade = antes ? (Date.now() - Date.parse(antes.replace(' ', 'T') + '-03:00')) / 1000 : Infinity;
  if (idade < intervalo) return { situacao: 'recente', atualizadoEm: antes, aguardeSeg: Math.ceil(intervalo - idade) };
  /* tentativa que falhou tambem conta: insistir gasta relatorio e pode bloquear o login */
  var desdeTentativa = (Date.now() - Number(props.getProperty('RES_TENTATIVA') || 0)) / 1000;
  if (desdeTentativa < intervalo) {
    throw new ResFalha('interno', 'A última tentativa não deu certo. Tente de novo em ' + Math.ceil((intervalo - desdeTentativa) / 60) + ' min.');
  }
  props.setProperty('RES_TENTATIVA', String(Date.now()));

  atualizarPeloBotao();
  var depois = ler();
  /* sem mudanca: outra atualizacao pegou a trava primeiro */
  if (depois === antes) return resEsperar_(trava, antes, ler);
  props.setProperty('RES_MANUAL', depois);
  props.setProperty('RES_BASE_AUTO', base);
  return { situacao: 'atualizado', atualizadoEm: depois };
}

function resEsperar_(trava, antes, ler) {
  if (trava.tryLock(RES_ESPERA_MS)) trava.releaseLock();
  var depois = ler();
  if (depois === antes) throw new ResFalha('interno', 'A atualização em andamento não terminou. Tente de novo em alguns minutos.');
  return { situacao: 'atualizado', atualizadoEm: depois };
}

/* Hora da ultima atualizacao automatica: e dela que a pagina calcula a proxima,
   porque o botao nao muda o relogio do gatilho. */
function resBaseAutomatica_() {
  var props = PropertiesService.getScriptProperties();
  var ultima = props.getProperty('ULTIMA_ATUALIZACAO') || '';
  return ultima && ultima === props.getProperty('RES_MANUAL') ? props.getProperty('RES_BASE_AUTO') || ultima : ultima;
}

/* { 'OP-1': { ato: 'yyyy-MM-dd HH:mm', rtc: '' } } */
function resLerMarcas_() {
  var sh = SpreadsheetApp.openById(CONFIG.planilhaId).getSheetByName(RES_ABA_MARCAS);
  var marcas = {};
  if (!sh || sh.getLastRow() < 2) return marcas;
  sh.getRange(2, 1, sh.getLastRow() - 1, RES_CAB_MARCAS.length).getDisplayValues().forEach(function (l) {
    var op = resOp_(l[0]);
    if (op && (l[1] || l[2])) marcas[op] = { ato: l[1], rtc: l[2] };
  });
  return marcas;
}

/* Liga ou desliga uma marcacao (uma linha por OP). Usa o UserLock porque o
   ScriptLock fica preso durante a carga do Salesforce, que leva minutos; o
   Web App roda sempre como o dono, entao ele serializa as gravacoes. */
function resMarcar_(op, campo, valor) {
  if (!/^OP-\d+$/.test(op)) throw new ResFalha('interno', 'OP invalida.');
  var coluna = campo === 'ato' ? 2 : campo === 'rtc' ? 3 : 0;
  if (!coluna) throw new ResFalha('interno', 'Marcacao desconhecida.');
  var lock = LockService.getUserLock();
  if (!lock.tryLock(20000)) throw new ResFalha('interno', 'Outra marcacao esta sendo salva. Tente de novo.');
  try {
    var planilha = SpreadsheetApp.openById(CONFIG.planilhaId);
    var sh = planilha.getSheetByName(RES_ABA_MARCAS);
    if (!sh) {
      sh = planilha.insertSheet(RES_ABA_MARCAS);
      sh.getRange('A:C').setNumberFormat('@'); // a data fica como texto
      sh.appendRow(RES_CAB_MARCAS);
      sh.setFrozenRows(1);
    }
    var ultima = sh.getLastRow();
    var ops = ultima > 1 ? sh.getRange(2, 1, ultima - 1, 1).getDisplayValues() : [];
    var linha = 0;
    for (var i = 0; i < ops.length; i++) if (ops[i][0] === op) { linha = i + 2; break; }
    if (!linha) {
      linha = ultima + 1;
      sh.getRange(linha, 1, 1, 3).setNumberFormat('@').setValues([[op, '', '']]);
    }
    var agora = valor ? Utilities.formatDate(new Date(), CONFIG.fuso, 'yyyy-MM-dd HH:mm') : '';
    sh.getRange(linha, coluna).setNumberFormat('@').setValue(agora);
    var atual = sh.getRange(linha, 1, 1, 3).getDisplayValues()[0];
    SpreadsheetApp.flush();
    return { op: op, marca: { ato: atual[1], rtc: atual[2] } };
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: false, erro: 'interno', mensagem: 'Use POST.' }))
    .setMimeType(ContentService.MimeType.JSON);
}

/* A chave do cache muda a cada atualizacao do Salesforce: depois de uma carga
   nova, a proxima consulta ja le a planilha de novo. */
function resMesComCache_(mes) {
  var versao = PropertiesService.getScriptProperties().getProperty('ULTIMA_ATUALIZACAO') || '';
  var chave = 'RES_' + mes + '_' + versao.replace(/\D/g, '');
  var cache = CacheService.getScriptCache();
  var salvo = resCacheLer_(cache, chave);
  if (salvo) return JSON.parse(salvo);
  var r = resMes_(mes);
  resCacheGravar_(cache, chave, JSON.stringify(r));
  return r;
}

/* resposta grande (um ano inteiro) vai em pedacos: a chave guarda quantos sao */
function resCacheGravar_(cache, chave, texto) {
  var itens = {};
  var n = 0;
  for (var i = 0; i < texto.length; i += RES_CACHE_PEDACO) itens[chave + '_' + (n++)] = texto.substr(i, RES_CACHE_PEDACO);
  itens[chave] = String(n);
  try { cache.putAll(itens, RES_CACHE_MIN * 60); } catch (e) { Logger.log('Cache nao gravado: ' + e.message); }
}

/* faltando um pedaco que seja, devolve null e a planilha e lida de novo */
function resCacheLer_(cache, chave) {
  var n = Number(cache.get(chave));
  if (!n) return null;
  var chaves = [];
  for (var i = 0; i < n; i++) chaves.push(chave + '_' + i);
  var itens = cache.getAll(chaves);
  if (chaves.some(function (k) { return !itens[k]; })) return null;
  return chaves.map(function (k) { return itens[k]; }).join('');
}

function resMes_(mes) {
  var planilha = SpreadsheetApp.openById(CONFIG.planilhaId);
  var meses = {};
  var ops = {};
  var abas = CONFIG.relatorios.filter(function (rel) { return !rel.d4sign && !rel.cotacoes; }).map(function (rel) {
    var sh = planilha.getSheetByName(rel.aba);
    if (!sh || sh.getLastRow() < 2) return { aba: rel.aba, cabecalho: [], linhas: [] };
    var valores = sh.getDataRange().getValues();
    var cab = valores[0].map(String);
    var iVenda = cab.indexOf('Data da venda');
    var iConf = cab.indexOf('Data Confirmação Venda 2.0');
    if (iVenda < 0 || iConf < 0) throw new ResFalha('interno', 'Aba ' + rel.aba + ' sem as colunas de data.');
    var iNome = cab.indexOf('Nome da oportunidade');
    var linhas = [];
    for (var i = 1; i < valores.length; i++) {
      var bruta = valores[i];
      var mVenda = resMesDe_(bruta[iVenda]);
      var mConf = resMesDe_(bruta[iConf]);
      var mesConta = mConf || mVenda;
      if (mesConta) meses[mesConta] = true;
      // devolve tudo que PODE contar no mes; a regra final e aplicada na pagina.
      // So formata as linhas do mes: formatar a planilha toda leva ~30 s.
      if (resNoPeriodo_(mVenda, mes) || resNoPeriodo_(mConf, mes)) {
        linhas.push(bruta.map(resCelula_));
        var op = resOp_(bruta[iNome]);
        if (op) ops[op] = true;
      }
    }
    return { aba: rel.aba, cabecalho: cab, linhas: linhas };
  });
  return {
    mes: mes,
    meses: Object.keys(meses).filter(function (m) { return /^\d{4}-\d{2}$/.test(m); }).sort().reverse(),
    atualizadoEm: PropertiesService.getScriptProperties().getProperty('ULTIMA_ATUALIZACAO') || '',
    intervaloMinutos: CONFIG.intervaloMinutos,
    abas: abas,
    d4sign: resD4sign_(planilha, ops),
    cotacoes: resCotacoes_(planilha, ops, mes)
  };
}

/* 'yyyy-MM' pertence ao periodo pedido? (mesma regra de assets/resultado-mes.js) */
function resNoPeriodo_(mes, periodo) {
  if (!mes) return false;
  var tri = periodo.match(/^(\d{4})-T([1-4])$/);
  if (tri) return mes.slice(0, 4) === tri[1] && Math.ceil(Number(mes.slice(5, 7)) / 3) === Number(tri[2]);
  return mes.indexOf(periodo) === 0;
}

function resOp_(v) {
  var m = String(v || '').match(/OP-\d+/i);
  return m ? m[0].toUpperCase() : '';
}

/* Envios das OPs do mes, so com o necessario: o link do documento nao sai da
   planilha e a oportunidade vai apenas como numero da OP. Sem a aba, devolve
   null e a pagina mostra a assinatura como indisponivel. */
function resD4sign_(planilha, ops) {
  var cfg = CONFIG.relatorios.filter(function (rel) { return rel.d4sign; })[0];
  var sh = cfg && planilha.getSheetByName(cfg.aba);
  if (!sh || sh.getLastRow() < 2) return null;
  var valores = sh.getDataRange().getValues();
  var cab = valores[0].map(String);
  var nomes = ['Envio D4Sign: Oportunidade', 'Envio D4Sign: Status', 'Envio D4Sign: Cliente assinou?', 'Envio D4Sign: Data de criação'];
  var idx = nomes.map(function (n) { return cab.indexOf(n); });
  if (idx.some(function (i) { return i < 0; })) throw new ResFalha('interno', 'Aba ' + cfg.aba + ' sem as colunas do D4Sign.');
  var linhas = [];
  for (var i = 1; i < valores.length; i++) {
    var op = resOp_(valores[i][idx[0]]);
    if (!ops[op]) continue;
    linhas.push([op, resCelula_(valores[i][idx[1]]), resCelula_(valores[i][idx[2]]), resCelula_(valores[i][idx[3]])]);
  }
  return { cabecalho: nomes, linhas: linhas };
}

/* Cotacoes das OPs pedidas (so a OP e o status) e, em "canceladas", as vendas
   facilitadas que cairam no periodo. Sem a aba, devolve null e o grafico do ano
   fica sem as facilitadas canceladas. */
function resCotacoes_(planilha, ops, periodo) {
  var cfg = CONFIG.relatorios.filter(function (rel) { return rel.cotacoes; })[0];
  var sh = cfg && planilha.getSheetByName(cfg.aba);
  if (!sh || sh.getLastRow() < 2) return null;
  var valores = sh.getDataRange().getValues();
  var cab = valores[0].map(String);
  var iOp = cab.indexOf('Nome da oportunidade');
  var iStatus = cab.indexOf('Status');
  if (iOp < 0 || iStatus < 0) {
    // so o grafico usa as cotacoes: cabecalho errado nao derruba a pagina
    Logger.log('Aba ' + cfg.aba + ' sem as colunas Nome da oportunidade e Status.');
    return null;
  }
  var linhas = [];
  for (var i = 1; i < valores.length; i++) {
    var op = resOp_(valores[i][iOp]);
    if (ops[op]) linhas.push([op, String(valores[i][iStatus] || '').trim()]);
  }
  return { cabecalho: ['Oportunidade', 'Status'], linhas: linhas, canceladas: resCanceladas_(valores, periodo) };
}

/* Facilitada cancelada: a OP nao tem cotacao Aprovada, tem cotacao Cancelada e o
   "Venda facilitada" esta marcado na OP ou em uma das canceladas (depois da queda
   a OP costuma ser desmarcada). Uma linha por OP, com as mesmas exclusoes dos
   relatorios de vendas: regional SP, sem taxa/COMAP e com imobiliaria. */
function resCanceladas_(valores, periodo) {
  var cab = valores[0].map(String);
  var i = {};
  ['Nome da oportunidade', 'Status', 'Cotação facilitada', 'Venda facilitada', 'Regional', 'Imobiliária',
    'Data da venda', 'Data Confirmação Venda 2.0'].forEach(function (n) { i[n] = cab.indexOf(n); });
  var saida = { cabecalho: cab, linhas: [] };
  if (Object.keys(i).some(function (n) { return i[n] < 0; })) return saida;
  var porOp = {};
  var ordem = [];
  for (var l = 1; l < valores.length; l++) {
    var linha = valores[l];
    var op = resOp_(linha[i['Nome da oportunidade']]);
    if (!op) continue;
    var o = porOp[op];
    if (!o) { o = porOp[op] = {}; ordem.push(op); }
    var status = String(linha[i.Status] || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (status.indexOf('aprovad') === 0) o.aprovada = true;
    if (status.indexOf('cancelad') !== 0) continue;
    o.linha = linha;
    if (resSim_(linha[i['Cotação facilitada']]) || resSim_(linha[i['Venda facilitada']])) o.facilitada = true;
  }
  ordem.forEach(function (op) {
    var o = porOp[op];
    if (o.aprovada || !o.facilitada) return;
    var b = o.linha;
    var imob = String(b[i['Imobiliária']] || '').trim();
    var regional = String(b[i.Regional]).trim();
    if ((regional !== 'SP' && regional !== 'RJ') || !imob || imob === '--') return;
    if (/taxa|comap/i.test(String(b[i['Nome da oportunidade']]))) return;
    var mes = resMesDe_(b[i['Data Confirmação Venda 2.0']]) || resMesDe_(b[i['Data da venda']]);
    if (mes && resNoPeriodo_(mes, periodo)) saida.linhas.push(b.map(resCelula_));
  });
  return saida;
}

function resSim_(v) { return v === true || /^(true|sim|verdadeiro)$/i.test(String(v)); }

/* 'yyyy-MM' de uma celula de data (o fuso do projeto e o de Sao Paulo) */
function resMesDe_(v) {
  if (v instanceof Date) return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2);
  var m = String(v || '').match(/^(\d{4})-(\d{2})/);
  return m ? m[1] + '-' + m[2] : '';
}

/* Monta a data na mao (o fuso do projeto e o de Sao Paulo): formatDate e lento
   demais para um ano inteiro de linhas. */
function resCelula_(v) {
  if (v instanceof Date) {
    var dois = function (n) { return ('0' + n).slice(-2); };
    var data = v.getFullYear() + '-' + dois(v.getMonth() + 1) + '-' + dois(v.getDate());
    var temHora = v.getHours() || v.getMinutes() || v.getSeconds();
    return temHora ? data + 'T' + dois(v.getHours()) + ':' + dois(v.getMinutes()) : data;
  }
  return v;
}
