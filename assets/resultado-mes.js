/* ============================================================
   RESULTADO DO MES - regras de negocio (sem DOM)
   ------------------------------------------------------------
   Cruza as abas VENDAS REGIONAL (historico) e VENDAS REGIONAL 2.0
   (confirmadas do ano) e monta os numeros da pagina
   /resultado-mes. Regras combinadas com o comercial em 2026-11-24:
   - Mes da venda: com Data Confirmacao 2.0 -> mes dela;
     sem ela -> mes da Data da venda.
   - Fases: de Proposta Aprovada em diante, pela lista FASES_CONTAM
     (2026-11-30). Qualquer outra fica fora.
   - Venda com check comercial E facilitada comecou facilitada e
     virou comercial: conta como COMERCIAL.
   Regras de 2026-11-25:
   - Assinatura vem do relatorio D4Sign SPI (envios de PCV), cruzado
     pela OP: o envio NAO cancelado mais recente decide. Assinado =
     Finalizado OU "Cliente assinou?" marcado, mesmo faltando as outras
     assinaturas. So cancelados = cancelado; nenhum envio = sem envio.
     Venda anterior ao primeiro envio do relatorio (18/09/2025) sem
     envio usa o campo "Cliente assinou PCV" dos relatorios de venda:
     com data = assinado; vazio = nao assinado.
   - Periodo: mes ('2026-11'), trimestre ('2026-T4'), ano ('2026') ou
     dias corridos ('2026-11-22..2026-12-21', com as duas pontas dentro).
     Varios meses escolhidos (2026-11-26) = '2026-09+2026-11': soma tudo.
   - FID preenchido (numero) = aprovado; vazio = pendente.
   - Pendencias (assinatura, FID, sinal) olham todas as vendas do mes,
     com ou sem Data Confirmacao 2.0.
   - Imobiliaria: "CANAL IMOB" = Canal Imob; "VENDAS SPI" (Direcional e
     Riva) e "DDS SPI" (2026-12-11) = House. O resto so aparece em "Todas".
   - Contrato distratado (coluna "Oportunidade: Status Contrato") nao
     conta, mesmo que a fase continue "Fechado e ganho" (2026-11-27).
   Regras de 2026-11-30 (marcacoes do comercial, guardadas na aba
   "Marcacoes" da planilha):
   - "Ato pago, nao vinculado": conta como sinal pago ate o sistema mostrar
     boleto/PIX ou cartao; ai vale a tag normal "Pago".
   - RTC (venda refeita, ja contou no passado): aparece so na lista de OPs;
     fica fora de todos os numeros e das pendencias.
   - Cidade vem do cadastro do empreendimento (coluna "Cidade"), com as
     excecoes do comercial em CIDADES_EXCECAO (2026-12-11).
   Regras de 2026-12-01:
   - Ranking por corretor: mesma regra do de imobiliarias (maior VGV). A
     equipe mostrada e aquela em que o corretor mais vendeu no periodo.
   - Gerente regional vem da coluna "Gerente regional" dos relatorios e
     Diretor de vendas, da coluna "Diretor de vendas".
   Regras de 2026-12-11 (regional comercial inteira: SPC, SPI e RJ):
   - Regional comercial = regional do empreendimento + Unidade de Negocio do
     empreendimento (Direcional ou Riva): 'SPC-Riva' etc. Sem um dos dois, a venda
     so aparece com o filtro vazio.
   - House = equipes "VENDAS SPI/SPC/RJ" (Direcional e Riva) e "DDS SPI/SPC/RJ";
     Canal Imob = "CANAL IMOB" (inclui RJGC).
   Funciona no navegador (window.ResultadoMes) e no Node (testes).
   ============================================================ */
(function (raiz) {
  'use strict';

  var COLUNAS = {
    venda: 'Data da venda',
    fase: 'Fase',
    unidade: 'Identificador',
    emp: 'Empreendimento',
    nome: 'Nome da oportunidade',
    imob: 'Imobiliária',
    corretor: 'Contato Corretor Proprietario',
    pcv: 'Cliente assinou PCV',
    conf: 'Data Confirmação Venda 2.0',
    boleto: 'Boleto/PIX Pago',
    cartao: 'Cartão Pago',
    valor: 'Valor Real de Venda',
    ranking: 'Ranking',
    comercial: 'Venda Comercial?',
    facilitada: 'Venda facilitada',
    origem: 'Origem da Conta',
    fid: 'FID',
    contrato: 'Oportunidade: Status Contrato',
    secretaria: 'Data 1º envio secretaria',
    gerente: 'Gerente regional',
    diretor: 'Diretor de vendas',
    regional: 'Regional comercial',
    marca: 'Unidade de Negócio',
    cidade: 'Cidade'
  };

  var D4_INICIO = '2025-09-18';

  var COLUNAS_D4 = {
    op: 'Envio D4Sign: Oportunidade',
    status: 'Envio D4Sign: Status',
    cliente: 'Envio D4Sign: Cliente assinou?',
    criado: 'Envio D4Sign: Data de criação'
  };

  /* Cidade vem do cadastro do empreendimento (coluna "Cidade"). Excecoes do comercial
     (2026-11-27): o cadastro esta errado na BNDU V (diz Belo Horizonte) e o comercial
     mantem a Reserva Antonieta em Campinas (o cadastro diz Limeira). */
  var CIDADES_EXCECAO = {
    'Compra e Venda de Bens Imóveis V - BNDU SPI': 'Ribeirão Preto',
    'Reserva Antonieta': 'Campinas'
  };

  /* Filtro "Regional comercial" (2026-12-11): regional do empreendimento + marca
     (Unidade de Negocio do empreendimento). */
  var REGIOES = [
    { id: 'SPC', titulo: 'SP Capital', sf: 'SP CAPITAL' },
    { id: 'SPI', titulo: 'SP Interior', sf: 'SP INTERIOR' },
    { id: 'RJ', titulo: 'Rio de Janeiro', sf: 'RJ' }
  ];
  var MARCAS = ['Direcional', 'Riva'];
  var REGIONAIS = [];
  REGIOES.forEach(function (r) {
    MARCAS.forEach(function (m) { REGIONAIS.push({ id: r.id + '-' + m, rotulo: r.id + ' ' + m, regional: r.id }); });
  });

  /* So contam estas fases (lista do comercial, 2026-11-30). Fase que nao
     estiver aqui fica fora, inclusive uma nova criada no Salesforce.
     Fora de proposito: Cancelado, Reprovado, Rejeitado, Fechado e perdido e
     Distratado. As recusas internas (Comissoes, SAFI, Pro Soluto) contam. */
  var FASES_CONTAM = [
    'Proposta Aprovada',
    'Enviado Aprovação Comissões', 'Reprovado Comissões', 'Aprovado Comissões',
    'Análise SAFI', 'Aprovado SAFI', 'Rejeitado SAFI',
    'Enviado Aprovação Pró Soluto', 'Aprovado Pró Soluto', 'Rejeitado Pro Soluto',
    'Contrato gerado', 'Contrato comunicado', 'Contrato com pendência comercial',
    'Enviado para Aprovação', 'Repassado', 'Fechado e ganho', 'Em cessão'
  ].map(semAcento);

  /* sem acento e em minusculas: o Salesforce alterna "Pró" e "Pro" */
  function semAcento(v) { return String(v).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  function texto(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function sim(v) {
    if (v === true) return true;
    var t = texto(v).toLowerCase();
    return t === 'true' || t === 'sim' || t === 'verdadeiro' || t === '1';
  }
  function numero(v) {
    if (typeof v === 'number') return v;
    var t = texto(v).replace(/[^\d,.-]/g, '');
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    var n = Number(t);
    return isFinite(n) ? n : 0;
  }
  /* aceita '2026-11-23', '2026-11-23T10:00' e '23/11/2026' */
  function dataIso(v) {
    var t = texto(v);
    var m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return '';
  }

  /* 'yyyy-MM-ddTHH:mm' quando a celula traz horario; senao so a data */
  function dataHora(v) {
    var m = texto(v).match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
    return m ? m[0] : dataIso(v);
  }

  function faseConta(fase) { return FASES_CONTAM.indexOf(semAcento(texto(fase))) >= 0; }

  function chaveOp(nome, unidade, emp) {
    var m = texto(nome).match(/OP-\d+/i);
    return m ? m[0].toUpperCase() : [texto(unidade), texto(emp), texto(nome)].join('|');
  }

  function nomeCliente(nome) {
    var m = texto(nome).match(/Cliente:\s*(.+)$/i);
    return m ? m[1].trim() : '';
  }

  var MINUSCULAS = ['de', 'do', 'da', 'dos', 'das', 'e'];
  /* 'DUQUE DE CAXIAS' e 'Duque de Caxias' viram o mesmo nome */
  function nomeDeCidade(v) {
    return texto(v).toLowerCase().split(/\s+/).filter(Boolean).map(function (p, i) {
      return i && MINUSCULAS.indexOf(p) >= 0 ? p : p.charAt(0).toUpperCase() + p.slice(1);
    }).join(' ');
  }

  function cidadeDe(emp, cidadeCadastro) {
    return CIDADES_EXCECAO[texto(emp)] || nomeDeCidade(cidadeCadastro) || 'Outras';
  }

  /* 'SP CAPITAL' + 'Riva' -> 'SPC-Riva'; faltando um dos dois, '' */
  function regionalDe(regionalSf, marca) {
    var r = REGIOES.filter(function (x) { return x.sf === texto(regionalSf).toUpperCase(); })[0];
    var m = MARCAS.filter(function (x) { return x.toLowerCase() === texto(marca).toLowerCase(); })[0];
    return r && m ? r.id + '-' + m : '';
  }

  function canalDe(imob) {
    var t = texto(imob).toUpperCase();
    if (t.indexOf('CANAL IMOB') >= 0) return 'canal';
    if (/(VENDAS|DDS) (SPI|SPC|RJ)\b/.test(t)) return 'house';
    return '';
  }

  /* linha crua (array) + cabecalho -> objeto com os campos usados */
  function lerLinha(cab, linha) {
    var o = {};
    Object.keys(COLUNAS).forEach(function (k) {
      var i = cab.indexOf(COLUNAS[k]);
      o[k] = i >= 0 ? linha[i] : '';
    });
    var conf = dataIso(o.conf);
    var venda = dataIso(o.venda);
    var comercial = sim(o.comercial);
    var facilitada = sim(o.facilitada);
    var op = texto(o.nome).match(/OP-\d+/i);
    return {
      chave: chaveOp(o.nome, o.unidade, o.emp),
      op: op ? op[0].toUpperCase() : texto(o.nome),
      cliente: nomeCliente(o.nome),
      fid: texto(o.fid),
      fidOk: !!texto(o.fid),
      assinatura: '',
      secretaria: dataIso(o.secretaria),
      rtc: false, rtcEm: '', naoVinculado: false, atoEm: '',
      cidade: cidadeDe(o.emp, o.cidade),
      regional: regionalDe(o.regional, o.marca),
      regiao: regionalDe(o.regional, o.marca).split('-')[0],
      canal: canalDe(o.imob),
      venda: venda,
      conf: conf,
      fase: texto(o.fase),
      distratado: /distrat/i.test(texto(o.contrato)),
      unidade: texto(o.unidade),
      emp: texto(o.emp),
      imob: texto(o.imob),
      corretor: texto(o.corretor),
      gerente: texto(o.gerente),
      diretor: texto(o.diretor),
      pcv: dataIso(o.pcv),
      boleto: sim(o.boleto),
      cartao: sim(o.cartao),
      valor: numero(o.valor),
      ranking: texto(o.ranking),
      origem: texto(o.origem),
      tipo: comercial || !facilitada ? 'comercial' : 'facilitada',
      facilitada: facilitada,
      virouComercial: comercial && facilitada
    };
  }

  /* Junta as duas abas pela OP. O relatorio principal pode repetir a mesma OP
     (uma linha por contrato); fica uma so. A aba 2.0 completa a data de
     confirmacao quando o principal ainda nao tem e traz OPs que faltarem. */
  function cruzar(abas) {
    var porChave = {};
    var ordem = [];
    (abas || []).forEach(function (aba, idx) {
      var cab = (aba.cabecalho || []).map(texto);
      (aba.linhas || []).forEach(function (linha) {
        var v = lerLinha(cab, linha);
        var atual = porChave[v.chave];
        if (!atual) { porChave[v.chave] = v; ordem.push(v.chave); return; }
        if (!atual.conf && v.conf) atual.conf = v.conf;
        if (!atual.pcv && v.pcv) atual.pcv = v.pcv;
        if (!atual.fid && v.fid) { atual.fid = v.fid; atual.fidOk = true; }
        if (!atual.gerente && v.gerente) atual.gerente = v.gerente;
        if (!atual.diretor && v.diretor) atual.diretor = v.diretor;
        if (v.distratado) atual.distratado = true;
        if (v.boleto) atual.boleto = true;
        if (v.cartao) atual.cartao = true;
        if (idx === 0 && !atual.valor && v.valor) atual.valor = v.valor;
      });
    });
    return ordem.map(function (k) { return porChave[k]; });
  }

  function classificar(v) {
    v.mesConta = (v.conf || v.venda).slice(0, 7);
    v.dataConta = v.conf || v.venda;
    v.pelaConfirmacao = !!v.conf;
    v.confirmada = !!v.conf;
    v.sinalPago = v.boleto || v.cartao;
    return v;
  }

  /* aba "Envios D4Sign" -> { 'OP-1': envio que vale | null (todos cancelados) }.
     Vale o envio nao cancelado mais recente; na mesma data, o Finalizado e,
     empatando, o de horario mais tarde. */
  function envioQueVale(aba) {
    var cab = (aba.cabecalho || []).map(texto);
    var idx = {};
    Object.keys(COLUNAS_D4).forEach(function (k) { idx[k] = cab.indexOf(COLUNAS_D4[k]); });
    var porOp = {};
    (aba.linhas || []).forEach(function (l) {
      var m = texto(l[idx.op]).match(/OP-\d+/i);
      if (!m) return;
      var k = m[0].toUpperCase();
      (porOp[k] || (porOp[k] = [])).push({
        status: texto(l[idx.status]).toLowerCase(),
        cliente: sim(l[idx.cliente]),
        criado: texto(l[idx.criado])
      });
    });
    var saida = {};
    Object.keys(porOp).forEach(function (k) {
      var vivos = porOp[k].filter(function (e) { return e.status !== 'cancelado'; })
        .sort(function (a, b) {
          return dataIso(b.criado).localeCompare(dataIso(a.criado)) ||
            (b.status === 'finalizado') - (a.status === 'finalizado') ||
            dataHora(b.criado).localeCompare(dataHora(a.criado));
        });
      saida[k] = vivos[0] || null;
    });
    return saida;
  }

  /* -> { 'OP-1': 'assinado' | 'aguardando' | 'cancelado' } */
  function lerD4sign(aba) {
    var envios = envioQueVale(aba);
    var saida = {};
    Object.keys(envios).forEach(function (k) {
      var e = envios[k];
      saida[k] = !e ? 'cancelado' : e.status === 'finalizado' || e.cliente ? 'assinado' : 'aguardando';
    });
    return saida;
  }

  /* -> { 'OP-1': 'yyyy-MM-dd[THH:mm]' } criacao do envio que vale */
  function criacaoD4sign(aba) {
    var envios = envioQueVale(aba);
    var saida = {};
    Object.keys(envios).forEach(function (k) {
      if (envios[k]) saida[k] = dataHora(envios[k].criado);
    });
    return saida;
  }

  function tipoPeriodo(p) {
    if (p.indexOf('..') >= 0) return 'dias';
    if (p.indexOf('+') >= 0) return 'multi';
    if (/^\d{4}$/.test(p)) return 'ano';
    return /^\d{4}-T[1-4]$/.test(p) ? 'tri' : 'mes';
  }
  /* os ultimos n dias corridos, contando hoje ('yyyy-MM-dd') */
  function ultimosDias(hoje, n) {
    var d = new Date(hoje + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - (n - 1));
    return d.toISOString().slice(0, 10) + '..' + hoje;
  }
  /* meses 'yyyy-MM' que um periodo de dias ou de varios meses toca */
  function mesesDoPeriodo(p) {
    if (tipoPeriodo(p) !== 'dias') return p.split('+');
    var pontas = p.split('..');
    var fim = pontas[1].slice(0, 7);
    var d = new Date(pontas[0].slice(0, 7) + '-01T00:00:00Z');
    var meses = [];
    for (var m = pontas[0].slice(0, 7); m <= fim; m = d.toISOString().slice(0, 7)) {
      meses.push(m);
      d.setUTCMonth(d.getUTCMonth() + 1);
    }
    return meses;
  }
  /* periodo do tipo pedido que contem o mes 'yyyy-MM' */
  function periodoDe(mes, tipo) {
    if (tipo === 'ano') return mes.slice(0, 4);
    if (tipo === 'tri') return mes.slice(0, 4) + '-T' + Math.ceil(Number(mes.slice(5, 7)) / 3);
    return mes;
  }
  function noPeriodo(mes, p) {
    if (!mes) return false;
    if (tipoPeriodo(p) === 'multi' || tipoPeriodo(p) === 'dias') return mesesDoPeriodo(p).indexOf(mes) >= 0;
    return periodoDe(mes, tipoPeriodo(p)) === p;
  }

  /* Junta as respostas de varios meses ANTES das regras: a OP que vier em duas
     respostas e unificada pelo cruzar, como no trimestre. Se um mes vier sem
     D4Sign, a assinatura fica desconhecida (nunca "Nao enviado" por engano). */
  function juntarRespostas(respostas, periodo) {
    function juntar(tabelas) {
      var porNome = {};
      var saida = [];
      tabelas.forEach(function (t) {
        var chave = JSON.stringify([t.aba || '', t.cabecalho]);
        var alvo = porNome[chave];
        if (!alvo) {
          alvo = porNome[chave] = { aba: t.aba, cabecalho: t.cabecalho, linhas: [] };
          saida.push(alvo);
        }
        alvo.linhas = alvo.linhas.concat(t.linhas || []);
      });
      return saida;
    }
    /* a aba principal de todos os meses vem antes da aba 2.0 */
    var abas = [];
    respostas.forEach(function (r) {
      (r.abas || []).forEach(function (a, i) { (abas[i] || (abas[i] = [])).push(a); });
    });
    var temD4 = respostas.every(function (r) { return r.d4sign && r.d4sign.linhas; });
    var temMarcas = respostas.every(function (r) { return !!r.marcas; });
    return {
      ok: true,
      marcas: temMarcas ? respostas.reduce(function (m, r) { return Object.assign(m, r.marcas); }, {}) : null,
      mes: periodo,
      meses: respostas[0].meses,
      atualizadoEm: respostas.map(function (r) { return r.atualizadoEm || ''; }).sort()[0],
      intervaloMinutos: respostas[0].intervaloMinutos,
      baseAutomatica: respostas[0].baseAutomatica || '',
      abas: abas.reduce(function (lista, grupo) { return lista.concat(juntar(grupo)); }, []),
      d4sign: temD4 ? juntar(respostas.map(function (r) { return { cabecalho: r.d4sign.cabecalho, linhas: r.d4sign.linhas }; }))[0] : null
    };
  }

  /* d4sign ausente (Web App antigo): assinatura fica '' (desconhecida) */
  function vendasDoMes(abas, mes, d4sign, marcas) {
    var dias = tipoPeriodo(mes) === 'dias' ? mes.split('..') : null;
    var envios = d4sign && d4sign.linhas ? lerD4sign(d4sign) : null;
    var criacoes = d4sign && d4sign.linhas ? criacaoD4sign(d4sign) : {};
    var lista = cruzar(abas)
      .filter(function (v) { return !v.distratado && faseConta(v.fase); })
      .map(classificar)
      .filter(function (v) {
        if (!dias) return noPeriodo(v.mesConta, mes);
        return v.dataConta >= dias[0] && v.dataConta <= dias[1];
      })
      .map(function (v) {
        if (!envios) return v;
        var e = envios[v.op];
        v.d4Criado = criacoes[v.op] || '';
        if (e) v.assinatura = e;
        else if (v.venda && v.venda < D4_INICIO) v.assinatura = v.pcv ? 'assinado' : 'nao_assinado';
        else v.assinatura = 'sem_envio';
        return v;
      })
      .sort(function (a, b) { return b.dataConta.localeCompare(a.dataConta) || a.op.localeCompare(b.op); });
    return aplicarMarcas(lista, marcas);
  }

  /* marcas: { 'OP-1': { ato: 'yyyy-MM-dd HH:mm', rtc: '...' } }; vazio = sem marca */
  function aplicarMarcas(vendas, marcas) {
    vendas.forEach(function (v) {
      var m = (marcas && marcas[v.op]) || {};
      v.rtcEm = m.rtc || '';
      v.rtc = !!m.rtc;
      v.atoEm = m.ato || '';
      v.naoVinculado = !!m.ato && !v.sinalPago;
    });
    return vendas;
  }

  function soma(lista) {
    return { n: lista.length, vgv: lista.reduce(function (s, v) { return s + v.valor; }, 0) };
  }

  var NOME_DO_CAMPO = { emp: 'empreendimento', corretor: 'corretor', gerente: 'gerente', diretor: 'diretor' };

  function agrupar(vendas, campo) {
    var mapa = {};
    vendas.forEach(function (v) {
      var k = v[campo] || '(sem ' + (NOME_DO_CAMPO[campo] || 'imobiliária') + ')';
      var g = mapa[k] || (mapa[k] = { nome: k, n: 0, comerciais: 0, facilitadas: 0, confirmadas: 0, vgv: 0 });
      g.n++;
      g[v.tipo === 'comercial' ? 'comerciais' : 'facilitadas']++;
      if (v.confirmada) g.confirmadas++;
      g.vgv += v.valor;
    });
    return Object.keys(mapa).map(function (k) { return mapa[k]; })
      .sort(function (a, b) { return b.n - a.n || b.vgv - a.vgv; });
  }

  /* ranking: maior VGV primeiro; no empate, mais vendas */
  function porVgv(a, b) { return b.vgv - a.vgv || b.n - a.n; }

  function rankingCorretores(vendas) {
    var equipes = {};
    vendas.forEach(function (v) {
      var k = v.corretor || '(sem corretor)';
      var e = equipes[k] || (equipes[k] = {});
      e[v.imob] = (e[v.imob] || 0) + 1;
    });
    return agrupar(vendas, 'corretor').sort(porVgv).map(function (g) {
      var e = equipes[g.nome];
      var nomes = Object.keys(e).sort(function (a, b) { return e[b] - e[a]; });
      g.equipe = nomes[0];
      g.outrasEquipes = nomes.length - 1;
      return g;
    });
  }

  function temPendencia(v, qual) {
    if (qual === 'assinatura') return !!v.assinatura && v.assinatura !== 'assinado';
    if (qual === 'fid') return !v.fidOk;
    var pago = v.sinalPago || v.naoVinculado;
    if (qual === 'sinal') return !pago;
    return v.assinatura === 'assinado' && v.fidOk && pago;
  }

  /* filtro com varias marcadas: basta ter uma delas; nenhuma marcada = todas */
  function temAlguma(v, quais) {
    return !quais.length || quais.some(function (q) { return temPendencia(v, q); });
  }

  /* filtros de tipo, confirmacao e pendencia da lista. A RTC aparece em
     "Todas" e no filtro RTC; nos filtros que repetem um numero da pagina ela
     sai, para a lista bater com o numero clicado. */
  function passaTipo(v, tipo, conf, pend) {
    if (tipo === 'rtc') { if (!v.rtc) return false; }
    else if (v.rtc && (tipo || conf || pend.length)) return false;
    else if (tipo && v.tipo !== tipo) return false;
    if (conf === 'ok' && !v.confirmada) return false;
    if (conf === 'sem' && v.confirmada) return false;
    return !(v.rtc && pend.length) && temAlguma(v, pend);
  }

  /* filtros do topo: valem para a pagina inteira */
  function filtrarGeral(vendas, g) {
    return vendas.filter(function (v) {
      return (!g.regionais || !g.regionais.length || g.regionais.indexOf(v.regional) >= 0) &&
        (!g.emps.length || g.emps.indexOf(v.emp) >= 0) && (!g.cidades.length || g.cidades.indexOf(v.cidade) >= 0) && (!g.canal || v.canal === g.canal);
    });
  }

  /* com regionais marcadas, cidade e empreendimento que nao tem venda delas saem da escolha */
  function ajustarGeral(g, vendas) {
    if (!g.regionais || !g.regionais.length) return g;
    var dentro = vendas.filter(function (v) { return g.regionais.indexOf(v.regional) >= 0; });
    function tem(campo, x) { return dentro.some(function (v) { return v[campo] === x; }); }
    return Object.assign({}, g, {
      emps: g.emps.filter(function (e) { return tem('emp', e); }),
      cidades: g.cidades.filter(function (c) { return tem('cidade', c); })
    });
  }

  function resumo(lista) {
    var vendas = lista.filter(function (v) { return !v.rtc; });
    function f(tipo, conf) {
      return soma(vendas.filter(function (v) {
        return (tipo === null || v.tipo === tipo) && (conf === null || v.confirmada === conf);
      }));
    }
    function pend(qual) { return vendas.filter(function (v) { return temPendencia(v, qual); }).length; }
    var total = soma(vendas);
    var temD4 = vendas.some(function (v) { return !!v.assinatura; });
    return {
      total: total,
      rtc: soma(lista.filter(function (v) { return v.rtc; })),
      matriz: {
        comercial: { ok: f('comercial', true), sem: f('comercial', false), total: f('comercial', null) },
        facilitada: { ok: f('facilitada', true), sem: f('facilitada', false), total: f('facilitada', null) },
        total: { ok: f(null, true), sem: f(null, false), total: total }
      },
      pendencias: {
        temD4: temD4,
        total: total.n,
        assinatura: pend('assinatura'),
        fid: pend('fid'),
        sinal: pend('sinal'),
        semPendencia: pend('nenhuma')
      },
      empreendimentos: agrupar(vendas, 'emp'),
      imobiliarias: agrupar(vendas, 'imob').sort(porVgv),
      corretores: rankingCorretores(vendas),
      gerentes: agrupar(vendas, 'gerente').sort(porVgv),
      /* a gestao do diretor de vendas e so da house: venda do Canal Imob nao entra */
      diretores: agrupar(vendas.filter(function (v) { return v.canal === 'house'; }), 'diretor').sort(porVgv)
    };
  }

  /* ---------- filtros avancados da lista ---------- */
  var SEM = '(sem)'; // marca de ranking ou origem em branco

  function avancadoVazio() {
    return { fases: [], gerentes: [], corretores: [], emps: [], assinaturas: [], sinais: [], rankings: [], origens: [],
      dataBase: 'venda', dataDe: '', dataAte: '', valorDe: null, valorAte: null };
  }

  /* limites inclusivos; vazio = sem limite; digitados invertidos, sao trocados */
  function noIntervalo(x, de, ate) {
    var temDe = de !== '' && de !== null;
    var temAte = ate !== '' && ate !== null;
    if (temDe && temAte && de > ate) { var troca = de; de = ate; ate = troca; }
    return (!temDe || x >= de) && (!temAte || x <= ate);
  }

  /* no mesmo campo basta uma das marcadas; campos diferentes se combinam */
  function passaAvancado(v, a) {
    function entre(lista, valor) { return !lista.length || lista.indexOf(valor) >= 0; }
    if (!entre(a.gerentes, v.gerente || SEM)) return false;
    if (!entre(a.fases, v.fase) || !entre(a.corretores, v.corretor) || !entre(a.emps, v.emp)) return false;
    if (!entre(a.assinaturas, v.assinatura) || !entre(a.rankings, v.ranking || SEM) || !entre(a.origens, v.origem || SEM)) return false;
    if (a.sinais.length && !a.sinais.some(function (q) { return q === 'pendente' ? !v.sinalPago && !v.naoVinculado : !!v[q]; })) return false;
    if (a.dataDe || a.dataAte) {
      var data = v[a.dataBase];
      if (!data || !noIntervalo(data, a.dataDe, a.dataAte)) return false;
    }
    return noIntervalo(v.valor, a.valorDe, a.valorAte);
  }

  /* campos em uso; cada par de/ate conta um */
  function contarAvancados(a) {
    var listas = ['fases', 'gerentes', 'corretores', 'emps', 'assinaturas', 'sinais', 'rankings', 'origens'];
    return listas.filter(function (k) { return a[k].length; }).length +
      (a.dataDe || a.dataAte ? 1 : 0) + (a.valorDe !== null || a.valorAte !== null ? 1 : 0);
  }

  /* campo digitado: ponto separa milhar e virgula os centavos; sem numero = null */
  function lerValor(t) {
    var limpo = texto(t).replace(/[^\d,]/g, '').replace(',', '.');
    if (!/\d/.test(limpo)) return null;
    var n = Number(limpo);
    return isFinite(n) ? n : null;
  }

  /* ---------- grafico do ano por mes (2026-12-04) ----------
     Cada OP cai em uma parte so, nesta ordem: facilitada cancelada (nenhuma
     cotacao Aprovada e pelo menos uma Cancelada, em qualquer fase; so aparece se
     tiver Data Confirmacao 2.0, senao fica fora do grafico) -> facilitada
     convertida (fase comunicada) -> facilitada a comunicar -> comercial. O mes e
     o da pagina (Confirmacao 2.0, senao Data da venda). O total do mes soma as quatro
     partes (2026-12-05); distrato e RTC ficam fora de tudo. */
  var PARTES = ['comercial', 'convertida', 'acomunicar', 'cancelada'];
  var FASES_COMUNICADAS = ['Contrato comunicado', 'Contrato com pendência comercial', 'Enviado para Aprovação',
    'Repassado', 'Fechado e ganho', 'Em cessão'].map(semAcento);

  /* aba de cotacoes -> { 'OP-1': { aprovada, cancelada } }; sem aba, {} */
  function lerCotacoes(aba) {
    var mapa = {};
    if (!aba || !aba.linhas) return mapa;
    var cab = (aba.cabecalho || []).map(texto);
    var iOp = cab.indexOf('Oportunidade');
    var iSt = cab.indexOf('Status');
    aba.linhas.forEach(function (l) {
      var op = texto(l[iOp]).toUpperCase();
      var st = semAcento(texto(l[iSt]));
      var c = mapa[op] || (mapa[op] = { aprovada: false, cancelada: false });
      if (st.indexOf('aprovad') === 0) c.aprovada = true;
      if (st.indexOf('cancelad') === 0) c.cancelada = true;
    });
    return mapa;
  }

  /* OPs que o Web App ja apontou como facilitada cancelada (marca na OP ou na
     cotacao). Quase todas estao em fases que os relatorios de vendas excluem. */
  function lerCanceladas(cotacoes) {
    var aba = cotacoes && cotacoes.canceladas;
    return aba ? cruzar([aba]).map(function (v) { v.facilitada = true; v.tipo = 'facilitada'; return v; }) : [];
  }

  function parteDoGrafico(v, cot, caiu) {
    if (caiu[v.op]) return 'cancelada';
    if (v.facilitada) {
      var c = cot[v.op];
      if (c && c.cancelada && !c.aprovada) return 'cancelada';
      if (!faseConta(v.fase)) return null;
      return FASES_COMUNICADAS.indexOf(semAcento(v.fase)) >= 0 ? 'convertida' : 'acomunicar';
    }
    return faseConta(v.fase) ? 'comercial' : null;
  }

  function filtroCardVazio() { return { imobs: [], gerentes: [], diretores: [] }; }

  function passaCard(v, c) {
    return (!c.imobs.length || c.imobs.indexOf(v.imob) >= 0) &&
      (!c.gerentes.length || c.gerentes.indexOf(v.gerente) >= 0) &&
      (!c.diretores.length || c.diretores.indexOf(v.diretor) >= 0);
  }

  function diasEntre(de, ate) {
    if (!de || !ate) return null;
    return Math.round((Date.parse(ate.slice(0, 10)) - Date.parse(de.slice(0, 10))) / 86400000);
  }

  /* altura em px de cada parte de uma coluna. Parte pequena sobe ate o minimo para dar
     para ver e clicar; o que ela ganha sai da maior, e a coluna continua na escala. */
  function alturasDaPilha(valores, px, minimo) {
    var sobra = 0;
    var maior = 0;
    var alturas = valores.map(function (v, i) {
      if (v > valores[maior]) maior = i;
      if (!(v > 0)) return 0;
      var h = Math.round(v * px);
      if (h >= minimo) return h;
      sobra += minimo - h;
      return minimo;
    });
    if (alturas[maior] > minimo) alturas[maior] = Math.max(minimo, alturas[maior] - sobra);
    return alturas;
  }

  function graficoAno(abas, ano, cotacoes, marcas, geral, card) {
    var cot = lerCotacoes(cotacoes);
    var meses = [];
    var porMes = {};
    for (var i = 1; i <= 12; i++) {
      var m = { mes: ano + '-' + (i < 10 ? '0' : '') + i, total: { vgv: 0, n: 0 }, partes: {}, diasMedia: null };
      PARTES.forEach(function (p) { m.partes[p] = { vgv: 0, n: 0, ops: [] }; });
      meses.push(m);
      porMes[m.mes] = m;
    }
    var base = cruzar(abas);
    var jaTem = {};
    base.forEach(function (v) { jaTem[v.op] = true; });
    var caiu = {};
    lerCanceladas(cotacoes).forEach(function (v) {
      caiu[v.op] = true;
      if (!jaTem[v.op]) base.push(v);
    });
    var vendas = aplicarMarcas(base.filter(function (v) { return !v.distratado; }).map(classificar), marcas)
      .filter(function (v) { return !v.rtc && noPeriodo(v.mesConta, ano); });
    filtrarGeral(vendas, geral).filter(function (v) { return passaCard(v, card); }).forEach(function (v) {
      var parte = parteDoGrafico(v, cot, caiu);
      if (!parte || (parte === 'cancelada' && !v.conf)) return;
      var m = porMes[v.mesConta];
      if (!m) return; // data invalida na planilha (mes 13, por exemplo)
      v.dias = parte === 'convertida' ? diasEntre(v.conf, v.secretaria) : null;
      var alvo = m.partes[parte];
      alvo.vgv += v.valor;
      alvo.n++;
      alvo.ops.push(v);
      m.total.vgv += v.valor;
      m.total.n++;
    });
    meses.forEach(function (m) {
      var dias = m.partes.convertida.ops.filter(function (v) { return v.dias !== null; }).map(function (v) { return v.dias; });
      if (dias.length) m.diasMedia = Math.round(dias.reduce(function (a, b) { return a + b; }, 0) / dias.length);
    });
    return { ano: String(ano), meses: meses, temCotacoes: cotacoes !== null && cotacoes !== undefined };
  }

  var api = {
    SEM: SEM,
    avancadoVazio: avancadoVazio,
    passaAvancado: passaAvancado,
    contarAvancados: contarAvancados,
    lerValor: lerValor,
    COLUNAS: COLUNAS,
    faseConta: faseConta,
    chaveOp: chaveOp,
    lerLinha: lerLinha,
    cruzar: cruzar,
    classificar: classificar,
    vendasDoMes: vendasDoMes,
    aplicarMarcas: aplicarMarcas,
    passaTipo: passaTipo,
    resumo: resumo,
    lerD4sign: lerD4sign,
    criacaoD4sign: criacaoD4sign,
    temPendencia: temPendencia,
    temAlguma: temAlguma,
    tipoPeriodo: tipoPeriodo,
    periodoDe: periodoDe,
    noPeriodo: noPeriodo,
    ultimosDias: ultimosDias,
    mesesDoPeriodo: mesesDoPeriodo,
    juntarRespostas: juntarRespostas,
    filtrarGeral: filtrarGeral,
    canalDe: canalDe,
    cidadeDe: cidadeDe,
    regionalDe: regionalDe,
    ajustarGeral: ajustarGeral,
    REGIONAIS: REGIONAIS,
    REGIOES: REGIOES,
    dataIso: dataIso,
    PARTES: PARTES,
    alturasDaPilha: alturasDaPilha,
    lerCotacoes: lerCotacoes,
    parteDoGrafico: parteDoGrafico,
    filtroCardVazio: filtroCardVazio,
    graficoAno: graficoAno
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.ResultadoMes = api;
})(typeof window !== 'undefined' ? window : this);
