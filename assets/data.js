/* ============================================================
   MOTOR DE DADOS - Site Produtos SPI
   Reaproveita a logica do portal original, mas filtrando pela
   coluna "Nome do Empreendimento".
   ============================================================ */

var units = [];              // unidades do empreendimento atual (apos filtro)
var activeFilter = 'todos';
var activeSol = 'todos';
var activeTorre = 'todos';
var activeAndar = 'todos'; // 'todos' | numero do andar em texto ('0' = Terreo)
var activeVaga = 'todos';    // 'todos' | 'com' (vagas > 0) | 'sem' (vagas = 0)
var activePremio = 'com';    // 'com' = Com Premio (padrao) | 'sem' = Sem Premio
var activePromo = 'todos';   // 'todos' | 'promo' (so as unidades marcadas em /promocionais)
var activeStatus = 'todos';  // 'todos' | 'disponivel' | 'mirror' (coluna "Status da unidade")
var viewMode = 'list';       // 'list' (padrao) | 'cards'
var NASCENTE_FINAIS = [3, 4, 5, 6];

var AREA_MAP = { '1q':48, '2q-meio':48, '2q-ponta':46, 'terreo-meio':55, 'terreo-ponta':66 };
var TIPO_LABEL = {
  '1q':'Studio 1Q', '2q-meio':'2Q C/S - Meio', '2q-ponta':'2Q C/S - Ponta',
  'terreo-meio':'Terreo C/S C/ AP - Meio', 'terreo-ponta':'Terreo C/S C/ AP - Ponta'
};

/* ---------- helpers ---------- */
/* link do Match de Unidades (?un=BL02-0202): filtra a torre e rola ate a unidade (uma vez) */
var UNIDADE_ALVO = (function () {
  var m = /[?&]un=([^&]*)/.exec(window.location.search || '');
  var c = m ? decodeURIComponent(m[1]).match(/^BL(\d+)-(\d+)$/i) : null;
  /* "0202" -> 2o andar, final 02 (mesma leitura do Match) */
  return c ? { torre: parseInt(c[1], 10), andar: parseInt(c[2].slice(0, -2) || '0', 10),
               final: parseInt(c[2].slice(-2), 10), rolou: false } : null;
})();
function ehUnidadeAlvo(u) {
  return !!UNIDADE_ALVO && blocoNum(u.bl) === UNIDADE_ALVO.torre && u.andar === UNIDADE_ALVO.andar && u.f === UNIDADE_ALVO.final;
}
function focaUnidadeAlvo() {
  if (!UNIDADE_ALVO || UNIDADE_ALVO.rolou) return;
  UNIDADE_ALVO.rolou = true;
  var opt = document.getElementById('torre-opt-' + UNIDADE_ALVO.torre);
  if (opt) setTorre(String(UNIDADE_ALVO.torre), opt);
  var el = document.querySelector('#units-grid .u-alvo');
  if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'instant', block: 'center' }); }, 80);
}
function blocoNum(bl) { var m = ('' + (bl || '')).match(/\d+/); return m ? parseInt(m[0], 10) : 1; }
// Nascente pode depender do bloco (via emp.solNascente); senao usa o padrao global
function unitNascente(u) {
  var emp = window.CURRENT_EMP;
  if (emp && emp.solNascente) {
    var list = emp.solNascente[blocoNum(u.bl)] || emp.solNascente['default'] || [];
    return list.indexOf(u.f) >= 0;
  }
  return NASCENTE_FINAIS.indexOf(u.f) >= 0;
}
function getSol(u) { return unitNascente(u) ? 'Nascente' : 'Poente'; }
// Quantidade de vagas (coluna da planilha) so e exibida/filtrada nos produtos de Ribeirao Preto
function showVagasQtd() {
  var emp = window.CURRENT_EMP;
  return !!(emp && emp._cityId === 'ribeirao-preto');
}
// Filtro Promocional so nos produtos de Ribeirao Preto (mesma regra da badge)
function showPromoFilter() {
  var emp = window.CURRENT_EMP;
  return !!(emp && emp._cityId === 'ribeirao-preto');
}
var VAGA_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M5 11l1.6-4.4A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.6L19 11"></path>' +
  '<rect x="3" y="11" width="18" height="6" rx="2"></rect>' +
  '<circle cx="7.5" cy="17.5" r="1.4"></circle><circle cx="16.5" cy="17.5" r="1.4"></circle></svg>';
function vagasBadgeHtml(u) {
  if (!showVagasQtd() || u.vagas == null) return '';
  var lbl = u.vagas === 1 ? '1 vaga' : u.vagas + ' vagas';
  return '<span class="u-vagas' + (u.vagas > 0 ? '' : ' none') + '" title="Vagas de garagem">' + VAGA_SVG + lbl + '</span>';
}
var INFO_SVG = '<svg class="u-badge-promo-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
// Empreendimento tem opcao de Premio quando alguma unidade carregada tem Folga Volta ao Caixa > 0
// (mesmo criterio de updatePremioVisibility). Ex.: Botanico e Park tem; Ipiranga nao tem.
function empHasPremio() {
  for (var i = 0; i < units.length; i++) if ((units[i].folgaVoltaCx || 0) > 0) return true;
  return false;
}
/* ---------- unidades promocionais ----------
   A lista de unidades promocionais e escolhida a dedo pelo comercial na pagina
   /promocionais e guardada por "Identificador" (ex.: BL01-0088). O valor
   promocional vem da coluna "Valor Comercial Minimo" da planilha - assim ele
   acompanha sozinho reajustes de tabela/INCC.
     Valor Associativo/Investidor = Valor Comercial Minimo
     Valor Tabela Direta          = Valor Comercial Minimo + Folga de Tabela */
var PROMO_SET = null;          // Set de chaves; null = ainda nao carregou

/* Chave da unidade na lista de promocionais. O "Identificador" (BL01-0003) se
   repete entre empreendimentos, entao a chave inclui o nome do empreendimento.
   ATENCAO: assets/simuladores.js tem uma copia identica desta funcao - as duas
   precisam gerar exatamente a mesma chave. */
function chavePromo(nomeEmp, identificador) {
  var e = ('' + (nomeEmp || '')).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  return e + '::' + ('' + (identificador || '')).trim().toUpperCase();
}

/* Fail-safe: unidade marcada mas com VCM ausente/incoerente e tratada como
   normal (sem badge, valores cheios) em vez de exibir um valor errado. */
function isPromo(u) {
  if (!PROMO_SET || !u.promoKey || !PROMO_SET.has(u.promoKey)) return false;
  return u.vcm > 0 && u.vcm < u.associativo;
}

/* Le a lista de promocionais. Sem PROMO_CSV_URL configurada, cai no
   modo dev (localStorage), que permite testar o fluxo inteiro em localhost. */
var PROMO_DEV_KEY = 'promo_dev_list';

/* O Apps Script /exec responde todo request com um 302 para
   script.googleusercontent.com/macros/echo, que falha de forma intermitente e
   devolve um HTML de erro 404 em vez do JSON. So e usado hoje para GRAVAR
   (fluxo raro/interno de /promocionais) - a leitura, que roda a cada visita
   ao site, saiu do Apps Script e passou a usar o CSV publicado (ver
   fetchPromocionais abaixo), o mesmo mecanismo ja estavel da planilha
   principal. Aqui tentamos o POST algumas vezes, com pequeno intervalo, e so
   consideramos sucesso quando a resposta e JSON valido. Retorna uma Promise
   que resolve com o objeto ou rejeita. */
function promoFetchJson(url, opts, tentativas) {
  tentativas = tentativas || 3;
  var TIMEOUT_MS = 8000;   // o redirect do Google as vezes trava sem responder
  function uma(n) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
    var o = opts ? Object.assign({}, opts) : {};
    if (ctrl) o.signal = ctrl.signal;
    return fetch(url, o)
      .then(function (r) { return r.text(); })
      .then(function (txt) {
        if (timer) clearTimeout(timer);
        var data;
        try { data = JSON.parse(txt); }
        catch (e) { throw new Error('resposta nao-JSON do Apps Script'); }
        return data;
      })
      .catch(function (err) {
        if (timer) clearTimeout(timer);
        if (n <= 1) throw err;
        return new Promise(function (res) { setTimeout(res, 700); })
          .then(function () { return uma(n - 1); });
      });
  }
  return uma(tentativas);
}

/* Le a aba "Promocionais" publicada como CSV (mesmo fetchSheetCsv + fallback
   de proxies que a planilha principal usa) e devolve no mesmo formato que o
   Apps Script devolvia ({ identificadores, atualizadoEm }), para nao precisar
   mexer em mais nada (isPromo, loadPromocionais, promocionais.html). */
function fetchPromocionais(onOk, onErr) {
  var url = window.PROMO_CSV_URL;
  if (!url) {
    var raw = null;
    try { raw = localStorage.getItem(PROMO_DEV_KEY); } catch (e) { raw = null; }
    var dev = { identificadores: [], atualizadoEm: null };
    if (raw) { try { dev = JSON.parse(raw) || dev; } catch (e2) { /* ignora */ } }
    onOk(dev);
    return;
  }
  fetchSheetCsv(url, function (text) {
    var rows = parseCSV(text) || [];
    var ids = [], atualizadoEm = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var emp = r['Empreendimento'], ident = r['Identificador'];
      if (!emp || !ident) continue;
      ids.push(chavePromo(emp, ident));
      if (r['AtualizadoEm']) atualizadoEm = r['AtualizadoEm'];
    }
    onOk({ identificadores: ids, atualizadoEm: atualizadoEm });
  }, function () { if (onErr) onErr(); });
}

/* Carrega a lista e re-renderiza. So roda em Ribeirao Preto - nos demais
   empreendimentos nem chega a fazer a requisicao. */
function loadPromocionais() {
  if (!showPromoFilter()) return;
  fetchPromocionais(function (data) {
    // as chaves ja vem normalizadas por chavePromo() quando foram gravadas
    PROMO_SET = new Set(data.identificadores.map(function (s) { return ('' + s).trim(); }));
    renderUnits();
  });
}

/* Badge "Promocional": aparece SEMPRE que a unidade for promocional, em qualquer
   estado dos filtros. O valor promocional tambem e sempre exibido (isPromo nao
   olha o filtro de Premio), entao esconder a badge confundiria o corretor - ele
   veria o preco com desconto sem saber que e promocional. O aviso de que nao
   pode ser vendida com Premio fica na tooltip. */
function promoBadgeHtml(u, chip) {
  if (!isPromo(u)) return '';
  return '<span class="tipw" tabindex="0"><span class="' + (chip ? 'pchip promo' : 'u-promo') + '">Promocional' + INFO_SVG + '</span>' +
    '<span class="tip" role="tooltip">Unidades promocionais n&atilde;o podem ser vendidas com Pr&ecirc;mio.</span></span>';
}
/* Selo de status da unidade. Em qualquer empreendimento, unidades com status MIRROR na
   planilha (coluna "Status da unidade") aparecem como "Mirror" no lugar de "Disponivel". */
function isMirror(u) {
  return normKey(u.status) === 'mirror';
}
function statusBadgeHtml(u, chip) {
  var m = isMirror(u);
  return '<span class="' + (chip ? 'pchip st' : 'u-st') + (m ? ' mirror' : '') + '">' + (m ? 'Mirror' : 'Dispon&iacute;vel') + '</span>';
}
function getSolIcon(u) { return unitNascente(u) ? '&#9728;' : '&#9790;'; }
/* Valores monetarios sempre com centavos, exatamente como vem da planilha.
   NUNCA arredondar para inteiro: B.A., Folga de Tabela, Campanha G etc. tem centavos. */
function fmt(v) { return v.toLocaleString('pt-BR', { style:'currency', currency:'BRL', minimumFractionDigits:2, maximumFractionDigits:2 }); }

function parseBR(s) {
  if (!s) return 0;
  s = ('' + s).replace(/"/g, '').trim();
  s = s.replace(/[R$\s]/g, '');
  s = s.replace(/\./g, '').replace(',', '.');
  return parseFloat(s) || 0;
}
function normKey(s) {
  return ('' + (s || '')).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}
function wordsOf(s) {
  return ('' + (s || '')).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter(function (w) { return w.length > 0; });
}
function findCol(row, candidates) {
  var normCandidates = candidates.map(normKey);
  for (var key in row) {
    var keyWords = wordsOf(key), all = true;
    for (var i = 0; i < normCandidates.length; i++)
      if (keyWords.indexOf(normCandidates[i]) === -1) { all = false; break; }
    if (all) return row[key];
  }
  for (var key2 in row) {
    var nk = normKey(key2), all2 = true;
    for (var j = 0; j < normCandidates.length; j++)
      if (nk.indexOf(normCandidates[j]) === -1) { all2 = false; break; }
    if (all2) return row[key2];
  }
  return '';
}
// tenta varios grupos de candidatos (OR); dentro do grupo todas as palavras precisam bater (AND)
function findFirst(row, groups) {
  for (var g = 0; g < groups.length; g++) {
    var v = findCol(row, groups[g]);
    if (v !== '' && v != null) return v;
  }
  return '';
}
function parseTipo(tipoPlanta, final) {
  var t = ('' + (tipoPlanta || '')).toLowerCase();
  var pontaFinais = [2, 3, 6, 7];
  var isPonta = pontaFinais.indexOf(parseInt(final, 10)) >= 0;
  if (t.indexOf('1q') >= 0 || t.indexOf('adapt') >= 0 || t.indexOf('studio') >= 0) return '1q';
  if (t.indexOf('terreo') >= 0 || t.indexOf('jardim') >= 0 || t.indexOf('garden') >= 0)
    return isPonta ? 'terreo-ponta' : 'terreo-meio';
  return isPonta ? '2q-ponta' : '2q-meio';
}
// classificacao por empreendimento (Seleto usa finais + andar; demais usam parseTipo)
function classifyTipo(emp, tipoPlanta, final, andar, bl) {
  if (emp && emp.tipoRule === 'seleto') {
    var ponta = [1, 2, 7, 8].indexOf(final) >= 0;
    if (andar === 0) return ponta ? 'terreo-ponta' : 'terreo-meio';
    return ponta ? '2q-ponta' : '2q-meio';
  }
  if (emp && emp.tipoRule === 'casa-prado') {
    if (andar === 0) return 'garden-ponta';           // andar 0 (qualquer final)
    if (andar >= 17) return 'cobertura';              // andar 17 (qualquer final)
    return ([1, 4].indexOf(final) >= 0) ? 'tipo-meio' : 'tipo-ponta'; // andar 1-16
  }
  if (emp && emp.tipoRule === 'ipiranga') {
    var pontaF = [3, 4, 9, 10];
    if (andar >= 1) {                                 // Tipo (andar 1+)
      return pontaF.indexOf(final) >= 0 ? 'tipo-ponta' : 'tipo-meio';
    }
    // andar 0 = Garden
    if (pontaF.indexOf(final) >= 0) return 'garden-ponta';
    // Garden Meio x Adaptado depende da torre (bloco)
    var torre = blocoNum(bl);
    var adaptado = (torre === 4) ? [1] : [1, 6, 7];
    return adaptado.indexOf(final) >= 0 ? 'garden-meio-adaptado' : 'garden-meio';
  }
  if (emp && emp.tipoRule === 'village-park') {
    // PCD e marcado na planilha (coluna Tipo Planta/Area); sao todos Final 7
    if (/pcd/i.test(tipoPlanta || '')) return 'tipo-ponta-pcd';
    if (andar >= 1) {                                 // Tipo (andar 1+)
      if ([2, 3, 6, 7].indexOf(final) >= 0) return 'tipo-ponta';   // 3QCS Tipo Ponta
      if (final === 8) return 'office-tipo-meio';                  // 2QCS Office Tipo Meio
      return 'tipo-meio';                                          // finais 1,4,5
    }
    // andar 0 = Garden
    if (final === 8) return 'office-garden-meio';                  // 1Q Office Garden Meio
    if ([4, 5].indexOf(final) >= 0) return 'garden-meio';          // 2QCS Garden Meio
    return 'garden-ponta';                                         // finais 2,3,6
  }
  if (emp && emp.tipoRule === 'jardim-botanico') {
    // PCD e marcado na planilha (coluna Tipo Planta/Area) e tem prioridade
    if (/pcd/i.test(tipoPlanta || '')) return 'tipo-meio-pcd';
    var pontaB = [2, 3, 6, 7];
    var torreB = blocoNum(bl);
    if (andar === 0) {                                // Garden
      if (pontaB.indexOf(final) >= 0) return 'garden-ponta';   // 2,3,6,7
      if (final === 8) return 'office-garden-meio';            // 1Q Office Garden Meio
      return 'garden-meio';                                    // T1/T2 f5; T3 f4,f5
    }
    // andar >= 1 (Tipo)
    if (pontaB.indexOf(final) >= 0) return 'tipo-ponta';       // 2,3,6,7
    if (torreB === 3) {
      if (final === 8) return 'office-tipo-meio';              // T3 f8
      return 'tipo-meio';                                      // T3 f1,f4,f5
    }
    // Torres 1 e 2
    if (final === 4 || final === 8) return 'office-tipo-meio'; // T1/T2 f4,f8
    return 'tipo-meio';                                        // T1/T2 f1,f5
  }
  if (emp && emp.tipoRule === 'village-gaia') {
    var pontaG = [2, 3, 6, 7];
    if (andar === 0) {                                // Garden
      return pontaG.indexOf(final) >= 0 ? 'garden-ponta' : 'garden-meio';
    }
    // andar >= 1 (Tipo)
    if (pontaG.indexOf(final) >= 0) return 'tipo-ponta';           // 2QCS Tipo Ponta
    if (final === 8) return (andar <= 5) ? 'office-tipo-meio' : 'tipo-meio'; // Office 1-5, Tipo Meio 6+
    return 'tipo-meio';                                            // finais 1,4,5
  }
  if (emp && emp.tipoRule === 'conquista-macauba') {   // Horizonte e Macauba: vale o texto do Salesforce
    var tp = ('' + (tipoPlanta || '')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/pcd|pne/.test(tp)) return 'pcd';
    var pontaC = (emp.blocosDe8 || []).indexOf(blocoNum(bl)) >= 0 ? [2, 3, 6, 7] : [3, 4, 9, 10];
    var lado = pontaC.indexOf(final) >= 0 ? 'ponta' : 'meio';
    if (tp.indexOf('terreo') < 0) return 'tipo-' + lado;
    return (/c\/\s*ap/.test(tp) ? 'garden-' : 'terreo-') + lado;
  }
  return parseTipo(tipoPlanta, final);
}
function tipoLabelFor(emp, tipo) {
  if (emp && emp.tipos) {
    for (var i = 0; i < emp.tipos.length; i++)
      if (emp.tipos[i].key === tipo) return emp.tipos[i].label;
  }
  return TIPO_LABEL[tipo] || tipo;
}

/* ---------- CSV ---------- */
function parseCSV(text) {
  var lines = text.replace(/\r/g, '').trim().split('\n');
  if (lines.length < 2) return null;
  function splitLine(line) {
    var result = [], inQ = false, cur = '';
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') { inQ = !inQ; }
      else if (ch === ',' && !inQ) { result.push(cur.trim()); cur = ''; }
      else { cur += ch; }
    }
    result.push(cur.trim());
    return result;
  }
  var header = splitLine(lines[0]).map(function (h) { return h.replace(/"/g, '').trim(); });
  var rows = [];
  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var cols = splitLine(lines[i]);
    var row = {};
    for (var j = 0; j < header.length; j++) row[header[j]] = (cols[j] || '').replace(/"/g, '').trim();
    rows.push(row);
  }
  return rows;
}

/* Converte linhas -> unidades, filtrando pelo empreendimento.
   opts.todosStatus === true: nao descarta linha por status (ex.: maquete 3D mostra Reservada).
   Toda unidade devolvida traz u.status = texto cru da coluna "Status da unidade". */
function rowsToUnits(rows, empSheetName, opts) {
  var result = [];
  // nomes aceitos: o do empreendimento + eventuais nomes agregados (sheetNamesExtra)
  var wantNorms = [normKey(empSheetName)];
  var cur = window.CURRENT_EMP;
  if (cur && cur.sheetNamesExtra && normKey(cur.sheetName) === normKey(empSheetName)) {
    for (var e = 0; e < cur.sheetNamesExtra.length; e++) wantNorms.push(normKey(cur.sheetNamesExtra[e]));
  }
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];

    // filtro por empreendimento (aceita nomes agregados)
    var empVal = findCol(r, wordsOf(window.EMP_COLUMN));
    if (!empVal) empVal = findCol(r, ['nome', 'empreendimento']);
    if (wantNorms.indexOf(normKey(empVal)) < 0) continue;
    var isExtra = normKey(empVal) !== normKey(empSheetName); // veio de um nome agregado

    // so entram as unidades Disponivel ou Mirror; Reservada e Reservada aguardando
    // revisao de proposta (e qualquer outro status) ficam de fora do site,
    // exceto quando opts.todosStatus esta ligado (ex: maquete 3D), que pula o filtro
    var statusRaw = findFirst(r, [['status', 'unidade'], ['status']]);
    var statusU = normKey(statusRaw);
    if (!(opts && opts.todosStatus) && statusU !== 'disponivel' && statusU !== 'mirror') continue;

    var produto = findFirst(r, [['produto'], ['direcional']]);
    var apMatch = produto ? produto.match(/BL\d+-(\d+)/) : null;

    // unidades ocultas pelo config (unidadesOcultas), ex.: valor em revisao no Salesforce
    if (cur && cur.unidadesOcultas && cur.unidadesOcultas.length) {
      var codM = (findFirst(r, [['identificador']]) + ' ' + produto).match(/BL\d+-\d+/);
      if (codM && cur.unidadesOcultas.indexOf(codM[0]) >= 0) continue;
    }

    var final = parseInt(findFirst(r, [['final'], ['unidade']]) || '0', 10);
    var andar = parseInt(findFirst(r, [['andar']]) || '0', 10);
    var bl    = findFirst(r, [['bloco'], ['etapa'], ['torre']]) || 'BL-01';
    // sobrescreve o bloco das unidades agregadas (informado manualmente no config, por final+andar)
    if (isExtra && cur && cur.blocoOverrides) {
      for (var bo = 0; bo < cur.blocoOverrides.length; bo++) {
        var ov = cur.blocoOverrides[bo];
        if (ov.final === final && ov.andar === andar) { bl = ov.bl; break; }
      }
    }
    var tipoPlanta = findFirst(r, [['tipo', 'planta'], ['tipo'], ['planta']]) || '';

    // vagas de garagem nao entram na listagem de unidades
    if (tipoPlanta.toLowerCase().indexOf('vaga') >= 0) continue;

    // empreendimentos com venda restrita a algumas torres (ex.: Ipiranga vendendo so T1/T3)
    if (window.CURRENT_EMP && window.CURRENT_EMP.torresVisiveis &&
        window.CURRENT_EMP.torresVisiveis.indexOf(blocoNum(bl)) === -1) continue;

    var valorFinal   = parseBR(findFirst(r, [['valor', 'final', 'com', 'kit'], ['valor', 'final', 'kit'], ['valor', 'final']]));
    var ba           = parseBR(findFirst(r, [['ba', 'unidade'], ['b', 'a', 'da', 'unidade'], ['ba'], ['b', 'a']]));
    var folgaCampG   = parseBR(findFirst(r, [['folga', 'campanha', 'g'], ['folga', 'campanha']]));
    var folgaTabela  = parseBR(findFirst(r, [['folga', 'de', 'tabela'], ['folga', 'tabela']]));
    var folgaVoltaCx = parseBR(findFirst(r, [['folga', 'volta', 'caixa'], ['folga', 'volta']]));
    // Valor Comercial Minimo e Identificador: usados pelas unidades promocionais (Ribeirao Preto).
    // O matcher casa "Valor Comercial Minimo" e nao "VCM considerando Desconto Campanha".
    var isRibeiraoPreto = !!(window.CURRENT_EMP && window.CURRENT_EMP._cityId === 'ribeirao-preto');
    var vcm = 0, identificador = '';
    var codigo = findFirst(r, [['identificador']]);   // codigo completo em todas as cidades (tela dividida e PDF)
    if (isRibeiraoPreto) {
      vcm           = parseBR(findFirst(r, [['valor', 'comercial', 'minimo']]));
      identificador = findFirst(r, [['identificador']]);
    }

    // Valor Tabela Direta = Valor Final Com Kit - B.A. da Unidade - Folga Campanha "G"
    var tabelaDireta = valorFinal - ba - folgaCampG;
    // Valor Associativo/Investidor = Tabela Direta - Folga de Tabela
    var associativo  = tabelaDireta - folgaTabela;

    if (tabelaDireta <= 0) continue;

    var apNum, apStr;
    if (apMatch) { apNum = parseInt(apMatch[1], 10); apStr = apMatch[1]; }
    else { apNum = i; apStr = String(i); }

    var tipo = classifyTipo(window.CURRENT_EMP, tipoPlanta, final, andar, bl);
    var avaliacao = parseBR(findFirst(r, [
      ['valor', 'de', 'avaliacao', 'bancaria'],
      ['valor', 'avaliacao', 'bancaria'],
      ['avaliacao', 'bancaria'],
      ['avaliacao']
    ]));
    // Area privativa direto da planilha ("Area privativa total"), arredondada para inteiro
    var areaPriv = Math.round(parseBR(findFirst(r, [['area', 'privativa', 'total'], ['area', 'privativa']])));
    // Quantidade de vagas: null quando a coluna nao existe na planilha (nao exibe nem filtra)
    var vagasRaw = findFirst(r, [['quantidade', 'de', 'vagas'], ['quantidade', 'vagas'], ['qtd', 'vagas'], ['numero', 'vagas']]);
    var vagas = (vagasRaw === '' || vagasRaw == null) ? null : Math.round(parseBR(vagasRaw));

    result.push({
      ap: apStr, num: apNum, codigo: codigo, bl: bl, f: final, andar: andar,
      status: statusRaw || '',
      tipo: tipo, tipoLabel: tipoLabelFor(window.CURRENT_EMP, tipo),
      area: areaPriv > 0 ? areaPriv : (AREA_MAP[tipo] || 48),
      tabelaDireta: tabelaDireta, associativo: associativo,
      folgaTabela: folgaTabela, folgaVoltaCx: folgaVoltaCx,
      vcm: vcm, identificador: identificador,
      promoKey: isRibeiraoPreto ? chavePromo(empSheetName, identificador) : '',
      avaliacao: avaliacao, vagas: vagas,
      valorFinal: valorFinal, ba: ba, folgaCampG: folgaCampG
    });
  }
  return result;
}

/* ---------- filtros de UI (dropdowns em linha) ---------- */
function ddSelect(groupSelector, valId, btn) {
  var opts = document.querySelectorAll(groupSelector);
  for (var i = 0; i < opts.length; i++) opts[i].classList.remove('on');
  btn.classList.add('on');
  var val = document.getElementById(valId);
  if (val) val.textContent = btn.querySelector('span').textContent;
  var fdd = btn.closest('.fdd');
  if (fdd) fdd.classList.remove('open');
}
function setFilter(f, btn) {
  activeFilter = f;
  ddSelect('[id^="tipo-opt-"]', 'tipo-val', btn);
  renderUnits();
}
function setSol(sol, btn) {
  activeSol = sol;
  ddSelect('[id^="sol-opt-"]', 'sol-val', btn);
  renderUnits();
}
function setTorre(torre, btn) {
  activeTorre = torre;
  ddSelect('[id^="torre-opt-"]', 'torre-val', btn);
  renderUnits();
}
function setAndar(a, btn) {
  activeAndar = a;
  ddSelect('[id^="andar-opt-"]', 'andar-val', btn);
  renderUnits();
}
function clearAndar() {
  var opt = document.getElementById('andar-opt-todos');
  if (opt) setAndar('todos', opt);
}
function andarNome(a) { return +a === 0 ? 'T\u00e9rreo' : a + '\u00ba andar'; }
/* opcoes do filtro Andar saem dos andares que existem nas unidades carregadas */
var _andaresKey = '';
function updateAndarOptions() {
  var box = document.getElementById('andar-opts');
  if (!box) return;
  var seen = {}, list = [];
  for (var i = 0; i < units.length; i++) {
    var a = units[i].andar;
    if (typeof a === 'number' && isFinite(a) && !seen[a]) { seen[a] = 1; list.push(a); }
  }
  list.sort(function (x, y) { return x - y; });
  var key = list.join(',');
  if (key === _andaresKey) return;
  _andaresKey = key;
  if (activeAndar !== 'todos' && !seen[+activeAndar]) {
    activeAndar = 'todos';
    var v = document.getElementById('andar-val');
    if (v) v.textContent = 'Todos';
  }
  var check = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  function opt(k, label) {
    return '<button type="button" class="fdd-opt' + (activeAndar === k ? ' on' : '') + '" id="andar-opt-' + k + '" onclick="setAndar(\'' + k + '\',this)"><span>' + label + '</span>' + check + '</button>';
  }
  box.innerHTML = opt('todos', 'Todos') + list.map(function (a) { return opt(String(a), andarNome(a)); }).join('');
  var row = document.getElementById('andar-row');
  if (row) row.style.display = list.length > 1 ? '' : 'none';
}
function setVaga(v, btn) {
  activeVaga = v;
  ddSelect('[id^="vaga-opt-"]', 'vaga-val', btn);
  renderUnits();
}
function setStatus(v, btn) {
  activeStatus = v;
  ddSelect('[id^="status-opt-"]', 'status-val', btn);
  renderUnits();
}
function setPremio(p, btn) {
  activePremio = p;
  ddSelect('[id^="premio-opt-"]', 'premio-val', btn);
  renderUnits();
}
function setSortOpt(v, btn) {
  var sortEl = document.getElementById('sort');
  if (sortEl) sortEl.value = v;
  ddSelect('[id^="sort-opt-"]', 'sort-val', btn);
  renderUnits();
}
// Filtro Promocional: em empreendimentos com Premio, forca o filtro Premio para
// "Sem Premio" (as promocionais so aparecem nesse estado), depois filtra a lista.
function setPromo(p, btn) {
  activePromo = p;
  ddSelect('[id^="promo-opt-"]', 'promo-val', btn);
  if (p === 'promo' && empHasPremio() && activePremio !== 'sem') {
    var semBtn = document.getElementById('premio-opt-sem');
    if (semBtn) { setPremio('sem', semBtn); return; }  // setPremio ja chama renderUnits()
  }
  renderUnits();
}
function clearTipo() {
  var opt = document.getElementById('tipo-opt-todos');
  if (opt) setFilter('todos', opt);
}
function clearSol() {
  var opt = document.getElementById('sol-opt-todos');
  if (opt) setSol('todos', opt);
}
function clearPremio() {
  var opt = document.getElementById('premio-opt-com');
  if (opt) setPremio('com', opt);
}
function clearTorre() {
  var opt = document.getElementById('torre-opt-todos');
  if (opt) setTorre('todos', opt);
}
function clearVaga() {
  var opt = document.getElementById('vaga-opt-todos');
  if (opt) setVaga('todos', opt);
}
function clearStatus() {
  var opt = document.getElementById('status-opt-todos');
  if (opt) setStatus('todos', opt);
}
function clearPromo() {
  var opt = document.getElementById('promo-opt-todos');
  if (opt) setPromo('todos', opt);
}

/* Mostra o dropdown de Premio apenas se ao menos uma unidade tiver
   "Folga Volta ao Caixa" > 0. Reavaliado a cada atualizacao da planilha. */
function updatePremioVisibility() {
  var row = document.getElementById('premio-row');
  if (!row) return;
  var hasPremio = false;
  for (var i = 0; i < units.length; i++) {
    if ((units[i].folgaVoltaCx || 0) > 0) { hasPremio = true; break; }
  }
  row.style.display = hasPremio ? '' : 'none';
  if (!hasPremio) clearPremio();       // filtro oculto: garante o padrao "Com Premio"
}

/* Mostra o dropdown de Vaga apenas se a planilha trouxe a coluna
   "Quantidade de vagas" para as unidades carregadas. */
function updateVagaVisibility() {
  var row = document.getElementById('vaga-row');
  if (!row) return;
  var hasVagas = false;
  for (var i = 0; i < units.length; i++) {
    if (units[i].vagas != null) { hasVagas = true; break; }
  }
  row.style.display = hasVagas ? '' : 'none';
  if (!hasVagas) clearVaga();          // filtro oculto: garante o padrao "Todas"
}

/* "Sem Premio" subtrai a Folga Volta ao Caixa dos valores exibidos */
function premioAdj(u)      { return activePremio === 'sem' ? (u.folgaVoltaCx || 0) : 0; }
/* Unidade promocional exibe o Valor Comercial Minimo no lugar do Associativo, e
   VCM + Folga de Tabela no lugar da Tabela Direta. Valor absoluto: nao sofre o
   ajuste de Premio (promocional e Premio nao se combinam). */
function tabelaDiretaOf(u) { return isPromo(u) ? (u.vcm + u.folgaTabela) : (u.tabelaDireta - premioAdj(u)); }
function associativoOf(u)  { return isPromo(u) ? u.vcm                   : (u.associativo - premioAdj(u)); }

/* ---------- render ---------- */
/* unidades que passam pelos filtros ativos, na ordenacao escolhida.
   Usada pela listagem e pelo PDF, para o download sair igual ao que esta na tela. */
function unidadesFiltradas(sortVal) {
  var list = [];
  for (var i = 0; i < units.length; i++) {
    var u = units[i];
    if (activeFilter !== 'todos' && activeFilter !== u.tipo) continue;
    if (activeSol !== 'todos') {
      var nasc = unitNascente(u);
      if (activeSol === 'nascente' && !nasc) continue;
      if (activeSol === 'poente' && nasc) continue;
    }
    if (activeTorre !== 'todos') {
      if (activeTorre !== String(blocoNum(u.bl))) continue;
    }
    if (activeAndar !== 'todos' && String(u.andar) !== activeAndar) continue;
    if (activeVaga !== 'todos') {
      if (u.vagas == null) continue;                       // sem dado na planilha
      if (activeVaga === 'com' && u.vagas <= 0) continue;
      if (activeVaga === 'sem' && u.vagas > 0) continue;
    }
    if (activePromo === 'promo' && !isPromo(u)) continue;
    if (activeStatus === 'mirror' && !isMirror(u)) continue;
    if (activeStatus === 'disponivel' && isMirror(u)) continue;
    list.push(u);
  }

  list.sort(function (a, b) {
    if (sortVal === 'num-asc') {
      var tA = blocoNum(a.bl), tB = blocoNum(b.bl);   // ordena pela torre (numerico), nao pelo texto do bloco
      if (tA !== tB) return tA - tB;
      if (a.andar !== b.andar) return a.andar - b.andar;
      return a.f - b.f;
    }
    if (sortVal === 'venda-asc')  return tabelaDiretaOf(a) - tabelaDiretaOf(b);
    if (sortVal === 'venda-desc') return tabelaDiretaOf(b) - tabelaDiretaOf(a);
    return 0;
  });

  return list;
}

function renderUnits() {
  var grid = document.getElementById('units-grid');
  if (!grid) return;
  var sortEl = document.getElementById('sort');
  var sortVal = sortEl ? sortEl.value : 'num-asc';

  updateAndarOptions();
  var list = unidadesFiltradas(sortVal);
  if (typeof window.onUnitsRendered === 'function') setTimeout(window.onUnitsRendered, 0);

  var cnt = document.getElementById('count-label');
  if (cnt) cnt.textContent = list.length;
  var cntM = document.getElementById('count-label-m');
  if (cntM) cntM.textContent = list.length;
  var segCnt = document.getElementById('seg-count');
  if (segCnt) { segCnt.textContent = units.length || ''; segCnt.style.display = units.length ? '' : 'none'; }

  var phone = isPhoneView() && !!window.CURRENT_EMP;
  var hideSol = !!(window.CURRENT_EMP && window.CURRENT_EMP.hideSol);
  grid.className = (phone || viewMode !== 'cards' ? 'ulist' : 'ugrid') + (hideSol ? ' no-sol' : '');
  window.CURRENT_UNITS_LIST = list;

  if (!list.length) {
    grid.innerHTML = units.length
      ? '<div class="uempty lg"><strong>Nenhuma unidade para esses filtros</strong><span>Troque os filtros ou limpe as sele&ccedil;&otilde;es.</span></div>'
      : '<div class="uload">Carregando unidades&hellip;</div>';
    return;
  }

  var lado = viewMode === 'lado' && window.unitLadoHtml;   // tela dividida (assets/tela-dividida.js)
  var buildUnit = phone ? unitMobileHtml : lado ? lado : (viewMode === 'list' ? unitRowHtml : unitCardHtml);
  var html = '';
  for (var j = 0; j < list.length; j++) html += buildUnit(list[j], j);
  grid.innerHTML = html;
  /* destaca a unidade vinda do Match (cada unidade e um filho do grid) */
  if (UNIDADE_ALVO && grid.children.length === list.length) {
    for (var a = 0; a < list.length; a++) if (ehUnidadeAlvo(list[a])) grid.children[a].classList.add('u-alvo');
  }
}

/* toda unidade abre o popup de detalhes (planta + valores). Em Ribeirao Preto
   ele tambem traz a composicao do valor e os atalhos para os simuladores. */
function unitClickAttr(idx) {
  return ' role="button" tabindex="0" onclick="abrirUnidadeModal(' + idx + ')"' +
    ' onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();abrirUnidadeModal(' + idx + ')}"';
}

var SOL_SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>';
var SOL_MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></svg>';
var CHEV_R_SVG = '<svg class="u-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
var VAGA_V2_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5z"></path><circle cx="8" cy="17" r="2"></circle><circle cx="16" cy="17" r="2"></circle></svg>';

function solChipHtml(u) {
  var nasc = unitNascente(u);
  return '<span class="sol ' + (nasc ? 'nasc' : 'poen') + '">' + (nasc ? SOL_SUN_SVG : SOL_MOON_SVG) + (nasc ? 'Nascente' : 'Poente') + '</span>';
}
function vagaTagHtml(u, chip) {
  if (!showVagasQtd() || u.vagas == null) return '';
  var lbl = u.vagas === 1 ? '1 vaga' : (u.vagas > 0 ? u.vagas + ' vagas' : 'Sem vaga');
  return '<span class="' + (chip ? 'pchip vaga' : 'u-vaga') + (u.vagas > 0 ? '' : ' none') + '">' + VAGA_V2_SVG + lbl + '</span>';
}
function avaliacaoTxt(u) { return (u.avaliacao && u.avaliacao > 0) ? fmt(u.avaliacao) : '&mdash;'; }

/* dados comuns exibidos na lista, nos cards e no popup */
function unitDisplayData(u) {
  var hideSol = window.CURRENT_EMP && window.CURRENT_EMP.hideSol;
  var andarLabel = u.andar === 0 ? 'T&eacute;rreo' : u.andar + '&ordm; andar';
  var vTabela = tabelaDiretaOf(u), vAssoc = associativoOf(u);
  return {
    hideSol: hideSol, andarLabel: andarLabel, sol: getSol(u),
    vagasBadge: vagaTagHtml(u), promoBadge: promoBadgeHtml(u),
    bloco: (u.identificador || u.bl),
    locLabel: andarLabel + ' &middot; Final ' + u.f,
    apLabel: (u.identificador || u.bl) + ' &middot; ' + andarLabel + ' &middot; Final ' + u.f,
    // desconto real entre o exibido em Tabela Direta e Associativo/Promocional
    vTabela: vTabela, vAssoc: vAssoc, desconto: vTabela - vAssoc
  };
}

/* ---------- visualizacao mobile (experiencia de app) ----------
   Abaixo de 768px a lista vira um card compacto: Associativo/Investidor em
   destaque (pedido do time comercial), Tabela Direta e Avaliacao como apoio,
   e o toque abre o popup (bottom sheet) com todos os valores. */
function isPhoneView() {
  return window.matchMedia && window.matchMedia('(max-width:767px)').matches;
}

// O texto "(Desconto de ...)" confunde o time de vendas em Ribeirao Preto: so aparece nos demais
function showDescontoAssoc() {
  var emp = window.CURRENT_EMP;
  return !(emp && emp._cityId === 'ribeirao-preto');
}
function descontoTxt(d) {
  return (showDescontoAssoc() && d.desconto > 0) ? 'Desconto de ' + fmt(d.desconto) : '';
}
function assocBoxHtml(d) {
  var desc = descontoTxt(d);
  return '<span class="u-assoc"><span class="u-k">Associativo / Investidor</span>' +
    '<span class="u-assoc-v">' + fmt(d.vAssoc) + '</span>' +
    (desc ? '<span class="u-desc">' + desc + '</span>' : '') + '</span>';
}
function unitIdHtml(u, d) {
  return '<span class="u-id"><span class="u-tags">' + statusBadgeHtml(u) + d.promoBadge + d.vagasBadge + '</span>' +
    '<span class="u-code">' + d.apLabel + '</span>' +
    '<span class="u-tipo">' + u.tipoLabel + '</span></span>';
}

function unitMobileHtml(u, idx) {
  var d = unitDisplayData(u);
  var html = '<div class="urow lg"' + unitClickAttr(idx) + '>';
  html += '<span class="m-top">' + unitIdHtml(u, d) + CHEV_R_SVG + '</span>';
  html += assocBoxHtml(d);
  html += '<span class="m-vals">' +
    '<span class="u-cell"><span class="u-k">Tabela direta</span><span class="u-v">' + fmt(d.vTabela) + '</span></span>' +
    '<span class="u-cell"><span class="u-k">Avalia&ccedil;&atilde;o</span><span class="u-v soft">' + avaliacaoTxt(u) + '</span></span>' +
    '</span>';
  html += '<span class="m-meta"><span class="m-area">' + u.area + ' m&sup2;</span>' + (d.hideSol ? '' : solChipHtml(u)) + '</span>';
  html += '</div>';
  return html;
}

function unitCardHtml(u, idx) {
  var d = unitDisplayData(u);
  var html = '<div class="ucard lg"' + unitClickAttr(idx) + '>';
  html += '<span class="ucard-top">' + unitIdHtml(u, d) + CHEV_R_SVG + '</span>';
  html += assocBoxHtml(d);
  html += '<span class="ucard-vals">' +
    '<span class="u-cell"><span class="u-k">Tabela direta</span><span class="u-v big">' + fmt(d.vTabela) + '</span></span>' +
    '<span class="u-cell"><span class="u-k">Avalia&ccedil;&atilde;o</span><span class="u-v soft">' + avaliacaoTxt(u) + '</span></span>' +
    '<span class="u-cell"><span class="u-k">&Aacute;rea privativa</span><span class="u-v">' + u.area + ' m&sup2;</span></span>' +
    (d.hideSol ? '' : '<span class="u-cell"><span class="u-k">Sol</span>' + solChipHtml(u) + '</span>') +
    '</span>';
  html += '</div>';
  return html;
}

function unitRowHtml(u, idx) {
  var d = unitDisplayData(u);
  var html = '<div class="urow lg"' + unitClickAttr(idx) + '>';
  html += unitIdHtml(u, d);
  html += '<span class="u-cell"><span class="u-k">&Aacute;rea privativa</span><span class="u-v">' + u.area + ' m&sup2;</span></span>';
  if (!d.hideSol) html += '<span class="u-cell"><span class="u-k">Sol</span>' + solChipHtml(u) + '</span>';
  html += '<span class="u-cell"><span class="u-k">Tabela direta</span><span class="u-v big">' + fmt(d.vTabela) + '</span></span>';
  html += '<span class="u-cell"><span class="u-k">Avalia&ccedil;&atilde;o</span><span class="u-v soft">' + avaliacaoTxt(u) + '</span></span>';
  html += assocBoxHtml(d);
  html += CHEV_R_SVG;
  html += '</div>';
  return html;
}

function setView(mode, btn) {
  viewMode = mode;
  document.querySelectorAll('.view-btn').forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  btn.classList.add('on');
  btn.setAttribute('aria-pressed', 'true');
  renderUnits();
}

/* ---------- export PDF (unidades disponiveis com os filtros ativos) ---------- */
var PDF_LOGO = null;
(function carregaLogoPdf() {
  var img = new Image();
  img.onload = function () {
    try {
      var cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, 0, 0);
      PDF_LOGO = { data: cv.toDataURL('image/jpeg', 0.92), w: img.naturalWidth, h: img.naturalHeight };
    } catch (e) { PDF_LOGO = null; }
  };
  img.src = 'assets/img/logo-direcional.jpg';
})();

/* comValores = false omite todas as colunas de preco (tabela para divulgacao) */
function exportarUnidadesPdf(comValores) {
  comValores = comValores !== false;
  var emp = window.CURRENT_EMP;
  if (!emp) return;
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('A biblioteca de PDF ainda esta carregando. Tente novamente em alguns segundos.');
    return;
  }
  if (!units.length) {
    alert('Nenhuma unidade disponivel para exportar.');
    return;
  }

  var hideSol = !!emp.hideSol;
  var sortEl = document.getElementById('sort');
  var list = unidadesFiltradas(sortEl ? sortEl.value : 'num-asc');
  if (!list.length) {
    alert('Nenhuma unidade para os filtros selecionados.');
    return;
  }

  var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  var W = doc.internal.pageSize.getWidth(), M = 12, y = 12;

  if (PDF_LOGO) {
    var lw = 30, lh = lw * PDF_LOGO.h / PDF_LOGO.w;
    doc.addImage(PDF_LOGO.data, 'JPEG', (W - lw) / 2, y, lw, lh);
    y += lh + 5;
  } else { y += 4; }

  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(58, 64, 67);
  doc.text('Unidades Disponiveis', W / 2, y, { align: 'center' }); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(114, 122, 125);
  doc.text(emp.nome, W / 2, y, { align: 'center' }); y += 7;

  var head = ['Tipologia', 'Unidade', 'Area Privativa'];
  if (!hideSol) head.push('Sol');
  if (comValores) head.push('Valor Tabela Direta', 'Valor de Avaliacao', 'Valor Associativo/Investidor');

  var body = list.map(function (u) {
    var d = unitDisplayData(u);
    var andarTxt = u.andar === 0 ? 'Terreo' : u.andar + 'o andar';
    var unidadeTxt = (u.identificador || u.bl) + ' - ' + andarTxt + ' - Final ' + u.f;
    var row = [u.tipoLabel, unidadeTxt, u.area + ' m2'];
    if (!hideSol) row.push(d.sol);
    if (comValores) row.push(fmt(d.vTabela), (u.avaliacao && u.avaliacao > 0) ? fmt(u.avaliacao) : '-', fmt(d.vAssoc));
    return row;
  });

  var moneyCols = !comValores ? [] : (hideSol ? [3, 4, 5] : [4, 5, 6]);
  var columnStyles = { 2: { halign: 'right' } };
  moneyCols.forEach(function (i) { columnStyles[i] = { halign: 'right' }; });

  doc.autoTable({
    startY: y, margin: { left: M, right: M }, head: [head], body: body, theme: 'grid',
    headStyles: { fillColor: [228, 3, 43], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [58, 64, 67], lineColor: [231, 233, 234] },
    alternateRowStyles: { fillColor: [250, 251, 251] },
    columnStyles: columnStyles
  });

  var total = doc.internal.getNumberOfPages();
  var pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };
  var hoje = new Date();
  var dataStr = pad2(hoje.getDate()) + '/' + pad2(hoje.getMonth() + 1) + '/' + hoje.getFullYear();
  for (var p = 1; p <= total; p++) {
    doc.setPage(p);
    var H = doc.internal.pageSize.getHeight();
    doc.setDrawColor(231, 233, 234); doc.line(M, H - 12, W - M, H - 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(114, 122, 125);
    doc.text(comValores ? 'Valores sujeitos a confirmacao e disponibilidade.' : 'Unidades sujeitas a confirmacao de disponibilidade.', M, H - 7);
    doc.text('Gerado em ' + dataStr + '  -  Pagina ' + p + ' de ' + total, W - M, H - 7, { align: 'right' });
  }

  var slug = (emp.id || emp.nome).toString().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase();
  doc.save('unidades-disponiveis-' + slug + (comValores ? '' : '-sem-valores') + '.pdf');
}

/* ---------- export Excel (mesmas unidades e colunas do PDF) ----------
   A SheetJS so e baixada no primeiro clique, para nao pesar a pagina. */
var XLSX_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
var xlsxCarregando = null;
function carregaXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (xlsxCarregando) return xlsxCarregando;
  xlsxCarregando = new Promise(function (ok, falha) {
    var s = document.createElement('script');
    s.src = XLSX_SRC;
    s.onload = function () { window.XLSX ? ok(window.XLSX) : falha(); };
    s.onerror = function () { xlsxCarregando = null; falha(); };
    document.head.appendChild(s);
  });
  return xlsxCarregando;
}

function exportarUnidadesExcel(comValores) {
  comValores = comValores !== false;
  var emp = window.CURRENT_EMP;
  if (!emp) return;
  if (!units.length) {
    alert('Nenhuma unidade disponivel para exportar.');
    return;
  }
  var sortEl = document.getElementById('sort');
  var list = unidadesFiltradas(sortEl ? sortEl.value : 'num-asc');
  if (!list.length) {
    alert('Nenhuma unidade para os filtros selecionados.');
    return;
  }

  carregaXlsx().then(function (XLSX) {
    var hideSol = !!emp.hideSol;
    var head = ['Tipologia', 'Bloco', 'Andar', 'Final', 'Área Privativa (m²)'];
    if (!hideSol) head.push('Sol');
    if (comValores) head.push('Valor Tabela Direta', 'Valor de Avaliação', 'Valor Associativo/Investidor');

    var rows = list.map(function (u) {
      var d = unitDisplayData(u);
      var row = [u.tipoLabel, u.identificador || u.bl, u.andar === 0 ? 'Térreo' : u.andar + 'º andar', u.f, u.area];
      if (!hideSol) row.push(d.sol);
      if (comValores) row.push(d.vTabela, (u.avaliacao && u.avaliacao > 0) ? u.avaliacao : null, d.vAssoc);
      return row;
    });

    var ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
    // colunas de valor como numero com mascara de real (somam e ordenam no Excel)
    if (comValores) {
      var c0 = head.length - 3;
      for (var r = 1; r <= rows.length; r++) {
        for (var c = c0; c < head.length; c++) {
          var cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
          if (cell && cell.t === 'n') cell.z = '"R$" #,##0.00';
        }
      }
    }
    ws['!cols'] = head.map(function (h, i) {
      var w = h.length;
      rows.forEach(function (row) { var v = row[i]; if (v != null) w = Math.max(w, String(v).length); });
      return { wch: Math.min(w + 3, 40) };
    });
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Unidades');
    var slug = (emp.id || emp.nome).toString().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase();
    XLSX.writeFile(wb, 'unidades-disponiveis-' + slug + (comValores ? '' : '-sem-valores') + '.xlsx');
  }).catch(function () {
    alert('Nao foi possivel carregar o gerador de Excel. Verifique a conexao e tente novamente.');
  });
}

/* ---------- tabs + zoom ---------- */
function switchTab(id, btn) {
  var secs = document.querySelectorAll('.sec');
  for (var i = 0; i < secs.length; i++) secs[i].classList.remove('on');
  var tabs = document.querySelectorAll('.seg');
  for (var k = 0; k < tabs.length; k++) { tabs[k].classList.remove('on'); tabs[k].removeAttribute('aria-current'); }
  var sec = document.getElementById('tab-' + id);
  if (sec) sec.classList.add('on');
  var seg = btn && btn.classList && btn.classList.contains('seg') ? btn : document.querySelector('.seg[data-tab="' + id + '"]');
  if (seg) { seg.classList.add('on'); seg.setAttribute('aria-current', 'page'); }
  if (typeof window.onTabChange === 'function') window.onTabChange(id);
}
function initZoom() {
  var zoomables = document.querySelectorAll('.zoom-box');
  for (var i = 0; i < zoomables.length; i++) (function (box) {
    var img = box.querySelector('.zoom-img');
    if (!img) return;
    box.addEventListener('mousemove', function (e) {
      var rect = box.getBoundingClientRect();
      var xPct = ((e.clientX - rect.left) / rect.width) * 100;
      var yPct = ((e.clientY - rect.top) / rect.height) * 100;
      img.style.transformOrigin = xPct + '% ' + yPct + '%';
    });
  })(zoomables[i]);
}

/* ---------- fetch de CSV publicado ----------
   Tenta a URL direta e, se falhar (CORS/erro), dois proxies publicos.
   Compartilhado entre a pagina de empreendimento, /promocionais e a leitura
   da aba "Promocionais". Sem o parametro csvUrl, usa SHEET_CSV_URL (uso
   historico da funcao, antes dela aceitar URL). */
function fetchSheetCsv(csvUrl, onText, onErr) {
  if (typeof csvUrl === 'function') { onErr = onText; onText = csvUrl; csvUrl = window.SHEET_CSV_URL; }
  var CSV_URL = csvUrl;
  function tryUrl(url, nextFn) {
    fetch(url)
      .then(function (r) { if (!r.ok) { nextFn(); return; } return r.text(); })
      .then(function (text) {
        if (text === undefined) return;
        if (!text || text.trim().charAt(0) === '<') { nextFn(); return; }
        onText(text);
      })
      .catch(function () { nextFn(); });
  }
  tryUrl(CSV_URL, function () {
    tryUrl('https://corsproxy.io/?' + encodeURIComponent(CSV_URL), function () {
      tryUrl('https://api.allorigins.win/raw?url=' + encodeURIComponent(CSV_URL), function () {
        onErr('Não foi possível acessar a planilha após 3 tentativas.');
      });
    });
  });
}

/* Carrega a planilha e renderiza as unidades. Roda sozinha ao abrir a pagina;
   se falhar, mostra o erro no lugar da lista, com link para tentar de novo. */
function doUpdate() {
  var emp = window.CURRENT_EMP;
  var finished = false;
  function fail(msg) {
    if (finished) return; finished = true;
    if (units.length) return;   // ja ha dados na tela: mantem
    var grid = document.getElementById('units-grid');
    if (grid) grid.innerHTML = '<div class="empty"><div class="empty-icon">&#9888;</div><p>Erro ao carregar as unidades: ' + msg +
      ' <a href="#" onclick="doUpdate();return false">Tentar novamente</a></p></div>';
  }
  setTimeout(function () {
    if (!finished) fail('tempo esgotado. Verifique a conexao ou o link da planilha.');
  }, 15000);

  function processCSV(text) {
    if (finished) return;
    var rows = parseCSV(text);
    // aba propria so com o cabecalho: o empreendimento esta sem unidade a venda (nao e erro)
    var abaLida = !!emp.abaGid && text.indexOf(window.EMP_COLUMN) >= 0;
    if (abaLida && !rows) rows = [];
    if (!rows || (rows.length === 0 && !abaLida)) { fail('planilha vazia ou formato inesperado.'); return; }
    var newUnits = rowsToUnits(rows, emp.sheetName);
    if (newUnits.length === 0 && abaLida) {
      finished = true;
      document.getElementById('units-grid').innerHTML =
        '<div class="uempty lg"><strong>Nenhuma unidade dispon&iacute;vel no momento</strong><span>A lista acompanha o Salesforce.</span></div>';
      return;
    }
    if (newUnits.length === 0) {
      var sampleHeaders = rows.length ? Object.keys(rows[0]).join(' | ') : 'nenhum';
      fail('0 unidades para "' + emp.sheetName + '" (de ' + rows.length + ' linhas). Colunas: ' + sampleHeaders);
      return;
    }
    finished = true;
    units = newUnits;
    updatePremioVisibility();
    updateVagaVisibility();
    renderUnits();
    focaUnidadeAlvo();
  }
  fetchSheetCsv(window.csvUnidadesUrl(emp), processCSV, fail);
}
