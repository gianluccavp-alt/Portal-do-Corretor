/* ============================================================
   TELA DIVIDIDA - popup "Ver simulação"
   ------------------------------------------------------------
   So monta o HTML do que os motores ja calcularam (associativo,
   tabela direta e CAIXA). Nenhuma conta de politica mora aqui.
   x = { as, V, U, UD, r, selo, simu, fz, aba, emp, codigo, venc1, planta, cadastro, selos, compor, vu, sv, esc }
   ============================================================ */
(function (raiz) {
  'use strict';
  var R = typeof module !== 'undefined' && module.exports ? require('./tela-dividida-regras.js') : raiz.TelaDivididaRegras;
  var brl = R.brl;
  var MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  function pct(n) { return (n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; }
  function pctCurto(n) { return (n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'; }
  function semRs(n) { return brl(n).replace('R$ ', ''); }
  function mesAno(s) { var p = /^(\d{4})-(\d\d)/.exec(s || ''); return p ? MES[p[2] - 1] + '/' + p[1] : '–'; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  /* o financiamento que esta no formulario: 'ok' veio da simulacao desta unidade, 'velha' veio de outra
     unidade ou de outra renda, 'digitado' nao veio (ou foi editado depois) */
  function origem(simu, V, chave) {
    if (!simu || ['financiado', 'subsidio', 'parcFin'].some(function (k) { return R.r2(V[k]) !== R.r2(simu.valores[k]); })) return 'digitado';
    return simu.chave === chave && R.r2(V.renda) === R.r2(simu.valores.renda) ? 'ok' : 'velha';
  }
  /* de onde sai o valor do imovel; a soma fecha sempre no total */
  function partesAssoc(V, c) {
    return [['Financiamento CAIXA', V.financiado, 'fin'], ['Subsídio', V.subsidio, 'sub'], ['Pro Soluto', c.saldoMensais, 'ps'],
      [V.s1 + V.s2 + V.s3 > 0 ? 'Ato e sinais' : 'Ato', V.ato + V.s1 + V.s2 + V.s3, 'ato'], ['Anuais', V.a1 + V.a2 + V.a3, 'anu'], ['FGTS', V.fgts, 'fgts']].filter(function (p) { return p[1] > 0.004; });
  }
  function partesTabela(c) {
    return [['Entrada', c.entrada, 'ato'], ['Intermediárias', c.somaInterm, 'anu'], ['Mensais', c.qtd > 0 ? c.mensal * c.qtd : 0, 'ps'], ['Saldo pós-obra', c.saldoPos, 'fin']].filter(function (p) { return p[1] > 0.004; });
  }
  /* a soma so aparece quando explica exatamente o comprometimento calculado pelo motor */
  function contaRenda(V, c, esca) {
    var ps = esca ? Math.max.apply(null, c.escalonado.faixas.map(function (f) { return f.prazo ? f.parcela : 0; })) : c.linear.parcela, tot = V.parcFin + ps;
    if (!(V.renda > 0) || !(V.parcFin > 0) || Math.abs(tot / V.renda - (esca ? c.crEscal : c.crLinear)) > 0.0001) return '';
    return 'CAIXA ' + semRs(V.parcFin) + ' + Direcional ' + (esca ? 'até ' : '') + semRs(ps) + ' = ' + semRs(tot) + ' por mês';
  }

  function linhas(l) { return '<dl class="vs-l">' + l.filter(Boolean).map(function (p) { return '<div><dt>' + p[0] + '</dt><dd>' + p[1] + '</dd></div>'; }).join('') + '</dl>'; }
  function grande(vezes, valor) { return '<div class="vs-g">' + (vezes ? '<b>' + vezes + 'x</b><span>de</span>' : '') + '<strong>' + valor + '</strong></div>'; }
  function cartao(tit, dir, topo, sub, l, extra) {
    return '<section class="vs-t vs-c"><div class="vs-h"><h3>' + tit + '</h3>' + dir + '</div><div class="vs-topo">' + topo + '<p>' + sub + '</p></div>' + linhas(l) + (extra || '') + '</section>';
  }
  function etq(tom, txt, ico) { return '<span class="td-selo vs-e ' + tom + '">' + (ico || '') + txt + '</span>'; }
  function carne(x, esca) {
    return '<div class="td-seg q" role="group" aria-label="Tipo de carnê">' + [['linear', 'Linear'], ['escalonado', 'Escalonado']].map(function (k) {
      return '<button type="button" data-a="carne" data-v="' + k[0] + '" aria-pressed="' + ((k[0] === 'escalonado') === esca) + '">' + k[1] + '</button>'; }).join('') + '</div>';
  }
  function comData(nome, iso) { return nome + (iso ? ', ' + R.dataBr(iso) : ', sem data'); }

  function unidade(x) {
    var u = x.U, d = x.UD, pl = x.planta, torre = /^BL-?0*(\d+)/i.exec(x.codigo), as = ['Associativo / Investidor', d.vAssoc], tb = ['Tabela direta', d.vTabela];
    var f = [['Andar', u.andar === 0 ? 'Térreo' : u.andar + 'º'], ['Final', x.esc(u.f)], torre && ['Torre', torre[1]], ['Área', x.esc(u.area) + ' m²'],
      d.hideSol ? null : ['Sol', (d.sol === 'Nascente' ? x.sv('sol', 14, '#B9770E') : x.sv('lua', 14, '#2F5597')) + d.sol], x.emp.hideVagas || u.vagas == null ? null : ['Vaga', x.esc(u.vagas)], ['Entrega', mesAno(x.r.c.e.entrega)]];
    /* o cartao mostra o valor preenchido na simulacao; se ele mudou, o preco da unidade continua na composicao */
    var de = x.as ? as : tb, ou = x.as ? tb : as, valor = x.as ? x.V.valor : x.V.tvalor, mudou = R.r2(valor) !== R.r2(de[1]);
    return '<section class="vs-t vs-un"><div class="vs-h"><h3>' + x.esc(x.codigo) + '</h3><span class="vs-ss">' + x.selos + '</span></div>' +
      '<div class="td-as"><div class="vs-k">Valor da simulação</div><div class="td-as-v">' + x.vu(valor) + '</div></div>' +
      (pl ? '<button type="button" class="vs-pl" data-lbx="plantas" data-i="' + pl.i + '" aria-label="Ampliar planta"><img src="' + x.esc(pl.p.img) + '" alt="Planta ' + x.esc(pl.p.title) + '"><span class="td-pl-z">' + x.sv('exp', 14) + '</span></button><div class="vs-tipo">' + x.esc(u.tipoLabel || '') + '</div>' : '') +
      '<div class="vs-f">' + f.filter(Boolean).map(function (p) { return '<span><small>' + p[0] + '</small><strong>' + p[1] + '</strong></span>'; }).join('') + '</div>' +
      '<div><h4>Composição do valor</h4>' + linhas([mudou && [de[0], x.vu(de[1])], [ou[0], x.vu(ou[1])]].concat(x.compor(u))) + '</div></section>';
  }
  function barra(partes, total) {
    return '<section class="vs-t vs-b"><div class="vs-h"><h3>Como o valor é pago</h3><span class="vs-tot">Total ' + total + '</span></div><div class="vs-bar" aria-hidden="true">' +
      partes.map(function (p) { return '<i class="' + p[2] + '" style="flex-grow:' + p[1].toFixed(2) + '"></i>'; }).join('') + '</div><div class="vs-leg">' +
      partes.map(function (p) { return '<div><span><i class="' + p[2] + '"></i>' + p[0] + '</span><strong>' + brl(p[1]) + '</strong></div>'; }).join('') + '</div></section>';
  }
  /* c = [nome, valor, limite, quanto da barra (0 a 1), tom] */
  function politica(x, img, conta, crit, notas) {
    return '<section class="vs-t vs-p">' + img + '<div class="vs-p-c"><div class="vs-h"><h3>' + x.esc(x.selo.txt) + '</h3>' + (conta ? '<span>' + conta + '</span>' : '') + '</div><div class="vs-cr">' + crit.map(function (c) {
      return '<div class="' + c[4] + '"><span>' + c[0] + (c[4] === 'com' ? '<em>Comitê</em>' : c[4] === 'nao' ? '<em>Fora</em>' : '') + '</span><div><strong>' + c[1] + '</strong><small>' + c[2] + '</small></div><i aria-hidden="true"><b style="width:' + Math.round(Math.max(0, Math.min(1, c[3] || 0)) * 100) + '%"></b></i></div>'; }).join('') + '</div>' +
      (notas && notas.length ? '<ul>' + notas.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>' : '') + '</div></section>';
  }
  function cliente(x, nasc) {
    var V = x.V, nao = 'Não informado';
    return '<section class="vs-t vs-cli">' + [['Cliente', x.esc(V.cliente) || nao], ['Renda', V.renda > 0 ? brl(V.renda) : 'Não informada'], nasc && ['Nascimento', nasc], ['Corretor', x.esc(V.corretor) || nao], ['Data da venda', R.dataBr(V.dataVenda)]].filter(Boolean)
      .map(function (p) { return '<div><span>' + p[0] + '</span><strong>' + p[1] + '</strong></div>'; }).join('') + '</section>';
  }

  function caixa(x) {
    var V = x.V, o = x.origem, s = o !== 'digitado' && x.fz;
    if (!s) return cartao('Financiamento CAIXA', etq('pen', 'Digitado'), grande('', V.parcFin > 0 ? brl(V.parcFin) : '–'), V.parcFin > 0 ? 'Parcela informada pelo corretor' : 'Parcela não informada',
      [['Valor financiado', brl(V.financiado)], ['Subsídio', brl(V.subsidio)]],
      x.emp.telaDividida.semFinanciamento ? '' : '<div class="vs-sim"><p>Juros, prazo, programa e seguradora aparecem aqui quando o financiamento é simulado pelo portal.</p><button type="button" class="td-ghost" data-a="fz">' + x.sv('calc', 16) + 'Simular financiamento</button></div>');
    var r = s.sim.r, velha = o === 'velha';
    return cartao('Financiamento CAIXA', velha ? etq('com', 'Desatualizado', x.sv('alerta', 13)) : etq('ok', 'Simulado no portal', x.sv('check', 13)), grande('', brl(V.parcFin)), '1ª parcela. A última é de ' + brl(s.seg.ultima),
      [['Valor financiado', brl(V.financiado)], ['Subsídio', brl(V.subsidio)], ['Prazo e sistema', r.prazo + ' meses, ' + r.sistema], ['Juros', pct(r.jurosNominal) + ' a.a. (efetiva ' + pct(r.jurosEfetivo) + ')'],
        ['Programa', x.esc(s.programa.replace(' · ', ', '))], ['Seguradora', x.esc(s.segNome)], ['Avaliação usada', x.vu(x.simu.registro.imovel.avaliacao)], ['Entrada pela avaliação', brl(s.sim.entrada)]],
      velha ? '<div class="vs-sim velha"><p>' + (x.simu.chave !== x.chave ? 'Esta simulação usou a avaliação da ' + x.esc(x.simu.unidade) + '.' : 'A renda mudou depois desta simulação.') + '</p><button type="button" class="td-ghost" data-a="fz-refaz">' + x.sv('calc', 16) + 'Refazer simulação</button></div>' : '');
  }
  function proSoluto(x, esca) {
    var V = x.V, c = x.r.c, fx = c.escalonado.faixas.filter(function (f) { return f.prazo; });
    var fase = !c.nPre ? 'Todas as parcelas depois das chaves' : !c.nPos ? 'Todas as parcelas antes das chaves' : plural(c.nPre, 'parcela', 'parcelas') + ' antes das chaves e ' + c.nPos + ' depois';
    var ult = c.fluxo.filter(function (p) { return p.n; }).pop();
    return cartao('Pro Soluto Direcional', carne(x, esca), esca ? '<div class="vs-fx">' + fx.map(function (f) { return '<div><span>' + f.prazo + 'x de</span><strong>' + semRs(f.parcela) + '</strong></div>'; }).join('') + '</div>' : grande(c.prazo, brl(c.linear.parcela)), fase,
      [['Saldo do Pro Soluto', brl(c.saldoMensais)], ['Correção de carência', brl(c.correcaoCarencia)], ['Total do carnê', brl(esca ? c.escalonado.total : c.linear.total)],
        V.ato > 0 && [comData('Ato', V.dataAto || V.dataVenda), brl(V.ato)]]
        .concat([1, 2, 3].map(function (n) { return V['s' + n] > 0 && [comData('Sinal ' + n, V['dataS' + n]), brl(V['s' + n])]; }), [1, 2, 3].map(function (n) { return V['a' + n] > 0 && [comData('Anual ' + n, V['dataA' + n]), brl(V['a' + n])]; }),
          [V.fgts > 0 && ['FGTS', brl(V.fgts)], ['Vencimentos', R.dataBr(x.venc1) + (ult ? ' a ' + x.r.w.fmtData(ult.data) : '')]]));
  }
  function corpoAssoc(x) {
    var V = x.V, c = x.r.c, v = x.r.veredito, esca = V.fluxoTipo === 'escalonado', por = {};
    v.itens.forEach(function (i) { por[i.id] = i; });
    var crit = [['ps', '% Pro Soluto', c.pctPS / v.limPS], ['crps', 'C.R. da parcela P.S.', c.crPS / v.limCRPS], esca ? ['cres', 'C.R. (escalonado)', c.crEscal / v.limCR] : ['cr', 'C.R. (linear)', c.crLinear / v.limCR], ['pz', 'Prazo', c.prazo / v.limPz]].map(function (k) {
      var i = por[k[0]]; return [k[1], i.valor, i.limite.replace(' meses', ''), k[2], i.st === 'Aprovado' ? 'ok' : i.st === 'Comitê' ? 'com' : 'nao']; });
    return barra(partesAssoc(V, c), x.vu(V.valor)) + '<div class="vs-2">' + caixa(x) + proSoluto(x, esca) + '</div>' +
      politica(x, '<img src="assets/img/politicas/' + x.esc(c.pol.id) + '.webp" alt="Política ' + x.esc(c.pol.nome) + '">', contaRenda(V, c, esca), crit) + cliente(x, x.origem !== 'digitado' && x.fz ? x.fz.nascimento : '');
  }
  function corpoTabela(x) {
    var V = x.V, c = x.r.c, w = x.r.w, por = {}, ini = w.inicioMensais(), P = c.valor / 100, falhas = [];
    x.r.veredito.itens.forEach(function (i) { por[i.id] = i; if (!i.ok && ['ato', 'entrada', 'intermMax', 'renda'].indexOf(i.id) < 0) falhas.push(x.esc(i.label) + (i.grave ? '' : ' (comitê)')); });
    var sinais = [V.ts1, V.ts2, V.ts3], tom = function (id) { return !por[id] || por[id].ok ? 'ok' : por[id].grave ? 'nao' : 'com'; };
    var obra = cartao('Período de obra', etq('pen', pctCurto(c.pObra) + ' do valor'), c.qtd > 0 ? grande(c.qtd, brl(c.mensal)) : grande('', 'Sem mensais'), c.qtd > 0 ? 'Mensais de ' + w.rotuloMes(ini) + ' a ' + w.rotuloMes(ini + c.qtd - 1) : 'Entrada e pós-obra',
      [['Total do período', brl(c.totalObra)], [comData('Ato', V.dataVenda), brl(V.tato)]].concat(sinais.some(function (s) { return s > 0; }) ? sinais.map(function (s, i) { return s > 0 && ['Sinal ' + (i + 1) + ', ' + w.fmtData(w.dataDoIndice(i + 1)), brl(s)]; }) : [['Sinais', 'Sem sinais']],
        [['Entrada total', brl(c.entrada) + ' (' + pctCurto(c.entrada / P) + ')'], ['Intermediárias', V.interm.length ? V.interm.length + ' somando ' + brl(c.somaInterm) : 'Sem intermediárias']]));
    var pos = c.saldoPos > 0.004 ? cartao('Pós-obra', etq('pen', pctCurto(c.pPos) + ' do valor'), grande(w.POL.prazoPosObra, brl(w.calcFinanciamento(c.saldoPos).parcela1)), 'Mais IPCA, a partir de ' + w.rotuloMes(w.totalMeses() + 1),
      [['Saldo pós-obra', brl(c.saldoPos)], ['Juros', pct(w.FIN.taxaAA * 100) + ' a.a.'], ['Seguros', 'MIP e DFI incluídos'], ['Entrega', mesAno(c.e.entrega)], c.m2 > 0 && ['Valor por m²', x.vu(c.m2)]])
      : cartao('Pós-obra', etq('pen', '0% do valor'), grande('', 'Sem saldo'), 'A unidade é quitada no período de obra', [['Entrega', mesAno(c.e.entrega)], c.m2 > 0 && ['Valor por m²', x.vu(c.m2)]]);
    var am = w.atoMinAtual(), pa = V.tato / P, pe = c.entrada / P, pi = c.somaInterm / P, cr = por.renda && V.renda > 0 && por.renda.parcela1 >= 0 ? por.renda.parcela1 / V.renda * 100 : null;
    return barra(partesTabela(c), x.vu(c.valor)) + '<div class="vs-2">' + obra + pos + '</div>' +
      politica(x, '', cr > 0 ? 'Pós-obra ' + semRs(por.renda.parcela1) + ' = ' + pct(cr) + ' da renda' : '', [['Ato', pct(pa), 'mín. ' + am + '%', pa / am, tom('ato')], ['Entrada', pct(pe), 'mín. ' + w.POL.entradaTotal + '%', pe / w.POL.entradaTotal, tom('entrada')],
        ['Intermediárias', pct(pi), 'máx. ' + w.POL.intermMax + '%', pi / w.POL.intermMax, tom('intermMax')], cr === null ? ['C.R. da parcela', '–', 'informe a renda', 0, 'ok'] : ['C.R. da parcela', pct(cr), 'máx. ' + w.FIN.comprometimentoMax + '%', cr / w.FIN.comprometimentoMax, tom('renda')]], falhas) + cliente(x, '');
  }

  function parcelas(x) {
    var r = x.r, c = r.c, V = x.V, w = r.w, l, cab, lado, d = function (k, v) { return '<div><span>' + k + '</span><strong>' + v + '</strong></div>'; };
    /* sem data, o sinal ou a anual ainda nao entra no fluxo do simulador */
    var noFluxo = function (k, dt) { return [1, 2, 3].some(function (n) { return V[k + n] > 0 && V[dt + n]; }); };
    if (x.as) {
      var esca = V.fluxoTipo === 'escalonado', f = w.somaFases(c, esca), fora = [V.ato > 0 && 'ato', noFluxo('s', 'dataS') && 'sinais', noFluxo('a', 'dataA') && 'anuais'].filter(Boolean).join(', ').replace(/, (\w+)$/, ' e $1');
      cab = ['#', 'Vencimento', 'Parcela', 'Fase', esca ? 'Escalonado' : 'Linear'];
      l = c.fluxo.map(function (p) { return [p.n || '–', w.fmtData(p.data), p.tipo, p.fase === '-' ? '–' : p.fase, brl((esca ? p.psEsc : p.psLin) + p.extra)]; });
      lado = '<h3>Carnê Pro Soluto</h3>' + carne(x, esca) + (c.nPre ? d('Antes das chaves, ' + plural(c.nPre, 'parcela', 'parcelas'), brl(f.pre)) : '') + (c.nPos ? d('Depois das chaves, ' + plural(c.nPos, 'parcela', 'parcelas'), brl(f.pos)) : '') + '<hr>' + d('Total do carnê Pro Soluto', brl(esca ? c.escalonado.total : c.linear.total)) + (f.extra > 0 ? d(fora.charAt(0).toUpperCase() + fora.slice(1) + ', à parte', brl(f.extra)) : '');
    } else {
      cab = ['#', 'Vencimento', 'Parcela', '% do valor', 'Valor'];
      l = w.linhas(c).map(function (p, i) { return [i + 1, w.fmtData(w.dataDoIndice(p.k)), p.tipo, pct(p.valor / c.valor * 100), brl(p.valor)]; });
      if (c.saldoPos > 0) l.push([l.length + 1, 'a partir de ' + w.rotuloMes(w.totalMeses() + 1), 'Saldo pós-obra (' + w.labelParcelaPos(c) + ')', pct(c.pPos), brl(c.saldoPos)]);
      lado = '<h3>Fluxo completo</h3>' + partesTabela(c).map(function (p) { return d(p[2] === 'ps' ? plural(c.qtd, 'mensal', 'mensais') : p[0], brl(p[1])); }).join('') + '<hr>' + d('Total da unidade', x.vu(c.valor));
    }
    return '<div class="vs-par"><aside class="vs-t">' + lado + '</aside><div class="td-dlg-c" tabindex="0" role="region" aria-label="Lista de parcelas"><table><thead><tr>' + cab.map(function (t) { return '<th scope="col">' + t + '</th>'; }).join('') + '</tr></thead><tbody>' +
      l.map(function (t) { return '<tr><td>' + t.join('</td><td>') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }

  /* so linhas em branco nao viram cartao de observacoes */
  function temObs(h) { return /<img/i.test(h || '') || !!String(h || '').replace(/<[^>]*>|&nbsp;|\s/g, ''); }
  function seloHtml(x) {
    return '<span class="td-selo ' + x.selo.tom + '">' + ({ ok: x.sv('check', 14), nao: x.sv('x', 14), com: x.sv('alerta', 15) }[x.selo.tom] || '') + x.esc(x.selo.txt) + '</span>';
  }
  /* cabecalho e corpo separados: o cabecalho fica parado ao trocar de aba, para a bolinha de vidro deslizar */
  function cabecalho(x) {
    var aba = function (k, t) { return '<button type="button" class="' + (x.aba === k ? 'on' : '') + '" data-a="aba" data-v="' + k + '" aria-pressed="' + (x.aba === k) + '">' + t + '</button>'; };
    return '<header class="vs-cab"><div><div class="vs-cab-t"><h2>Simulação completa</h2>' + seloHtml(x) + '</div><p>' + x.esc(x.emp.nome) + ', ' + (x.as ? 'Associativo' : 'Tabela direta') + '</p></div>' +
      '<div class="td-seg g vs-abas" role="group" aria-label="O que mostrar">' + aba('sim', 'Simulação') + aba('par', 'Parcelas') + '</div><button type="button" class="td-prim" data-a="pdf">' + x.sv('down') + 'Baixar PDF</button><button type="button" class="umo-close" data-a="fecha-sim" aria-label="Fechar">' + x.sv('x', 18) + '</button></header>';
  }
  function corpo(x) {
    x.origem = origem(x.simu, x.V, x.chave);
    return x.aba === 'par' ? parcelas(x) : '<div class="vs-rola" tabindex="0" role="region" aria-label="Dados da simulação"><div class="vs-lado">' + unidade(x) + (temObs(x.V.obsHtml) ? '<section class="vs-t vs-obs"><h3>Observações no PDF</h3><div>' + x.V.obsHtml + '</div></section>' : '') + '</div><div class="vs-dir">' + (x.as ? corpoAssoc(x) : corpoTabela(x)) + '</div></div>';
  }

  var api = { cabecalho: cabecalho, corpo: corpo, seloHtml: seloHtml, origem: origem, partesAssoc: partesAssoc, partesTabela: partesTabela, contaRenda: contaRenda, temObs: temObs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.TelaDivididaSimulacao = api;
})(this);
