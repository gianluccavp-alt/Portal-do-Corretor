/* ============================================================
   TELA DIVIDIDA - unidades a esquerda, dados + resultado + simulador a direita
   ------------------------------------------------------------
   Ligada por emp.telaDividida em assets/config.js, so de 1280px para cima.
   Calculo, veredito, alertas e PDF sao os dos simuladores atuais, que
   rodam escondidos em um iframe da mesma origem ("motor"): esta tela so
   preenche o estado deles (S) e le o resultado. Nenhuma conta e refeita aqui.
   Regras puras em assets/tela-dividida-regras.js.
   ============================================================ */
window.TelaDividida = (function () {
  'use strict';
  var R = window.TelaDivididaRegras, brl = R.brl, num = R.num;

  function sv(d, t, cor) {
    return '<svg aria-hidden="true" width="' + (t || 16) + '" height="' + (t || 16) + '" viewBox="0 0 24 24" fill="none" stroke="' + (cor || 'currentColor') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[d] + '</svg>';
  }
  var IC = {
    chev: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m18 15-6-6-6 6"/>', next: '<path d="m9 18 6-6-6-6"/>', back: '<path d="m15 18-6-6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', exp: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    lua: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h4"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5"/>',
    lista: '<path d="M4 6h16M4 12h16M4 18h16"/>', down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    alerta: '<path d="M12 3.8 2.8 19.6h18.4L12 3.8ZM12 10v4.2M12 17h.01"/>', agenda: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    olhof: '<path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.8M6.6 6.6A16.6 16.6 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>',
    casa: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>', limpar: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M9 6V3h6v3"/>'
  };
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var PASSOS = { assoc: ['Cliente', 'Financiamento', 'Política', 'Recursos', 'Prazos', 'Entrada', 'Concluir'], tabela: ['Proposta', 'Cliente', 'Divisão', 'Entrada', 'Mensais', 'Concluir'] };
  var CORES_POL = { diamante: '#0B9C9F', ouro: '#E5A000', prata: '#6E7A86', bronze: '#C2571A', aco: '#2F3E52' };
  var CAMPOS_SIM = ['renda', 'financiado', 'subsidio', 'parcFin'];

  var api, emp, esc, mq, el = {}, U = null, UD = null, premio = 'com', lado = false;
  var F = zeraForm(), V = zeraValores(), daUn = {}, simu = null, avisosFechados = [], chavesInfo = {}, htmlAvisos = '', quill = null, calculado = null;

  function zeraForm() { return { sim: 'assoc', etapa: 1, visto: { assoc: 1, tabela: 1 }, anuais: false, prova: false, cal: null, dig: null, tudo: false, trocou: 0, vencMov: 0, recolhido: false }; }
  function zeraValores() {
    return { renda: 0, cliente: '', corretor: '', financiado: 0, subsidio: 0, parcFin: 0, politicaId: 'aco', valor: 0, desc: 0, fgts: 0,
      dataVenda: R.iso(new Date()), dataVenc1: '', prazo: 84, ato: 0, s1: 0, s2: 0, s3: 0, dataAto: '', dataS1: '', dataS2: '', dataS3: '',
      a1: 0, a2: 0, a3: 0, dataA1: '', dataA2: '', dataA3: '', fluxoTipo: 'linear', obsHtml: '',
      tvalor: 0, metragem: 0, pctObra: null, tato: 0, ts1: 0, ts2: 0, ts3: 0, interm: [], qtd: null };
  }

  /* =================================================================
     MOTORES: os simuladores atuais, escondidos
     ================================================================= */
  function Motor(pagina, funcoes) { this.pagina = pagina; this.funcoes = funcoes; this.w = null; this.quadro = null; this.falhou = false; }
  Motor.prototype.liga = function () {
    if (this.quadro) return;
    var eu = this, q = this.quadro = document.createElement('iframe');
    q.title = 'Cálculo do simulador'; q.tabIndex = -1; q.setAttribute('aria-hidden', 'true');
    q.addEventListener('load', function () {
      var w = q.contentWindow;
      try { eu.falhou = !eu.funcoes.every(function (f) { return typeof w[f] === 'function'; }) || !w.S; } catch (e) { eu.falhou = true; }
      if (!eu.falhou) eu.w = w;
      atualiza();
    });
    q.src = this.pagina;
    caixaMotor().appendChild(q);
  };
  function caixaMotor() {
    if (!el.motor) { el.motor = document.createElement('div'); el.motor.className = 'td-motor'; el.motor.setAttribute('aria-hidden', 'true'); el.motor.inert = true; document.body.appendChild(el.motor); }
    return el.motor;
  }
  var mA = new Motor('simulador-associativo.html', ['calc', 'validar', 'politica', 'ajustaVenc1PorSinais']);
  var mT = new Motor('simulador-tabela-direta.html', ['calc', 'validar', 'vereditoDe', 'linhas', 'calcFinanciamento']);
  function motor() { return F.sim === 'assoc' ? mA : mT; }

  /* o codigo da planilha nem sempre e unico (em Campinas vem so a torre): a chave junta andar, final e numero */
  function chave(u) { return u ? [u.identificador || u.bl, u.andar, u.f, u.ap].join('|') : ''; }
  function nomeUn(u) { return String(u.identificador || u.codigo || u.bl || '').trim(); }
  function codigo() { return U ? nomeUn(U).toUpperCase() : ''; }
  function venc1() { return V.dataVenc1 || R.venc1Sugerido(V.dataVenda); }
  function comum(S, w) {
    var c = codigo();
    S.empId = emp.telaDividida.simId; S.unidade = c; S.blocoId = c.indexOf('-') > 0 ? c.slice(0, c.indexOf('-')) : null;
    S.cliente = V.cliente; S.corretor = V.corretor; S.renda = V.renda; S.dataVenda = V.dataVenda;
    S.obsHtml = V.obsHtml; S.obs = V.obsHtml && w.SimRichPdf ? w.SimRichPdf.texto(V.obsHtml) : '';
  }
  function estadoAssoc() {
    var w = mA.w, S = w.S;
    comum(S, w);
    ['financiado', 'subsidio', 'parcFin', 'politicaId', 'valor', 'fgts', 'prazo', 'ato', 's1', 's2', 's3', 'dataS1', 'dataS2', 'dataS3',
      'a1', 'a2', 'a3', 'dataA1', 'dataA2', 'dataA3', 'fluxoTipo'].forEach(function (k) { S[k] = V[k]; });
    /* o associativo ja vem com os descontos: eles sao so informados (PDF), nunca abatidos de novo */
    S.bonusAdim = 0; S.bonusCamp = 0; S.descontosInfo = V.desc;
    S.dataAto = V.dataAto || V.dataVenda; S.dataVenc1 = venc1();
    return w;
  }
  function estadoTabela() {
    var w = mT.w, S = w.S;
    comum(S, w);
    S.valor = V.tvalor; S.metragem = V.metragem; S.pctObra = V.pctObra; S.qtd = V.qtd;
    S.ato = V.tato; S.s1 = V.ts1; S.s2 = V.ts2; S.s3 = V.ts3;
    S.interm = V.interm.map(function (r) { return { mes: r.mes, valor: r.valor }; });
    return w;
  }
  function calcula() {
    var m = motor(), falta = R.pendencia(F.sim, V, F.visto[F.sim]);
    if (!m.w || !U) return { carregando: !m.falhou, erro: m.falhou, falta: falta };
    var w = F.sim === 'assoc' ? estadoAssoc() : estadoTabela(), c = w.calc();
    /* entrada maior que o saldo: o motor devolve parcela negativa, que nao pode aparecer como "Aprovado" */
    if (!falta && F.sim === 'assoc') falta = !c.pronto ? 'Complete os prazos' : c.saldoMensais < -0.01 ? 'Reveja a entrada' : '';
    return { c: c, w: w, falta: falta, alertas: w.validar(c), veredito: F.sim === 'tabela' ? w.vereditoDe(c) : c.veredito };
  }

  /* =================================================================
     UNIDADE
     ================================================================= */
  function valoresAtuais() { return R.valoresDaUnidade(U, UD.vAssoc, UD.vTabela); }
  function preencheUnidade(soMarcados) {
    var v = valoresAtuais(), mudou = false;
    Object.keys(v).forEach(function (k) {
      if (soMarcados && !daUn[k]) return;
      if (V[k] !== v[k]) mudou = true;
      V[k] = v[k]; daUn[k] = true;
    });
    return mudou;
  }
  function seleciona(u, novoPremio) {
    var mesma = U && chave(u) === chave(U), antes = premio;
    if (mesma && (!novoPremio || novoPremio === antes)) return;
    premio = novoPremio || api.premioFiltro();
    var trocando = !!U;
    U = u; UD = api.dados(u, premio);
    preencheUnidade();
    F.cal = null; avisosFechados = [];
    if (trocando && F.visto[F.sim] >= (F.sim === 'assoc' ? 4 : 2)) F.trocou = Date.now();
    el.dir.classList.remove('sem-un');
    marcaLista(); desenhaDetalhes(); desenhaForm(); atualiza();
  }
  /* a lista foi refeita (filtros, planilha ou promocionais): acompanha a unidade aberta */
  function unidadesMudaram() {
    if (!lado) return;
    var lista = window.CURRENT_UNITS_LIST || [];
    if (!U) { unidadesMudaram.filtro = api.premioFiltro(); var alvo = api.alvo(lista); if (alvo) seleciona(alvo, api.premioFiltro()); return; }
    var nova = api.todas().filter(function (u) { return chave(u) === chave(U); })[0];
    var filtro = api.premioFiltro();
    if (filtro !== unidadesMudaram.filtro) { unidadesMudaram.filtro = filtro; if (nova) seleciona(nova, filtro); }
    if (nova) {
      U = nova; UD = api.dados(U, premio);
      if (preencheUnidade(true)) desenhaForm();
      desenhaDetalhes(); atualiza();
    }
    marcaLista();
  }
  function marcaLista() {
    var id = chave(U);
    Array.prototype.forEach.call(document.querySelectorAll('#units-grid .tu'), function (n) {
      var on = n.getAttribute('data-u') === id;
      n.classList.toggle('on', on); n.setAttribute('aria-pressed', on);
    });
  }
  function temPremio(u) { return api.temPremio(u); }
  function andarTxt(u) { return u.andar === 0 ? 'Térreo' : u.andar + 'º andar'; }
  function titulo(u) { return esc(nomeUn(u)) + ' · ' + andarTxt(u) + ' · Final ' + u.f; }
  function selosUnidade(u) {
    return '<span class="td-chip ' + (api.mirror(u) ? 'mir' : 'dis') + '">' + (api.mirror(u) ? 'Mirror' : 'Disponível') + '</span>' + (api.promo(u) ? '<span class="td-chip pro">Promocional</span>' : '');
  }
  /* olho do cartao de detalhes: esconde os valores da unidade (lista e detalhes) para mostrar a tela ao cliente.
     Dura so enquanto a aba estiver aberta; os dois textos vao no HTML e o CSS troca um pelo outro (.td-oculto) */
  var oculto = false;
  try { oculto = sessionStorage.getItem('td-oculto') === '1'; } catch (e) {}
  function vu(n) { return '<bdi class="v-real">' + (typeof n === 'number' ? brl(n) : n) + '</bdi><bdi class="v-oc" aria-label="valor oculto">R$ ••••••</bdi>'; }
  function linhaUnidade(u, i) {
    var d = api.dados(u, api.premioFiltro()), on = U && chave(u) === chave(U);
    return '<button type="button" class="tu' + (on ? ' on' : '') + '" data-id="' + esc(u.identificador || '') + '" data-u="' + esc(chave(u)) + '" aria-pressed="' + !!on + '" onclick="abrirUnidadeModal(' + i + ')">' +
      '<span class="tu-l"><span class="tu-s">' + selosUnidade(u) + '</span><span class="tu-t">' + esc(nomeUn(u)) + ' · Final ' + u.f + '</span>' +
      '<span class="tu-d">' + andarTxt(u) + ' · ' + esc(u.area) + ' m²' + (d.hideSol ? '' : ' · ' + d.sol) + '</span></span>' +
      '<span class="tu-a"><span class="td-k">Associativo</span><span class="tu-av">' + vu(d.vAssoc) + '</span></span>' +
      '<span class="tu-p"><span>Tabela direta <b>' + vu(d.vTabela) + '</b></span><i></i><span>Avaliação <b>' + vu(u.avaliacao > 0 ? u.avaliacao : '–') + '</b></span></span></button>';
  }
  function premioHtml(sel) {
    var b = function (v, t) { return '<button type="button" data-premio="' + v + '" aria-pressed="' + (sel === v) + '">' + t + '</button>'; };
    return '<div class="td-seg" role="group" aria-label="Prêmio">' + b('com', 'Com prêmio') + b('sem', 'Sem prêmio') + '</div>';
  }
  var COMP = [['Avaliação bancária', 'avaliacao'], ['Valor de tabela', 'valorFinal'], ['Bônus adimplência', 'ba'], ['Desconto volta ao caixa', 'folgaVoltaCx'], ['Desconto associativo', 'folgaTabela'], ['Desconto campanha G', 'folgaCampG']];
  function composicao(u) { return COMP.map(function (l) { var v = u[l[1]] || 0; return [l[0], vu(v || l[1] !== 'avaliacao' ? v : '–'), v]; }); }
  function corpoUnidade(u, d) {
    var pl = api.planta(u.tipo), nasc = d.sol === 'Nascente', dado = function (k, v) { return '<span><small>' + k + '</small><strong>' + v + '</strong></span>'; };
    return '<div class="td-un' + (pl ? '' : ' sem-pl') + '"><div class="td-un-v"><div class="td-as"><div class="td-k">Associativo / Investidor</div><div class="td-as-v">' + vu(d.vAssoc) + '</div>' + '</div>' +
      '<div class="td-tb"><span>Tabela direta</span><strong>' + vu(d.vTabela) + '</strong></div>' +
      '<div class="td-info">' + dado('Área', esc(u.area) + ' m²') + (d.hideSol ? '' : dado('Sol', (nasc ? sv('sol', 14, '#B9770E') : sv('lua', 14, '#2F5597')) + d.sol)) + (emp.hideVagas || u.vagas == null ? '' : dado('Vaga', u.vagas)) + '</div></div>' +
      '<div class="td-comp"><div class="td-k">Composição do valor</div><dl>' + composicao(u).map(function (l) { return '<div><dt>' + l[0] + '</dt><dd' + (l[2] ? '' : ' class="z"') + '>' + l[1] + '</dd></div>'; }).join('') + '</dl></div>' +
      (pl ? '<button type="button" class="td-pl" data-lbx="plantas" data-i="' + pl.i + '" aria-label="Ampliar planta"><img src="' + esc(pl.p.img) + '" alt="Planta ' + esc(pl.p.title) + '"><span class="td-pl-t">' + esc(u.tipoLabel) + '</span><span class="td-pl-z">' + sv('exp', 14) + '</span></button>' : '') + '</div>';
  }
  function desenhaDetalhes() {
    if (!U) return;
    var ab = !F.recolhido, as = F.sim === 'assoc';
    el.det.classList.toggle('fechado', !ab);
    el.det.innerHTML = '<div class="td-det-h"><div class="td-det-t"><h2>' + titulo(U) + '</h2>' +
      (ab ? selosUnidade(U) : '<span class="td-mini">' + (as ? 'Associativo' : 'Tabela direta') + ' <strong>' + vu(as ? UD.vAssoc : UD.vTabela) + '</strong></span>') + '</div>' +
      (temPremio(U) ? premioHtml(premio) : '') +
      '<button type="button" class="td-rec" data-a="olho" aria-pressed="' + oculto + '" aria-label="Esconder valores da unidade" title="' + (oculto ? 'Mostrar' : 'Esconder') + ' valores da unidade">' + sv(oculto ? 'olhof' : 'olho', 18) + '</button>' +
      '<button type="button" class="td-rec" data-a="recolhe" aria-expanded="' + ab + '" aria-label="' + (ab ? 'Recolher' : 'Mostrar') + ' dados da unidade" title="' + (ab ? 'Recolher' : 'Mostrar') + ' dados da unidade">' + sv(ab ? 'up' : 'chev', 18) + '</button></div>' +
      (ab ? corpoUnidade(U, UD) : '');
  }
  /* =================================================================
     RESULTADO
     ================================================================= */
  function pctf(f) { return ((f || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; }
  function pct(n) { return pctf(n / 100); }
  function pctCurto(n) { return (n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'; }
  function desenhaResultado(r) {
    var as = F.sim === 'assoc', c = r.c, falta = r.falta, s, meio;
    if (r.erro) s = { tom: 'pen', txt: 'Não foi possível carregar o cálculo' };
    else if (r.carregando) s = { tom: 'pen', txt: 'Carregando' };
    else s = R.seloFinal(falta, r.veredito.final, as ? c.pol.nome : '', r.erros);
    var vazio = !c || !!falta;
    if (as) {
      var esca = V.fluxoTipo === 'escalonado', parc;
      if (esca) parc = '<div class="td-fx">' + [0, 1, 2, 3].map(function (i) { var f = vazio ? null : c.escalonado.faixas[i]; return '<div><span>' + (f ? f.prazo : '–') + 'x de</span><strong>' + (f ? brl(f.parcela).slice(3) : '–') + '</strong></div>'; }).join('') + '</div>';
      else parc = '<div class="td-lin"><b>' + (V.prazo || 0) + 'x</b><span>de</span><strong>' + (vazio ? '–' : brl(c.linear.parcela)) + '</strong></div>';
      var porId = {}; if (!vazio) r.veredito.itens.forEach(function (i) { porId[i.id] = i; });
      var crit = [['ps', '% Pro Soluto'], ['crps', 'C.R. da parcela P.S.'], esca ? ['cres', 'C.R. (escalonado)'] : ['cr', 'C.R. (linear)']].map(function (k) {
        var i = porId[k[0]], t = !i ? ['pen', 'Pendente'] : i.st === 'Aprovado' ? ['ok', 'OK'] : i.st === 'Comitê' ? ['com', 'Comitê'] : ['nao', 'Fora'];
        return '<div><span>' + k[1] + '</span><strong>' + (i ? i.valor : '–') + '</strong><small>' + (i ? i.limite : '') + '<em class="' + t[0] + '">' + t[1] + '</em></small></div>';
      }).join('');
      meio = '<div class="td-res-a"><div class="td-tile td-parc"><div class="td-parc-h"><span>Parcela</span><div class="td-seg q" role="group" aria-label="Tipo de carnê">' +
        ['linear', 'escalonado'].map(function (k) { return '<button type="button" data-a="carne" data-v="' + k + '" aria-pressed="' + (V.fluxoTipo === k) + '">' + (k === 'linear' ? 'Linear' : 'Escalonado') + '</button>'; }).join('') + '</div></div>' + parc + '</div><div class="td-tile td-crit">' + crit + '</div></div>';
    } else {
      var w = r.w, sem = !c || !(c.valor > 0), T = sem ? 0 : w.totalMeses(), mens = '–', msub = 'depende da entrada';
      if (!vazio) { mens = c.qtd > 0 ? c.qtd + 'x de ' + brl(c.mensal) : 'Sem mensais'; msub = c.qtd > 0 ? w.rotuloMes(w.inicioMensais()) + ' a ' + w.rotuloMes(w.inicioMensais() + c.qtd - 1) : 'entrada e pós-obra'; }
      meio = '<div class="td-res-t">' + [['Mensal', mens, msub], ['Entrada', vazio ? '–' : brl(c.entrada), vazio ? 'mínimo de 10%' : pctCurto(c.entrada / c.valor * 100) + ', ato e sinais'],
        ['Período de obra', sem ? '–' : brl(c.totalObra), sem ? '' : pctCurto(c.pObra) + (vazio || !c.qtd ? ' do valor' : ' em ' + c.qtd + ' mensais')],
        ['Saldo pós-obra', sem ? '–' : brl(c.saldoPos), sem ? '' : c.saldoPos > 0 ? w.labelParcelaPos(c).replace(/\u00a0/g, ' ').replace('de R$ ', '') : 'quitado na obra']].map(function (t) {
        return '<div class="td-tile"><span class="td-k">' + t[0] + '</span><strong>' + t[1] + '</strong><small title="' + t[2] + '">' + t[2] + '</small></div>'; }).join('') + '</div>';
    }
    var ico = { ok: sv('check', 14), nao: sv('x', 14), com: sv('alerta', 15), pen: '' }[s.tom];
    var html = '<div class="td-res-h"><h3>Resultado</h3><div class="td-res-s"><span role="status" class="td-selo ' + s.tom + '">' + ico + esc(s.txt) + '</span></div>' +
      (emp.telaDividida.tabela ? '<div class="td-seg g" role="group" aria-label="Tipo de simulador"><button type="button" data-a="sim" data-v="assoc" aria-pressed="' + as + '">Associativo</button>' +
      (emp.telaDividida.tabela === 'breve' ? '<span class="tipw"><button type="button" data-a="breve" aria-pressed="false" aria-disabled="true" aria-describedby="td-breve">Tabela direta</button><span class="tip nw" id="td-breve" role="tooltip">Em breve: ainda não disponível para ' + esc(emp._city) + '</span></span>'
        : '<button type="button" data-a="sim" data-v="tabela" aria-pressed="' + !as + '">Tabela direta</button>') + '</div>' : '') + '</div>' + meio;
    if (html === desenhaResultado.html) return;
    desenhaResultado.html = html;
    var foco = el.res.contains(document.activeElement) ? document.activeElement : null, chave = foco && foco.getAttribute('data-v');
    el.res.innerHTML = html;
    if (chave) { var n = el.res.querySelector('[data-v="' + chave + '"]'); if (n) n.focus({ preventScroll: true }); }
  }

  /* =================================================================
     FORMULARIO EM ETAPAS
     ================================================================= */
  /* tipo: moeda | texto | data | int | numero ; d = campo de data que mora embaixo do valor */
  var CAMPOS = {
    renda: ['Renda do cliente', 'moeda'], cliente: ['Nome do cliente', 'texto', 'Nome do cliente'], corretor: ['Corretor', 'texto', 'Seu nome'],
    financiado: ['Valor do financiamento', 'moeda'], subsidio: ['Subsídio', 'moeda'], parcFin: ['Parcela do financiamento', 'moeda'],
    valor: ['Valor do imóvel', 'moeda'], desc: ['Descontos', 'moeda'], fgts: ['FGTS', 'moeda'],
    dataVenda: ['Data da venda', 'data'], dataVenc1: ['1º vencimento', 'data'], prazo: ['Prazo em meses', 'int'],
    ato: ['Ato', 'moeda', '', 'dataAto'], s1: ['Sinal 1', 'moeda', '', 'dataS1'], s2: ['Sinal 2', 'moeda', '', 'dataS2'], s3: ['Sinal 3', 'moeda', '', 'dataS3'],
    a1: ['Anual 1', 'moeda', '', 'dataA1'], a2: ['Anual 2', 'moeda', '', 'dataA2'], a3: ['Anual 3', 'moeda', '', 'dataA3'],
    tvalor: ['Valor da venda', 'moeda'], metragem: ['Metragem', 'numero', 'm²'], tato: ['Ato', 'moeda'], ts1: ['Sinal 1', 'moeda'], ts2: ['Sinal 2', 'moeda'], ts3: ['Sinal 3', 'moeda'],
    qtd: ['Quantidade de mensais', 'int'], mensal: ['Valor de cada mensal', 'fixo']
  };
  var GRADE = {
    assoc: [['renda', 'cliente', 'corretor'], ['financiado', 'subsidio', 'parcFin'], [], ['valor', 'desc', 'fgts'], ['dataVenda', 'dataVenc1', 'prazo'], ['ato', 's1', 's2', 's3'], []],
    tabela: [['tvalor', 'metragem', 'dataVenda'], ['cliente', 'corretor', 'renda'], [], ['tato', 'ts1', 'ts2', 'ts3'], ['qtd', 'mensal'], []]
  };
  function camposDaEtapa() { return F.sim === 'assoc' && F.etapa === 6 && F.anuais ? ['a1', 'a2', 'a3'] : GRADE[F.sim][F.etapa - 1]; }
  function valorTxt(k) {
    var t = CAMPOS[k][1];
    if (t === 'moeda') return V[k] ? brl(V[k]) : '';
    if (t === 'data') return R.dataBr(k === 'dataVenc1' ? venc1() : V[k]);
    if (t === 'numero') return V[k] ? String(V[k]).replace('.', ',') : '';
    if (k === 'qtd') return mT.w ? String(estadoTabela().qtdMensais()) : '';
    if (t === 'fixo') return '';
    return V[k] ? String(V[k]) : '';
  }
  function investidor() { return F.sim === 'tabela' && V.pctObra === 100; }
  function rotulo(k) { return k === 'tato' ? 'Ato (mín. ' + (investidor() ? 20 : 3) + '%)' : F.sim === 'tabela' && k === 'renda' ? 'Renda (opcional)' : F.sim === 'tabela' && k === 'dataVenda' ? 'Data da proposta' : CAMPOS[k][0]; }
  function campoHtml(k, i, n) {
    var c = CAMPOS[k], t = c[1], dk = t === 'data' ? k : c[3], trava = t === 'fixo' || (investidor() && /^ts/.test(k));
    var ph = c[2] || { moeda: 'R$ 0,00', data: 'dd/mm/aaaa', int: '0', fixo: '' }[t] || '';
    return '<div class="td-c" data-c="' + k + '"><label for="td-' + k + '">' + rotulo(k) + '</label><span class="td-cx"><input id="td-' + k + '" data-k="' + k + '" type="text" autocomplete="off" ' +
      (t === 'texto' ? '' : 'inputmode="' + (t === 'data' || t === 'int' ? 'numeric' : 'decimal') + '" ') + (trava ? 'readonly tabindex="-1" ' : '') + 'value="' + esc(valorTxt(k)) + '" placeholder="' + ph + '">' +
      (t === 'data' ? '<button type="button" class="td-cal-b" data-a="cal" data-v="' + k + '" aria-label="Abrir calendário: ' + c[0] + '">' + sv('agenda', 16) + '</button>' : '') + '<span class="td-tag" hidden></span></span>' +
      (c[3] ? '<button type="button" class="td-dt" data-a="cal" data-v="' + dk + '"></button>' : '') +
      (F.cal && F.cal.k === dk ? calHtml(i >= n / 2) : '') + '</div>';
  }

  /* ---------- calendario ---------- */
  function regraData(k) {
    var venda = R.data(V.dataVenda) || new Date(), lim = { dataAto: 7, dataS1: 30, dataS2: 60, dataS3: 90, dataVenc1: 120 }[k];
    if (k === 'dataVenda') return { ok: function () { return true; }, nota: '' };
    if (/^dataA\d$/.test(k)) {
      var e = mA.w ? estadoAssoc().emp() : null, ent = e ? R.data(e.entrega) : null;
      return { dez: true, ok: function (d) { return d.getMonth() === 11 && d >= venda && (!ent || d.getFullYear() * 12 + 11 <= ent.getFullYear() * 12 + ent.getMonth()); },
        nota: 'Só em dezembro, até a entrega' + (ent ? ' (' + MESES[ent.getMonth()].slice(0, 3) + '/' + ent.getFullYear() + ')' : '') };
    }
    var max = R.maisDias(venda, lim);
    return { ok: function (d) { return d >= venda && d <= max && (k !== 'dataVenc1' || [5, 10, 15].indexOf(d.getDate()) >= 0); },
      nota: k === 'dataVenc1' ? 'Dias 5, 10 ou 15, até ' + R.dataBr(R.iso(max)) : 'Até ' + R.dataBr(R.iso(max)) + ', ' + lim + ' dias da venda' };
  }
  function dataDe(k) { return k === 'dataVenc1' ? venc1() : k === 'dataAto' ? V.dataAto || V.dataVenda : V[k]; }
  function abreCal(k) {
    if (F.cal && F.cal.k === k) { F.cal = null; desenhaForm(); return; }
    var venda = R.data(V.dataVenda) || new Date(), b = R.data(dataDe(k)), m;
    if (!b) b = (m = /^dataA(\d)$/.exec(k)) ? new Date(venda.getFullYear() + (+m[1]) - 1, 11, 1) : R.maisDias(venda, { dataS1: 30, dataS2: 60, dataS3: 90 }[k] || 0);
    F.cal = { k: k, y: b.getFullYear(), m: b.getMonth() };
    desenhaForm();
    var d = el.form.querySelector('.td-cal [aria-pressed="true"],.td-cal .td-cal-d:not([aria-disabled="true"])'); if (d) d.focus({ preventScroll: true });
  }
  function calHtml(direita) {
    var c = F.cal, g = regraData(c.k), sel = dataDe(c.k), n = new Date(c.y, c.m + 1, 0).getDate(), dias = '', i;
    for (i = 0; i < new Date(c.y, c.m, 1).getDay(); i++) dias += '<span></span>';
    for (i = 1; i <= n; i++) { var d = new Date(c.y, c.m, i), s = R.iso(d); dias += '<button type="button" class="td-cal-d" data-a="dia" data-v="' + s + '" aria-label="' + i + ' de ' + MESES[c.m] + '" aria-pressed="' + (s === sel) + '"' + (g.ok(d) ? '' : ' aria-disabled="true"') + '>' + i + '</button>'; }
    var tira = /^data(S|A)\d$/.test(c.k) && V[c.k];
    return '<div class="td-cal' + (direita ? ' d' : '') + '" role="dialog" aria-label="Escolher data"><div class="td-cal-h"><button type="button" data-a="mes" data-v="-1" aria-label="' + (g.dez ? 'Ano' : 'Mês') + ' anterior">' + sv('back') + '</button><strong>' + MESES[c.m] + ' de ' + c.y + '</strong><button type="button" data-a="mes" data-v="1" aria-label="' + (g.dez ? 'Próximo ano' : 'Próximo mês') + '">' + sv('next') + '</button></div>' +
      '<div class="td-cal-s" aria-hidden="true"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span></div><div class="td-cal-g">' + dias + '</div>' +
      (g.nota || tira ? '<div class="td-cal-n">' + g.nota + (tira ? ' <button type="button" data-a="semdata">Remover data</button>' : '') + '</div>' : '') + '</div>';
  }
  function escolheData(s) {
    var k = F.cal.k;
    if (!regraData(k).ok(R.data(s))) return;
    V[k] = s; F.cal = null;
    if (/^dataS/.test(k) && mA.w) { var w = estadoAssoc(); if (w.ajustaVenc1PorSinais()) { V.dataVenc1 = w.S.dataVenc1; F.vencMov = Date.now(); } }
    if (k === 'dataVenda') V.qtd = null;
    desenhaForm(); atualiza();
    var b = el.form.querySelector('[data-a="cal"][data-v="' + k + '"]'); if (b) b.focus({ preventScroll: true });
  }

  /* ---------- corpo de cada etapa ---------- */
  function politicasHtml() {
    var l = mA.w ? mA.w.POLITICAS : [];
    return '<div class="td-pols" role="group" aria-label="Política da operação">' + l.map(function (p) {
      var z = function (n) { return Math.round(n * 100) + '%'; };
      return '<button type="button" data-a="pol" data-v="' + p.id + '" aria-pressed="' + (p.id === V.politicaId) + '" style="--pc:' + (CORES_POL[p.id] || '#1E8449') + '" aria-label="' + esc(p.nome) + ': P.S. até ' + z(p.pctPS) + ', prazo ' + p.prazo + 'x, renda ' + z(p.cr) + ' (' + z(p.crPS) + ')"><img src="assets/img/politicas/' + p.id + '.webp" alt=""><i>' + sv('check', 13) + '</i></button>';
    }).join('') + '</div>';
  }
  function faixaSimulacao() {
    if (emp.telaDividida.semFinanciamento) return '';   /* imovel usado: motor CAIXA ainda nao calibrado */
    if (!simu) return '<div class="td-cta"><span>Ainda sem a simulação da CAIXA?</span><button type="button" class="td-ghost p" data-a="fz">' + sv('calc', 15) + 'Simular financiamento</button></div>';
    if (simu.chave !== chave(U)) return '<div class="td-cta velha"><span>A simulação da CAIXA usou a avaliação da ' + esc(simu.unidade) + '.</span><button type="button" class="td-ghost p" data-a="fz-refaz">' + sv('calc', 15) + 'Refazer simulação</button></div>';
    return '<div class="td-cta feita" role="status"><i>' + sv('check', 14) + '</i><span class="td-cta-t"><strong>Financiamento simulado</strong><small>' + esc(simu.registro.resumo) + '</small></span><button type="button" class="td-ghost p" data-a="fz-ver">Ver financiamento</button><button type="button" class="td-lnk" data-a="fz-desfaz">Desfazer</button></div>';
  }
  function divisaoHtml() {
    var at = V.pctObra === null ? (mT.w ? estadoTabela().emp().pctObra : 30) : V.pctObra;
    return '<div class="td-div" role="group" aria-label="Divisão entre obra e pós-obra">' + [30, 35, 40, 45, 50, 100].map(function (p) {
      return '<button type="button" data-a="div" data-v="' + p + '" aria-pressed="' + (p === at) + '"' + (p === 100 ? ' title="100% no período de obra, sem sinais. Ato mínimo de 20%."' : '') + '>' + (p === 100 ? 'Investidor' : p + ' / ' + (100 - p)) + '</button>'; }).join('') + '</div>' +
      '<div class="td-barra" aria-hidden="true"><span></span></div><div class="td-barra-l"><span>Período de obra <strong id="td-obra"></strong></span><span>Pós-obra <strong id="td-pos"></strong></span></div>';
  }
  function intermHtml() {
    if (!mT.w) return '';
    var w = estadoTabela(), T = w.totalMeses(), lim = T - w.POL.mesesAntesEntrega, min = w.inicioInterm();
    return (V.interm.length ? '<div class="td-int">' + V.interm.map(function (r, i) {
      var o = ''; for (var k = 1; k <= T; k++) if ((k >= min && k <= lim) || k === r.mes) o += '<option value="' + k + '"' + (k === r.mes ? ' selected' : '') + '>' + w.rotuloMes(k) + '</option>';
      return '<div><select data-int="' + i + '" aria-label="Mês da intermediária ' + (i + 1) + '">' + o + '</select><input type="text" inputmode="decimal" data-intv="' + i + '" value="' + (r.valor ? brl(r.valor) : '') + '" placeholder="R$ 0,00" aria-label="Valor da intermediária ' + (i + 1) + '"><button type="button" data-a="int-tira" data-v="' + i + '" aria-label="Remover intermediária ' + (i + 1) + '">' + sv('x', 14) + '</button></div>';
    }).join('') + '</div>' : '') + '<div class="td-bts"><button type="button" class="td-ghost p" data-a="int-mais">Adicionar intermediária</button><button type="button" class="td-ghost p" data-a="int-gera" data-v="6">Gerar semestrais</button><button type="button" class="td-ghost p" data-a="int-gera" data-v="12">Gerar anuais</button>' +
      (V.interm.length ? '<button type="button" class="td-lnk" data-a="int-limpa">Remover todas</button>' : '') + '</div>';
  }
  function entregue() {
    var e = mA.w ? estadoAssoc().emp() : null, ent = e && R.data(e.entrega), v = R.data(V.dataVenda);
    return !!(ent && v && (ent.getFullYear() - v.getFullYear()) * 12 + ent.getMonth() - v.getMonth() < 0);
  }
  function extraHtml() {
    var as = F.sim === 'assoc', e = F.etapa;
    if (as && e === 1) return faixaSimulacao();
    if (as && e === 2 && simu) return faixaSimulacao();
    if (as && e === 3) return politicasHtml();
    if (as && e === 6 && entregue()) return '';   /* predio pronto nao aceita anuais */
    if (as && e === 6) return '<div class="td-anu"><button type="button" class="td-ghost p" data-a="anuais">' + (F.anuais ? sv('back', 15) + 'Voltar aos sinais' : V.a1 + V.a2 + V.a3 > 0 ? 'Editar anuais' : 'Adicionar anuais') + '</button><span id="td-anu"></span></div>';
    if (!as && e === 3) return divisaoHtml();
    if (!as && e === 4 && !investidor()) return '<div class="td-bts"><button type="button" class="td-ghost p" data-a="ent10">Preencher 10% (3% + 7%)</button><button type="button" class="td-ghost p" data-a="soato">Somente ato (10%)</button></div>';
    if (!as && e === 5) return intermHtml();
    return '';
  }
  var BARRA_TEXTO = '<select class="ql-header" aria-label="Estilo do texto"><option value="1"></option><option value="2"></option><option value="3"></option><option selected></option></select>|<button class="ql-bold" aria-label="Negrito"></button><button class="ql-italic" aria-label="Itálico"></button><button class="ql-underline" aria-label="Sublinhado"></button><button class="ql-strike" aria-label="Riscado"></button>|<select class="ql-color" aria-label="Cor do texto"></select><select class="ql-background" aria-label="Cor de destaque"></select>|<button class="ql-list" value="ordered" aria-label="Lista numerada"></button><button class="ql-list" value="bullet" aria-label="Lista com marcadores"></button><button class="ql-indent" value="-1" aria-label="Diminuir recuo"></button><button class="ql-indent" value="+1" aria-label="Aumentar recuo"></button>|<select class="ql-align" aria-label="Alinhamento"></select>|<button class="ql-link" aria-label="Inserir link"></button><button class="ql-image" aria-label="Inserir imagem"></button>|<button class="ql-clean" aria-label="Limpar formatação"></button>';
  function concluirHtml() {
    return '<div class="td-obs"><span class="td-lbl" id="td-obs-r">Observações no PDF</span><div class="td-ed"><div id="td-obs-t">' + BARRA_TEXTO.split('|').map(function (g) { return '<span class="ql-formats">' + g + '</span>'; }).join('') + '</div><div id="td-obs-e"></div></div></div>';
  }
  function ligaEditor() {
    var alvo = document.getElementById('td-obs-e');
    if (!alvo) return;
    carregaEditor().then(function () {
      if (!alvo.isConnected) return;
      quill = new window.Quill(alvo, { theme: 'snow', placeholder: 'Opcional. O que você escrever aqui sai no PDF.', modules: { toolbar: '#td-obs-t' } });
      if (V.obsHtml) quill.root.innerHTML = V.obsHtml;
      quill.root.setAttribute('aria-labelledby', 'td-obs-r');
      quill.on('text-change', function () { V.obsHtml = quill.getLength() > 1 || quill.root.querySelector('img') ? quill.root.innerHTML : ''; });
    }).catch(function () {
      /* sem o editor (rede), cai para uma caixa simples, como no simulador */
      document.getElementById('td-obs-t').hidden = true;
      alvo.innerHTML = '<textarea aria-labelledby="td-obs-r" placeholder="Opcional. O que você escrever aqui sai no PDF."></textarea>';
      alvo.firstChild.addEventListener('input', function () { V.obsHtml = this.value ? '<p>' + esc(this.value).replace(/\n/g, '</p><p>') + '</p>' : ''; });
    });
  }

  function desenhaForm(foco) {
    if (!U) return;
    var nomes = PASSOS[F.sim], NE = nomes.length, e = F.etapa, visto = F.visto[F.sim], ks = camposDaEtapa(), ultimo = e === NE;
    quill = null;
    /* redesenhar apaga o botao focado: guarda qual era para o teclado (Enter para avancar) continuar funcionando */
    var af = document.activeElement, tinha = !foco && el.form.contains(af), qual = tinha && [af.getAttribute('data-a'), af.getAttribute('data-v')];
    el.form.innerHTML = '<ol class="td-passos" aria-label="Etapas da simulação" style="--n:' + NE + '">' + nomes.map(function (nome, i) {
      var n = i + 1, at = n === e && !ultimo, feito = !at && (n < visto || visto === NE);
      return '<li class="' + (feito ? 'feito' : at ? 'atual' : '') + (n <= visto ? ' trilho' : '') + '"><button type="button" data-a="etapa" data-v="' + n + '"' + (n === e ? ' aria-current="step"' : '') + '><i>' + (feito ? sv('check', 15) : n) + '</i><span>' + nome + '</span></button></li>';
    }).join('') + '</ol><div class="td-corpo" tabindex="-1">' + (ks.length ? '<div class="td-campos" style="--n:' + Math.max(3, ks.length) + '">' + ks.map(function (k, i) { return campoHtml(k, i, ks.length); }).join('') + '</div>' : '') + extraHtml() + (ultimo ? concluirHtml() : '') + '</div>' +
      '<div class="td-rod"><button type="button" class="td-lnk" data-a="limpar">' + sv('limpar', 15) + 'Limpar</button><span></span>' + (e > 1 ? '<button type="button" class="td-ghost" data-a="volta">Voltar</button>' : '') +
      (ultimo ? '<button type="button" class="td-ghost" data-a="pdf">' + sv('down') + 'Baixar PDF</button><button type="button" class="td-prim" data-a="simulacao">' + sv('doc') + 'Ver simulação</button>' : '<button type="button" class="td-prim" data-a="avanca">Avançar' + sv('next') + '</button>') + '</div>';
    if (ultimo) ligaEditor();
    /* foco: 'corpo' so guarda o lugar do teclado; 'campo' (Enter) vai ao primeiro campo vazio. Nada preenchido e selecionado sozinho */
    if (foco) {
      var vago = foco === 'campo' && Array.prototype.filter.call(el.form.querySelectorAll('.td-c input:not([readonly])'), function (n) { return !n.value; })[0];
      (vago || el.form.querySelector('.td-corpo')).focus({ preventScroll: true });
    }
    else if (tinha) (Array.prototype.filter.call(el.form.querySelectorAll('[data-a]'), function (n) { return n.getAttribute('data-a') === qual[0] && n.getAttribute('data-v') === qual[1]; })[0] || el.form.querySelector('.td-corpo')).focus({ preventScroll: true });
    marcaCampos(); marcaSimulacao(calculado);
  }
  /* sem resultado nao ha o que mostrar: o botao diz o que falta */
  function marcaSimulacao(r) {
    var b = el.form.querySelector('[data-a="simulacao"]'), falta = !r || r.erro || !r.c || r.falta || !r.veredito;
    if (b) { b.setAttribute('aria-disabled', !!falta); b.title = falta ? (r && r.falta) || 'Aguarde o cálculo' : ''; }
  }

  function marcaCampos() {
    var r = calculado, visto = Math.max(F.visto[F.sim], F.etapa);
    /* o campo acusa o erro na hora em que o valor passa do limite; os "abaixo do minimo" esperam terminar de digitar */
    /* Entrada da tabela direta ainda em branco: so acusa depois que o corretor passou da etapa */
    var emBranco = F.sim === 'tabela' && F.visto.tabela <= 4 && !(V.tato || V.ts1 || V.ts2 || V.ts3);
    var av = ((r && r.avisos) || []).concat(((r && r.erros) || []).filter(function (x) { return !(emBranco && x.et === 4) && x.et <= visto && (x.campo !== F.dig || /^(am\d|extras|recursos)$/.test(x.id)); }));
    Array.prototype.forEach.call(el.form.querySelectorAll('.td-c'), function (n) {
      var k = n.getAttribute('data-c'), inp = n.querySelector('input'), tag = n.querySelector('.td-tag'), dk = CAMPOS[k][3];
      var sim = simu && simu.chave === chave(U) && F.sim === 'assoc' && CAMPOS_SIM.indexOf(k) >= 0 && simu.valores[k] === V[k] && V[k] > 0, un = daUn[k];
      var a = av.filter(function (x) { return x.campo === k; })[0];
      n.className = 'td-c' + (a ? ' ' + a.n : sim || un ? ' cheio' : '');
      var rot = a && a.n === 'err' ? a.tag || '' : a ? '' : sim ? 'Simulação' : un ? 'Unidade' : '';
      tag.hidden = !rot; tag.textContent = rot;
      if (a && a.n === 'err') inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
      if (inp !== document.activeElement && CAMPOS[k][1] !== 'fixo') inp.value = valorTxt(k);
      if (k === 'mensal') inp.value = r && r.c && F.sim === 'tabela' && r.c.valor > 0 ? brl(r.c.mensal) : '';
      if (dk) { var b = n.querySelector('.td-dt'), t = R.dataBr(dataDe(dk)), falta = !t && V[k] > 0; b.className = 'td-dt' + (falta ? ' falta' : t ? ' tem' : ''); b.innerHTML = sv('agenda', 15) + (t || (falta ? 'Falta a data' : 'Adicionar data')); b.setAttribute('aria-label', CAMPOS[k][0] + ', ' + (t ? 'vence em ' + t + ', trocar data' : 'adicionar data')); b.setAttribute('aria-expanded', !!(F.cal && F.cal.k === dk)); }
    });
    var anu = document.getElementById('td-anu'), q = [V.a1, V.a2, V.a3].filter(function (x) { return x > 0; }).length;
    if (anu) anu.textContent = F.anuais ? 'Cada anual pode ter até ' + (V.renda ? brl(V.renda / 2) + ', ' : '') + 'metade da renda.' : q ? q + (q > 1 ? ' anuais' : ' anual') + ', total de ' + brl(V.a1 + V.a2 + V.a3) : '';
    var ba = el.form.querySelector('[data-a="anuais"]');
    if (ba) ba.classList.toggle('err', !F.anuais && av.some(function (x) { return x.anu && x.n === 'err'; }));
    var o = document.getElementById('td-obra');
    if (o && r && r.c) { o.textContent = pctCurto(r.c.pObra) + ' · ' + brl(r.c.totalObra); document.getElementById('td-pos').textContent = pctCurto(r.c.pPos) + ' · ' + brl(r.c.saldoPos); el.form.querySelector('.td-barra span').style.width = r.c.pObra + '%'; }
  }

  /* =================================================================
     AVISOS (canto superior direito)
     ================================================================= */
  /* erros de preenchimento, inclusive os que ainda nao viraram aviso: com eles nada aparece como "Aprovado" */
  function errosDe(r) {
    if (!r.c || !U) return [];
    var as = F.sim === 'assoc', x = { etapa: 9, visto: 9, anuais: F.anuais, prova: true, falta: '', v: V, politica: as ? r.c.pol.nome : '', prazoMax: 0 };
    return r.alertas.map(function (a) { return as ? R.avisoAssoc(a, x) : R.avisoTabela(a, x); }).filter(function (a) { return a && a.n === 'err'; });
  }
  function montaAvisos(r) {
    var as = F.sim === 'assoc', visto = F.visto[F.sim], l = [];
    if (r.c && U) {
      var x = { etapa: F.etapa, visto: visto, anuais: F.anuais, prova: F.prova, falta: r.falta, v: V, politica: as ? r.c.pol.nome : '', prazoMax: as ? r.c.pol.prazo : 0 };
      l = r.alertas.map(function (a) { return as ? R.avisoAssoc(a, x) : R.avisoTabela(a, x); }).filter(Boolean);
      if (!as && !r.falta && r.veredito) r.veredito.itens.forEach(function (i) { if (i.id === 'renda' && !i.ok) l.push({ id: 'crenda', n: 'err', et: 2, tit: 'Renda comprometida acima do limite', txt: 'O máximo é ' + brl(i.limite) + ' e a 1ª parcela do pós-obra fica em ' + brl(i.parcela1) + '.', campo: 'renda' }); });
    }
    if (as && simu && simu.chave !== chave(U)) l.push({ id: 'simu', n: 'warn', et: 1, tit: 'A unidade mudou', txt: 'A simulação da CAIXA usou a avaliação da ' + simu.unidade + '.', campo: '', acao: 'fz-refaz', rot: 'Refazer simulação' });
    if (F.trocou) l.push({ id: 'troca' + F.trocou, n: 'casa', et: 0, info: true, tit: 'Valores atualizados', campo: '',
      txt: oculto ? 'A simulação agora usa a ' + codigo() + '.' : codigo() + (temPremio(U) ? (premio === 'sem' ? ' sem prêmio' : ' com prêmio') : '') + ': ' + (as ? 'imóvel de ' + brl(V.valor) + ' e descontos de ' + brl(V.desc) + '.' : 'venda de ' + brl(V.tvalor) + '.') });
    if (as && F.vencMov) l.push({ id: 'mov' + F.vencMov, n: 'info', et: 0, info: true, tit: '1º vencimento alterado', txt: 'Passou para ' + R.dataBr(V.dataVenc1) + ', no mês seguinte ao último sinal.', campo: '' });
    return R.ordena(l.filter(function (a) { return !a.campo || a.campo !== F.dig; }));
  }
  function chaveAviso(a) { return a.id + '|' + a.txt; }
  function desenhaAvisos() {
    var r = calculado, vivos = ((r && r.avisos) || []).filter(function (a) { return avisosFechados.indexOf(chaveAviso(a)) < 0; });
    if (!lado || !document.getElementById('tab-unidades').classList.contains('on')) vivos = [];
    var mostra = F.tudo ? vivos : vivos.slice(0, 3), resto = vivos.length - mostra.length, nomes = PASSOS[F.sim];
    var h = mostra.map(function (a) {
      var fora = a.et && (a.et !== F.etapa || (a.anu ? !F.anuais : F.anuais && a.et === 6 && /^s|^ato/.test(a.campo)));
      var rot = a.rot || (fora ? 'Corrigir em ' + (a.anu ? 'Anuais' : nomes[a.et - 1]) : '');
      return '<div class="td-av ' + a.n + '" role="' + (a.n === 'err' ? 'alert' : 'status') + '"><i>' + sv({ err: 'x', warn: 'alerta', info: 'agenda', casa: 'casa' }[a.n], 15) + '</i><span class="td-av-t"><strong>' + esc(a.tit) + '</strong><span>' + esc(a.txt).replace(/R\$ /g, 'R$\u00a0') + '</span>' +
        (rot ? '<button type="button" class="td-av-a" data-a="' + (a.acao || 'corrige') + '" data-v="' + a.et + '" data-anu="' + (a.anu ? 1 : '') + '" data-campo="' + a.campo + '">' + rot + '</button>' : '') + '</span><button type="button" class="td-av-x" data-a="fecha" data-v="' + esc(chaveAviso(a)) + '" aria-label="Fechar aviso">' + sv('x', 14) + '</button></div>';
    }).join('') + (resto > 0 ? '<button type="button" class="td-av-m" data-a="tudo">' + (resto === 1 ? 'Mais 1 aviso' : 'Mais ' + resto + ' avisos') + '</button>' : '');
    /* avisos so informativos somem sozinhos */
    mostra.forEach(function (a) { var c = chaveAviso(a); if (!a.info || chavesInfo[c]) return; chavesInfo[c] = 1; setTimeout(function () { avisosFechados.push(c); desenhaAvisos(); }, 7000); });
    if (h !== htmlAvisos) { htmlAvisos = h; el.avisos.innerHTML = h; }
  }

  function atualiza() {
    if (!U || !lado) return;
    var r = calcula(); r.avisos = montaAvisos(r); r.erros = errosDe(r); calculado = r;
    desenhaResultado(r); marcaCampos(); marcaSimulacao(r); desenhaAvisos();
  }

  /* =================================================================
     FINANCIAMENTO (mesmo popup do simulador) e scripts sob demanda
     ================================================================= */
  function script(src) {
    return new Promise(function (ok, erro) { var s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = function () { s.remove(); erro(new Error(src)); }; document.head.appendChild(s); });
  }
  function css(href) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.insertBefore(l, document.head.firstChild); }
  function umaVez(f) { var p = null; return function () { return p || (p = f().catch(function (e) { p = null; throw e; })); }; }
  var carregaFinanciamento = umaVez(function () {
    css('assets/financiamento-dividida.css'); css('assets/financiamento.css');
    return Promise.all(['motor-caixa', 'match-prosoluto', 'match', 'financiamento', 'financiamento-pdf', 'financiamento-ui', 'financiamento-popup'].map(function (n) { return script('assets/' + n + '.js'); }));
  });
  var carregaEditor = umaVez(function () { css('https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.snow.css'); return script('https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.min.js'); });

  function abreFinanciamento(modo) {
    carregaFinanciamento().then(function () {
      var o = { tema: 'claro', visual: 'dividida', aoCopiar: aplicaFinanciamento, contexto: { cidade: emp.telaDividida.cidade, empId: emp.telaDividida.simId, empNome: emp.nome, unidade: codigo(), unidadeRotulo: codigo(), unidadeTipo: U.tipoLabel || '',
        avaliacao: U.avaliacao > 0 ? U.avaliacao : 0, venda: V.valor, valorImovel: V.valor, ato: V.ato, renda: V.renda, cliente: V.cliente, corretor: V.corretor } };
      if (modo && simu) { o.respostas = simu.registro.resp; o.seg = simu.registro.seg; o.etapa = modo === 'ver' ? 'resultado' : 1; if (simu.chave === chave(U)) o.avaliacao = simu.registro.imovel.avaliacao; }
      window.FinanciamentoPopup.abrir(o);
    }).catch(function () { window.alert('Não foi possível abrir a simulação de financiamento. Verifique a conexão e tente de novo.'); });
  }
  function aplicaFinanciamento(v, registro) {
    var antes = {}; CAMPOS_SIM.forEach(function (k) { antes[k] = V[k]; });
    var val = { renda: v.renda, financiado: R.r2(v.financiado), subsidio: R.r2(v.subsidio), parcFin: R.r2(v.parcFin) };
    CAMPOS_SIM.forEach(function (k) { V[k] = val[k]; });
    simu = { em: new Date(), chave: chave(U), unidade: codigo(), registro: registro, valores: val, antes: simu ? simu.antes : antes };
    vaiPara(1); F.visto.assoc = Math.max(2, F.visto.assoc); desenhaForm(); atualiza();
  }

  /* ---------- popup "Ver simulação" (HTML em assets/tela-dividida-simulacao.js) ---------- */
  /* o registro guarda respostas e seguradora: juros, prazo e programa saem do mesmo motor da CAIXA */
  function detalheCaixa() {
    var Fz = window.Financiamento, g = simu && simu.registro;
    if (!g || !Fz) return null;
    var s = Fz.simular(g.resp, g.imovel, simu.em);
    if (s.erro) return null;
    var seg = Fz.seguradoraDe(s, g.seg), n = g.resp.nascimento;
    return { sim: s, seg: seg, programa: Fz.programa(s.r), segNome: seg.nome.toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }).replace(/^Caixa/, 'CAIXA'), nascimento: R.dataBr(R.iso(n)) + ' (' + Fz.idadeAnos(n, simu.em) + ' anos)' };
  }
  function desenhaSimulacao() {
    var r = calculado, as = F.sim === 'assoc', cx = el.sim.firstChild, rola = cx.querySelector('.vs-rola'), topo = rola ? rola.scrollTop : 0;
    var Sm = window.TelaDivididaSimulacao, x = { as: as, V: V, U: U, UD: UD, r: r, selo: R.seloFinal(r.falta, r.veredito.final, as ? r.c.pol.nome : '', r.erros), simu: simu, fz: detalheCaixa(), chave: chave(U), aba: el.sim.aba,
      emp: emp, codigo: codigo(), venc1: venc1(), planta: api.planta(U.tipo), selos: selosUnidade(U), compor: composicao, vu: vu, sv: sv, esc: esc };
    if (!cx.firstChild) cx.innerHTML = Sm.cabecalho(x) + '<div class="vs-corpo"></div>';
    else {
      cx.querySelector('.vs-cab .td-selo').outerHTML = Sm.seloHtml(x);
      Array.prototype.forEach.call(cx.querySelectorAll('.vs-abas [data-a="aba"]'), function (b) { var on = b.getAttribute('data-v') === x.aba; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    }
    cx.lastChild.innerHTML = Sm.corpo(x);
    ajustaSimulacao();
    rola = cx.querySelector('.vs-rola'); if (rola) rola.scrollTop = topo;
  }
  /* tudo a vista, sem rolagem: se nao couber na altura da janela, aperta os espacos (.ap) e so depois
     reduz a escala, no maximo ate 75%. A aba Parcelas mantem o aperto, para o popup nao mudar de tamanho */
  function ajustaSimulacao() {
    var n = el.sim, rola = n && n.isConnected && n.querySelector('.vs-rola');
    if (!rola) return;
    var passa = function () { return rola.scrollHeight > rola.clientHeight; };
    n.classList.remove('ap'); rola.style.zoom = '';
    if (!passa()) return;
    n.classList.add('ap');
    for (var z = 100; passa() && z > 75;) rola.style.zoom = (z -= 1) / 100;
  }
  function abreSimulacao() {
    var r = calculado;
    if (el.sim || !r || !r.c || r.falta || !r.veredito) return;
    var volta = document.activeElement, n = el.sim = document.createElement('div');
    n.aba = 'sim'; n.volta = volta;
    n.className = 'td-veu' + (oculto ? ' td-oculto' : '');
    n.innerHTML = '<div class="td-dlg vs" role="dialog" aria-modal="true" aria-label="Simulação completa"></div>';
    desenhaSimulacao();
    document.body.appendChild(n);
    ajustaSimulacao();
    if (window.ResizeObserver) n.solta = window.EmpEfeitos.menuLiquido(n.querySelector('.vs-abas'));   /* mesma bolinha do menu da pagina */
    n.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-a]'), a = b && b.getAttribute('data-a'), v = b && b.getAttribute('data-v');
      if (ev.target === n || a === 'fecha-sim') { fechaSimulacao(); return; }
      if (a === 'pdf') baixaPdf();
      else if (a === 'fz' || a === 'fz-refaz') { fechaSimulacao(); ACOES[a](); }
      else if (a === 'aba' || a === 'carne') {
        if (a === 'aba') n.aba = v; else ACOES.carne(v);
        desenhaSimulacao();
        n.querySelector('[data-a="' + a + '"][data-v="' + v + '"]').focus({ preventScroll: true });
      }
    });
    n.querySelector('.umo-close').focus();
  }
  function fechaSimulacao() { var n = el.sim; if (!n) return; el.sim = null; if (n.solta) n.solta(); n.remove(); if (n.volta && n.volta.isConnected) n.volta.focus({ preventScroll: true }); }
  /* na fase de captura: com a planta ampliada por cima, Esc e Tab sao dela */
  function teclaSimulacao(ev) {
    if (!el.sim || document.querySelector('.lbx.open')) return;
    if (ev.key === 'Escape') { ev.stopPropagation(); fechaSimulacao(); return; }
    if (ev.key !== 'Tab') return;
    var f = el.sim.querySelectorAll('button,[tabindex="0"],a[href]'), a = document.activeElement, fora = !el.sim.contains(a);
    if (ev.shiftKey ? fora || a === f[0] : fora || a === f[f.length - 1]) { ev.preventDefault(); f[ev.shiftKey ? f.length - 1 : 0].focus(); }
  }

  function baixaPdf(b) {
    var m = motor(), r = calculado;
    if (!m.w || !r || !r.c || !(F.sim === 'assoc' ? r.c.pronto : r.c.valor > 0)) return;
    if (!m.w.jspdf || !m.w.jspdf.jsPDF) { window.alert('A biblioteca de PDF ainda está carregando. Tente de novo em alguns segundos.'); return; }
    if (F.sim === 'assoc') estadoAssoc(); else estadoTabela();
    m.w.document.getElementById('b-pdf').click();
  }

  /* =================================================================
     ACOES
     ================================================================= */
  function vaiPara(n) {
    F.etapa = Math.max(1, Math.min(PASSOS[F.sim].length, n)); F.visto[F.sim] = Math.max(F.visto[F.sim], F.etapa);
    F.cal = null; F.anuais = false; F.prova = false; F.dig = null; F.tudo = false; F.trocou = 0; F.vencMov = 0; avisosFechados = [];
  }
  function anda(n, foco) { vaiPara(n); atualizaMotores(); desenhaForm(foco); atualiza(); }
  function atualizaMotores() { mA.liga(); if (F.sim === 'tabela') mT.liga(); }
  function gera(passo) {
    var w = estadoTabela(), min = w.inicioInterm(), lista = [];
    for (var m = w.totalMeses() - w.POL.mesesAntesEntrega; m >= min; m -= passo) lista.push(m);
    if (!lista.length || !(V.tvalor > 0)) return;
    var v = R.r2(V.tvalor * w.POL.intermMax / 100 / lista.length);
    V.interm = lista.reverse().map(function (m) { return { mes: m, valor: v }; });
  }
  function adiciona() {
    var w = estadoTabela(), T = w.totalMeses(), min = w.inicioInterm(), m = Math.max(min, T - w.POL.mesesAntesEntrega), us = V.interm.map(function (r) { return r.mes; });
    if (T <= 0) return;
    while (us.indexOf(m) >= 0 && m > min) m--;
    V.interm.push({ mes: m, valor: 0 });
  }
  var ACOES = {
    recolhe: function () { F.recolhido = !F.recolhido; desenhaDetalhes(); if (!F.mouse) el.det.querySelector('[data-a="recolhe"]').focus({ preventScroll: true }); },
    olho: function () {
      oculto = !oculto;
      try { sessionStorage.setItem('td-oculto', oculto ? '1' : '0'); } catch (e) {}
      el.ev.classList.toggle('td-oculto', oculto);
      desenhaDetalhes(); if (!F.mouse) el.det.querySelector('[data-a="olho"]').focus({ preventScroll: true });
      atualiza(); window.dispatchEvent(new Event('resize'));   /* a barra de filtros se reajusta sem o filtro de premio */
    },
    sim: function (v) { if (v === F.sim) return; F.sim = v; vaiPara(1); atualizaMotores(); desenhaDetalhes(); desenhaForm(); atualiza(); },
    breve: function () { var t = el.res.querySelector('.td-seg.g .tipw'); t.classList.add('show'); clearTimeout(ACOES.breve.t); ACOES.breve.t = setTimeout(function () { t.classList.remove('show'); }, 3000); },
    carne: function (v) { V.fluxoTipo = v; atualiza(); },
    etapa: function (v) { anda(+v, 'corpo'); }, avanca: function () { anda(F.etapa + 1, 'corpo'); }, volta: function () { anda(F.etapa - 1, 'corpo'); },
    cal: function (v) { abreCal(v); }, dia: function (v) { escolheData(v); },
    mes: function (v) { var d = new Date(F.cal.y, F.cal.m + v * (/^dataA\d$/.test(F.cal.k) ? 12 : 1), 1); F.cal.y = d.getFullYear(); F.cal.m = d.getMonth(); desenhaForm(); var b = el.form.querySelector('.td-cal [data-a="mes"][data-v="' + v + '"]'); if (b) b.focus({ preventScroll: true }); },
    semdata: function () { V[F.cal.k] = ''; F.cal = null; desenhaForm(); atualiza(); },
    pol: function (v) { V.politicaId = v; Array.prototype.forEach.call(el.form.querySelectorAll('[data-a="pol"]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === v); }); atualiza(); },
    anuais: function () { F.anuais = !F.anuais; F.cal = null; desenhaForm('corpo'); atualiza(); },
    div: function (v) { V.pctObra = +v; if (V.pctObra === 100) V.ts1 = V.ts2 = V.ts3 = 0; desenhaForm(); atualiza(); },
    /* mesma divisao do simulador, centavo por centavo */
    ent10: function () { if (!(V.tvalor > 0)) return; V.tato = V.tvalor * 3 / 100; var r = V.tvalor * (10 - 3) / 100; V.ts1 = V.ts2 = Math.round(r / 3 * 100) / 100; V.ts3 = Math.round((r - V.ts1 - V.ts2) * 100) / 100; V.qtd = null; atualiza(); },
    soato: function () { V.tato = V.tvalor * 10 / 100; V.ts1 = V.ts2 = V.ts3 = 0; V.qtd = null; atualiza(); },
    'int-mais': function () { adiciona(); desenhaForm(); atualiza(); }, 'int-gera': function (v) { gera(+v); desenhaForm(); atualiza(); },
    'int-tira': function (v) { V.interm.splice(+v, 1); desenhaForm(); atualiza(); }, 'int-limpa': function () { V.interm = []; desenhaForm(); atualiza(); },
    fz: function () { abreFinanciamento(); }, 'fz-ver': function () { abreFinanciamento('ver'); }, 'fz-refaz': function () { abreFinanciamento('refaz'); },
    'fz-desfaz': function () { CAMPOS_SIM.forEach(function (k) { V[k] = simu.antes[k]; }); simu = null; desenhaForm(); atualiza(); },
    limpar: function () { var s = F.sim, rec = F.recolhido; V = zeraValores(); F = zeraForm(); F.sim = s; F.recolhido = rec; simu = null; avisosFechados = []; preencheUnidade(); desenhaForm(); atualiza(); },
    simulacao: abreSimulacao, pdf: baixaPdf,
    corrige: function (v, b) { var c = b.getAttribute('data-campo'), anu = !!b.getAttribute('data-anu'); vaiPara(+v); F.anuais = anu; F.prova = true; desenhaForm(); atualiza(); var i = c && document.getElementById('td-' + c); if (i) i.focus({ preventScroll: true }); },
    fecha: function (v) { avisosFechados.push(v); desenhaAvisos(); }, tudo: function () { F.tudo = true; desenhaAvisos(); }
  };
  function clique(ev) {
    var p = ev.target.closest('[data-premio]');
    if (p) { seleciona(U, p.getAttribute('data-premio')); return; }
    F.mouse = ev.detail > 0;   /* Enter e espaco chegam como clique com detail 0 */
    var b = ev.target.closest('[data-a]');
    /* fechado, o cartao inteiro abre os detalhes; aberto, o cabecalho recolhe */
    if (!b && !ev.target.closest('button,a') && el.det.contains(ev.target) && (F.recolhido || ev.target.closest('.td-det-h')) && !String(window.getSelection())) { ACOES.recolhe(); return; }
    if (b && (b.getAttribute('aria-disabled') !== 'true' || b.getAttribute('data-a') === 'breve')) ACOES[b.getAttribute('data-a')](b.getAttribute('data-v'), b);
  }
  function digita(ev) {
    var t = ev.target, k = t.getAttribute('data-k'), i = t.getAttribute('data-intv');
    if (i !== null) { V.interm[+i].valor = num(t.value); atualiza(); return; }
    if (!k) return;
    var tipo = CAMPOS[k][1];
    F.dig = k;
    if (tipo === 'data') { t.value = R.mascaraData(t.value); var s = R.lerDataBr(t.value); if (s) { V[k] = s; if (k === 'dataVenda') V.qtd = null; } }
    else if (tipo === 'texto') { V[k] = t.value; return; }
    else if (k === 'qtd') { var q = parseInt(t.value, 10); V.qtd = isFinite(q) ? Math.max(0, q) : null; }
    else if (tipo === 'int') { var n = parseInt(t.value, 10); V[k] = isFinite(n) ? Math.max(0, n) : 0; }
    else V[k] = num(t.value);
    if (k === 'valor' || k === 'desc') { var l = R.ligaDesconto(R.r2(U.valorFinal), k, V[k]); V.valor = l.valor; V.desc = l.desc; daUn.valor = daUn.desc = false; }
    else daUn[k] = false;
    atualiza();
  }
  function sai(ev) {
    var t = ev.target, k = t.getAttribute('data-k'), i = t.getAttribute('data-intv');
    if (i !== null && V.interm[+i]) t.value = V.interm[+i].valor ? brl(V.interm[+i].valor) : '';
    if (!k) return;
    F.dig = null;
    setTimeout(function () { if (t.isConnected && t !== document.activeElement && CAMPOS[k][1] !== 'fixo') t.value = valorTxt(k); atualiza(); }, 0);
  }

  /* =================================================================
     LIGA / DESLIGA (>= 1280px)
     ================================================================= */
  function medeTopo() { el.ev.style.setProperty('--td-topo', (el.nav ? el.nav.offsetHeight + 16 : 74) + 'px'); ancorado(); }
  /* com o hero na tela, a roda do mouse sobre as colunas rola a pagina; encaixada, a rolagem e a nativa da coluna.
     Nada de estilo muda aqui: a barra das colunas fica sempre visivel e a pagina nao refaz o layout ao rolar */
  function rolaPagina(ev) { if (ev.ctrlKey || !ev.deltaY) return; ev.preventDefault(); window.scrollBy({ top: ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY, behavior: 'instant' }); }
  function ancorado() {
    var solta = lado && window.scrollY < api.ancora() - 4;
    if (solta === ancorado.solta) return;
    ancorado.solta = solta;
    if (solta) el.grade.addEventListener('wheel', rolaPagina, { passive: false }); else el.grade.removeEventListener('wheel', rolaPagina);
  }
  function arruma(largo) {
    el.ev.classList.toggle('td-largo', largo);
    /* na barra o Book fica so com o icone: livro, para nao repetir a seta do download da tabela */
    var livro = el.guarda.filter(function (n) { return n.matches('.act-book'); })[0], ic = livro && livro.querySelector('svg');
    if (ic) { el.seta = el.seta || ic.outerHTML; ic.outerHTML = largo ? sv('book', 17) : el.seta; }
    el.guarda.forEach(function (n) { (largo ? el.fim : el.acts).appendChild(n); });
  }
  function aplicaVista(modo) {
    lado = modo === 'lado';
    if (!lado) fechaSimulacao();
    el.ev.classList.toggle('td-on', lado); el.ev.classList.toggle('td-oculto', oculto);
    window.unitLadoHtml = linhaUnidade;
    if (lado) { mA.liga(); if (F.sim === 'tabela') mT.liga(); setTimeout(function () { carregaFinanciamento().catch(function () {}); }, 1500); }
    medeTopo(); desenhaAvisos();
  }
  function iniciar(o) {
    api = o; emp = o.emp; esc = o.esc;
    el.ev = document.querySelector('.ev'); el.nav = document.querySelector('.segnav'); el.acts = document.querySelector('.acts'); el.fim = document.getElementById('td-fim');
    el.dir = document.getElementById('td-dir'); el.grade = document.getElementById('td-grade');
    el.dir.innerHTML = '<section class="td-card td-det" aria-label="Detalhes da unidade"></section><section class="td-card td-res" aria-label="Resultado da simulação"></section><section class="td-card td-form" aria-label="Formulário do simulador"></section>' +
      '<div class="td-card td-vazio"><i>' + sv('casa', 24) + '</i><h2>Selecione uma unidade</h2><p>Escolha na lista ao lado para ver os dados e simular.</p></div>';
    el.dir.classList.add('sem-un');
    el.det = el.dir.children[0]; el.res = el.dir.children[1]; el.form = el.dir.children[2];
    el.avisos = document.createElement('div'); el.avisos.className = 'td-avisos'; el.avisos.setAttribute('aria-label', 'Avisos do simulador'); document.body.appendChild(el.avisos);
    /* contagem, book, download e visao: na barra de filtros quando a tela e larga, na linha de acoes nas outras */
    el.guarda = Array.prototype.filter.call(el.acts.children, function (n) { return n.matches('.act-book,.acts-sp,.tipw,.vt,.acts-count'); });
    mq = window.matchMedia('(min-width:1280px)');

    var setView = window.setView, rendeu = window.onUnitsRendered, aba = window.onTabChange;
    window.setView = function (m, b) { aplicaVista(m); setView(m, b); };
    window.onUnitsRendered = function () { if (rendeu) rendeu(); unidadesMudaram(); };
    window.onTabChange = function (id) { if (aba) aba(id); desenhaAvisos(); };
    var troca = function () { arruma(mq.matches); var id = mq.matches ? 'view-btn-lado' : 'view-btn-list'; window.setView(mq.matches ? 'lado' : 'list', document.getElementById(id)); };
    mq.addEventListener('change', troca);

    [el.det, el.res, el.form, el.avisos].forEach(function (n) { n.addEventListener('click', clique); });
    el.form.addEventListener('input', digita);
    el.form.addEventListener('focusout', sai);
    el.form.addEventListener('focusin', function (ev) { if (ev.target.matches('[data-k]')) ev.target.select(); });
    el.form.addEventListener('change', function (ev) { var i = ev.target.getAttribute('data-int'); if (i !== null) { V.interm[+i].mes = +ev.target.value; atualiza(); } });
    /* Enter avanca; numa politica ou divisao ainda nao marcada, o primeiro Enter so marca */
    el.form.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.matches('[data-k],[data-intv],.td-corpo,.td-pols [aria-pressed="true"],.td-div [aria-pressed="true"]') && !ev.repeat && F.etapa < PASSOS[F.sim].length) { ev.preventDefault(); anda(F.etapa + 1, 'campo'); } });
    /* na ultima etapa o Enter abre a simulacao completa; dentro das observacoes ele continua pulando linha */
    el.form.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.repeat && !ev.defaultPrevented && ev.target.matches('.td-corpo') && F.etapa === PASSOS[F.sim].length) { ev.preventDefault(); abreSimulacao(); } });
    document.addEventListener('keydown', teclaSimulacao, true);
    document.addEventListener('mousedown', function (ev) { if (F.cal && !ev.target.closest('.td-cal,[data-a="cal"]')) { F.cal = null; var c = el.form.querySelector('.td-cal'); if (c) c.remove(); marcaCampos(); } });
    document.addEventListener('keydown', function (ev) { if (ev.key !== 'Escape') return; if (F.cal) { var k = F.cal.k; F.cal = null; desenhaForm(); var b = el.form.querySelector('[data-a="cal"][data-v="' + k + '"]'); if (b) b.focus({ preventScroll: true }); } });
    window.addEventListener('scroll', ancorado, { passive: true });
    window.addEventListener('resize', medeTopo);
    window.addEventListener('resize', ajustaSimulacao);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(medeTopo);
    troca();
  }
  return {
    iniciar: iniciar,
    /* clique na lista com a tela dividida: escolhe a unidade em vez de abrir o popup */
    pega: function (u) {
      if (!lado) return false;
      seleciona(u);
      if (window.scrollY < api.ancora() - 4) window.scrollTo({ top: api.ancora(), behavior: 'smooth' });
      return true;
    }
  };
})();
