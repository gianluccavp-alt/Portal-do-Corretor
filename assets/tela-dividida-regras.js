/* ============================================================
   TELA DIVIDIDA - regras puras (sem DOM)
   ------------------------------------------------------------
   Nenhuma conta de politica mora aqui: calculo, veredito e alertas
   vem dos simuladores atuais. Aqui ficam so os valores que a unidade
   preenche, o que falta informar e a traducao dos alertas em avisos.
   ============================================================ */
(function (raiz) {
  'use strict';

  function r2(n) { return Math.round((n || 0) * 100) / 100; }
  function brl(n) { return (isFinite(n) ? n : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' '); }
  /* mesma leitura dos simuladores: "300.000,00", "300000", "R$ 1.234,56" e "1234.56" */
  function num(t) {
    if (typeof t === 'number') return t;
    var s = String(t == null ? '' : t).replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.indexOf('.') >= 0) {
      var p = s.split('.');
      if (p.length > 2 || p[1].length === 3) s = p.join('');
    }
    var v = parseFloat(s);
    return isFinite(v) ? v : 0;
  }

  /* ---------- datas (AAAA-MM-DD, como nos simuladores) ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function data(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
    return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
  }
  function dataBr(s) { var d = data(s); return d ? p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
  function lerDataBr(t) {
    var m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(t || '');
    if (!m) return '';
    var d = new Date(+m[3], m[2] - 1, +m[1]);
    return d.getDate() === +m[1] && d.getMonth() === m[2] - 1 ? iso(d) : '';
  }
  function mascaraData(t) {
    var d = String(t || '').replace(/\D/g, '').slice(0, 8);
    return d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
  }
  function maisDias(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  /* mes seguinte ao da venda, no dia 10 (igual ao simulador) */
  function venc1Sugerido(venda) { var d = data(venda); return d ? iso(new Date(d.getFullYear(), d.getMonth() + 1, 10)) : ''; }

  /* ---------- valores que a unidade preenche ---------- */
  function valoresDaUnidade(u, assoc, tabela) {
    return { valor: r2(assoc), desc: Math.max(0, r2((u.valorFinal || 0) - assoc)), tvalor: r2(tabela), metragem: num(u.area) };
  }
  /* valor do imovel + descontos = Valor Final Com Kit: mexer em um ajusta o outro */
  function ligaDesconto(valorFinal, campo, n) {
    return campo === 'desc' ? { desc: r2(n), valor: Math.max(0, r2(valorFinal - n)) }
                            : { valor: r2(n), desc: Math.max(0, r2(valorFinal - n)) };
  }

  /* ---------- o que falta para ter resultado ---------- */
  function pendencia(sim, v, visto) {
    if (sim === 'assoc') {
      if (!(v.renda > 0)) return 'Informe a renda';
      if (visto >= 7) return '';
      if (!(v.financiado > 0)) return 'Informe o financiamento';
      return v.ato + v.s1 + v.s2 + v.s3 > 0 ? '' : 'Informe a entrada';
    }
    if (!(v.tvalor > 0)) return 'Informe o valor da venda';
    return v.tato + v.ts1 + v.ts2 + v.ts3 > 0 || visto > 4 ? '' : 'Informe a entrada';
  }

  /* ---------- alertas do simulador -> avisos curtos ---------- */
  function limpa(t) {
    return String(t || '').replace(/<[^>]+>/g, '').replace(/&mdash;/g, '—').replace(/&ge;/g, '≥').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function ultimaData(t) { var m = t.match(/\d\d\/\d\d\/\d{4}/g); return m ? m[m.length - 1] : ''; }
  function reais(t) { return t.match(/-?R\$ ?[\d.]+,\d\d/g) || []; }

  /* x = { etapa, visto, anuais, prova, falta, v, politica, prazoMax } */
  /* etiqueta curta que fica no proprio campo com erro */
  function etiqueta(id) {
    return { dia: 'Dia inválido', antes: 'Fora do prazo', venc: 'Fora do prazo', ato: 'Fora do prazo', recursos: 'Acima do valor', extras: 'Acima do saldo', minima: 'Reduza o prazo', tato: 'Abaixo do mínimo', tent: 'Abaixo de 10%', crenda: 'Abaixo do necessário' }[id] ||
      { sf: 'Fora do prazo', af: 'Fora do prazo', ae: 'Fora do prazo', so: 'Fora de ordem', am: 'Acima do limite', sd: 'Falta a data', ad: 'Falta a data' }[id.slice(0, 2)] || '';
  }
  /* entre os campos preenchidos, o de maior valor: e nele que se corrige um excesso */
  function maior(v, ks) { return ks.slice().sort(function (a, b) { return (v[b] || 0) - (v[a] || 0); })[0]; }
  function avisoAssoc(a, x) {
    if (a.n === 'ok') return null;
    var m = /<b>(.*?)<\/b>([\s\S]*)$/.exec(a.t), tit = limpa(m ? m[1] : a.t).replace(/[.,]$/, ''), txt = limpa(m ? m[2] : ''), k;
    var novo = function (id, et, t, d, campo, anu) { return { id: id, n: /^(am\d|minima)$/.test(id) ? 'err' : a.n, et: et, tit: t, txt: d, campo: campo || '', anu: !!anu, tag: etiqueta(id) }; };
    if (/^Selecione um empreendimento/.test(tit)) return null;
    if (/^Informe o valor do im/.test(tit)) return x.visto < 4 ? null : novo('valor0', 4, 'Informe o valor do imóvel', 'Sem ele não dá para calcular o Pro Soluto.', 'valor');
    if (/^Informe a data da proposta/.test(tit)) return novo('datas', 5, 'Informe as datas', 'A venda e o 1º vencimento são obrigatórios.', 'dataVenda');
    if (/^Dia de vencimento/.test(tit)) return novo('dia', 5, 'Dia de vencimento inválido', 'Use dia 5, 10 ou 15.', 'dataVenc1');
    if (/^1º vencimento antes/.test(tit)) return novo('antes', 5, '1º vencimento antes da venda', 'Escolha uma data depois da venda.', 'dataVenc1');
    if (/^1º vencimento fora/.test(tit)) return novo('venc', 5, '1º vencimento fora do prazo', 'São até 120 dias da venda. Data máxima: ' + ultimaData(txt) + '.', 'dataVenc1');
    if (/^Recursos acima/.test(tit)) { k = reais(txt); var passou = num(k[0]) - num(k[1]), c = ['ato', 'fgts', 'financiado'].filter(function (f) { return x.v[f] > 0 && x.v[f] >= passou - 0.01; })[0] || 'valor'; return novo('recursos', { ato: 6, financiado: 2 }[c] || 4, 'Recursos acima do valor do imóvel', 'Banco, subsídio, FGTS e ato somam ' + k[0] + '. O imóvel custa ' + k[1] + '.', c); }
    if (/^Sinais e anuais acima/.test(tit)) { k = maior(x.v, ['s1', 's2', 's3', 'a1', 'a2', 'a3']); return novo('extras', 6, 'Sinais e anuais acima do saldo', 'Passaram ' + (reais(txt)[0] || '') + '. Reduza os sinais ou as anuais.', k, k.charAt(0) === 'a'); }
    if (/^Vencimento do ato/.test(tit)) return novo('ato', 6, 'Data do ato fora do prazo', 'São até 7 dias da venda. Data máxima: ' + ultimaData(txt) + '.', 'ato');
    if ((k = /^Sinal (\d) sem vencimento/.exec(tit))) return x.etapa > 6 || x.prova ? novo('sd' + k[1], 6, 'Sinal ' + k[1] + ' sem data', 'Escolha a data para o valor entrar no fluxo.', 's' + k[1]) : null;
    if ((k = /^Sinal (\d) fora/.exec(tit))) return novo('sf' + k[1], 6, 'Sinal ' + k[1] + ' fora do prazo', 'São até ' + 30 * k[1] + ' dias da venda. Data máxima: ' + ultimaData(txt) + '.', 's' + k[1]);
    if ((k = /^Sinal (\d) maior/.exec(tit))) return novo('so' + k[1], 6, tit, 'Os sinais precisam vir do maior para o menor.', 's' + k[1]);
    if ((k = /^Anual (\d) sem vencimento/.exec(tit))) return !x.anuais || x.prova ? novo('ad' + k[1], 6, 'Anual ' + k[1] + ' sem data', 'Escolha a data para o valor entrar no fluxo.', 'a' + k[1], 1) : null;
    if ((k = /^Anual (\d) fora/.exec(tit))) return novo('af' + k[1], 6, tit, 'As anuais só podem vencer em dezembro, a partir do ano da venda.', 'a' + k[1], 1);
    if ((k = /^Anual (\d) (n|d)/.exec(tit))) return novo('ae' + k[1], 6, tit, txt, 'a' + k[1], 1);
    if ((k = /^Anual (\d) acima/.exec(tit))) return novo('am' + k[1], 6, tit, 'O máximo é ' + reais(txt)[0] + ', metade da renda.', 'a' + k[1], 1);
    if (/^Renda não informada/.test(tit)) return x.visto > 1 ? novo('renda', 1, tit, 'Sem ela, só o % Pro Soluto é avaliado.', 'renda') : null;
    if (/^Parcela do financiamento/.test(tit)) return x.visto > 2 && x.v.financiado > 0 ? novo('parc', 2, 'Parcela do financiamento em branco', 'O comprometimento de renda sai só com a parcela do carnê.', 'parcFin') : null;
    if (x.falta) return null;
    if (/^Parcela abaixo/.test(tit)) { k = reais(txt); return novo('minima', 5, 'Parcela abaixo da mínima', 'O mínimo é ' + k[0] + ' e ficou em ' + k[1] + '. Reduza o prazo.', 'prazo'); }
    if (/^Prazo do Pro Soluto —/.test(tit)) return novo('prazo', 5, 'Prazo acima da política ' + x.politica, 'O máximo é de ' + x.prazoMax + ' meses.', 'prazo');
    if (/^Para entrar na pol/.test(tit)) return novo('exc', 6, 'Falta entrada para a política ' + x.politica, 'Aumente a entrada em cerca de ' + reais(txt)[0] + '.', '');
    if (/ — (Reprovado|Comitê)$/.test(tit)) return null;   /* ja aparece no selo do criterio */
    return novo('x' + tit, 4, tit, txt, '');
  }

  function avisoTabela(a, x) {
    if (a.n === 'ok') return null;
    var m = /<b>(.*?)<\/b>([\s\S]*)$/.exec(a.t), tit = limpa(m ? m[1] : a.t).replace(/[.,]$/, ''), txt = limpa(m ? m[2] : ''), k = reais(txt);
    var novo = function (id, et, t, d, campo) { return { id: id, n: a.n, et: et, tit: t, txt: d, campo: campo || '', tag: etiqueta(id) }; };
    if (/^Selecione um empreendimento/.test(tit)) return null;
    if (/^Informe o valor de venda/.test(tit)) return novo('valor0', 1, 'Informe o valor da venda', 'Sem ele não dá para montar o fluxo.', 'tvalor');
    if (x.falta) return null;
    if (/^Ato não/.test(tit)) return novo('tato', 4, 'Ato não preenchido', 'O mínimo é ' + (/(\d+)%/.exec(txt) || [])[1] + '%, ' + k[0] + '.', 'tato');
    if (/^Ato abaixo/.test(tit)) return novo('tato', 4, 'Ato abaixo do mínimo', 'O mínimo é ' + (/(\d+)%/.exec(txt) || [])[1] + '%, ' + k[0] + '. Você preencheu ' + (txt.match(/[\d.]+,\d\d%/) || [''])[0] + '.', 'tato');
    if (/^Entrada abaixo/.test(tit)) return novo('tent', 4, 'Entrada abaixo de 10%', 'Ato e sinais somam ' + (txt.match(/[\d.]+,\d\d%/) || [''])[0] + '. Faltam ' + k[k.length - 1] + '.', 'ts1');
    var et = { ato: 4, entrada: 4, int: 5, qtd: 5, obra: 3 }[a.c] || 5;
    return novo('t' + tit, et, tit, txt, a.c === 'qtd' ? 'qtd' : '');
  }

  var ORDEM = { err: 0, warn: 1, info: 2, casa: 2 };
  function ordena(l) { return l.map(function (a, i) { return [a, i]; }).sort(function (p, q) { return ORDEM[p[0].n] - ORDEM[q[0].n] || p[1] - q[1]; }).map(function (p) { return p[0]; }); }

  /* selo do resultado: comite aparece como "Reprovado / Comite" em amarelo */
  function selo(final, politica) {
    var fim = politica ? ' na política ' + politica : '';
    return final === 'Aprovado' ? { tom: 'ok', txt: 'Aprovado' + fim } : final === 'Comitê' ? { tom: 'com', txt: 'Reprovado / Comitê' + fim } : { tom: 'nao', txt: 'Reprovado' + fim };
  }

  /* selo que vai para a tela. Com valor invalido nunca sai "Aprovado": o selo diz o que corrigir */
  function seloFinal(falta, final, politica, erros) {
    var e = (erros || []).filter(function (x) { return !/^[sa]d\d$/.test(x.id); })[0], d = (erros || [])[0];
    if (falta && !(e && falta === 'Reveja a entrada')) return { tom: 'pen', txt: falta };
    if (e && (falta || final === 'Aprovado')) return { tom: 'nao', txt: e.tit };
    if (d && final === 'Aprovado') return { tom: 'pen', txt: d.tit };
    return selo(final, politica);
  }

  var api = { r2: r2, brl: brl, num: num, iso: iso, data: data, dataBr: dataBr, lerDataBr: lerDataBr, mascaraData: mascaraData, maisDias: maisDias,
    venc1Sugerido: venc1Sugerido, valoresDaUnidade: valoresDaUnidade, ligaDesconto: ligaDesconto, pendencia: pendencia,
    avisoAssoc: avisoAssoc, avisoTabela: avisoTabela, ordena: ordena, selo: selo, seloFinal: seloFinal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.TelaDivididaRegras = api;
})(this);
