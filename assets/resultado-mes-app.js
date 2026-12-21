/* ============================================================
   RESULTADO DO MES - tela (/resultado-mes)
   ------------------------------------------------------------
   Senha conferida no Apps Script (docs/apps-script-resultado-mes.gs).
   Texto vindo da planilha entra SEMPRE por textContent, nunca innerHTML.
   Modo demonstracao (so localhost, com ?demo): le
   dados-locais/resultado-mes.json, que fica fora do git.
   ============================================================ */
(function () {
  'use strict';

  var R = window.ResultadoMes;
  var URL_API = window.RESULTADO_MES_APPS_SCRIPT_URL || '';
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var MODO_DEMO = LOCAL && (/[?&]demo\b/.test(location.search) || !URL_API);
  var CHAVE_SESSAO = 'resultado_mes_senha';
  var MSG_SENHA = 'Senha incorreta. Confira maiúsculas e tente de novo.';
  var TIMEOUT = 60000;
  var TIMEOUT_ATUALIZAR = 6 * 60000; // o Salesforce leva ~1 min; o Apps Script corta em 6
  // linhas de cada card fechado; o botao "Ver mais" mostra o resto
  var PAGINA_OPS = 10;
  var PAGINA_EMP = 8;
  var PAGINA_IMOB = 8;
  var FUSO = 'America/Sao_Paulo';
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  var estado = {
    senha: '',
    mes: mesAtual(),
    meses: [],
    cache: {},
    todas: [],   // todas as vendas do mes
    vendas: [],  // depois dos filtros gerais
    resumo: null,
    geral: geralVazio(), // mantidos ao trocar de mes
    filtro: filtroVazio(),
    verOps: PAGINA_OPS,
    verEmp: PAGINA_EMP,
    verImob: PAGINA_IMOB,
    rankPor: 'equipe',
    ordem: null,     // { col, opt } da ordenacao da lista de OPs
    marcas: null,    // null = o Web App ainda nao envia marcacoes
    aberta: '',      // OP aberta na sidebar
    abertaPos: 0,    // posicao dela na lista, para as setas
    salvando: false,
    ano: { ano: '', res: null, pedido: 0, erro: '', card: R.filtroCardVazio(), dados: null, ativo: -1 }
  };

  function geralVazio() { return { emps: [], cidades: [], canal: '', regionais: [] }; }
  function filtroVazio() { return { tipo: '', conf: '', pend: [], imob: '', pessoa: null, busca: '', av: R.avancadoVazio() }; }
  var seletores = {};
  var PERIODOS = { mes: 'mês', tri: 'trimestre', ano: 'ano', multi: 'período', dias: 'últimos 30 dias' };
  var BUSCAS_JUNTAS = 3; // varios meses: quantas consultas ao Web App por vez
  function tipoAtual() { return R.tipoPeriodo(estado.mes); }
  function noTexto() { return (tipoAtual() === 'dias' ? 'nos ' : 'no ') + PERIODOS[tipoAtual()]; }
  var ASSINATURA = {
    assinado: { cls: 't-ok', txt: 'Assinado' },
    aguardando: { cls: 't-sem', txt: 'Aguardando' },
    cancelado: { cls: 't-err', txt: 'Cancelado' },
    nao_assinado: { cls: 't-err', txt: 'Não assinado' },
    sem_envio: { cls: 't-err', txt: 'Não enviado' }
  };
  var CANAIS = { house: 'House', canal: 'Canal Imob' };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined && txt !== null) e.textContent = txt;
    return e;
  }

  /* ---------- formatos ---------- */
  function mesAtual() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit' }).formatToParts(new Date());
    var a = '', m = '';
    p.forEach(function (x) { if (x.type === 'year') a = x.value; if (x.type === 'month') m = x.value; });
    return a + '-' + m;
  }
  function hojeIso() { return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  function ultimos30() { return R.ultimosDias(hojeIso(), 30); }
  function diaExtenso(iso, comAno) {
    var d = Number(iso.slice(8, 10));
    return (d === 1 ? '1º' : d) + ' de ' + MESES[Number(iso.slice(5, 7)) - 1] + (comAno ? ' de ' + iso.slice(0, 4) : '');
  }
  /* 'De 22 de novembro a 21 de dezembro de 2026' */
  function datasDoPeriodo(p) {
    var d = p.split('..');
    return 'De ' + diaExtenso(d[0], d[0].slice(0, 4) !== d[1].slice(0, 4)) + ' a ' + diaExtenso(d[1], true);
  }
  function diaCurto(iso) { return Number(iso.slice(8, 10)) + ' ' + MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3); }
  /* varios meses: seguidos viram um intervalo ("outubro a dezembro 2026");
     soltos aparecem pelo nome ("outubro, dezembro e janeiro"), ate 3; mais que isso, a quantidade */
  function nomeVarios(p, curto) {
    var meses = p.split('+').sort();
    var anos = meses.map(function (m) { return m.slice(0, 4); });
    var mesmoAno = anos.every(function (a) { return a === anos[0]; });
    function nome(m, i) {
      var n = MESES[Number(m.slice(5, 7)) - 1];
      if (curto) n = n.charAt(0).toUpperCase() + n.slice(1, 3);
      if (mesmoAno) return n;
      return n + (curto ? '/' + anos[i].slice(2) : ' ' + anos[i]);
    }
    var sufixo = mesmoAno ? ' ' + anos[0] : '';
    var seguidos = meses.every(function (m, i) {
      return i === 0 || Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) ===
        Number(meses[i - 1].slice(0, 4)) * 12 + Number(meses[i - 1].slice(5, 7)) + 1;
    });
    if (seguidos) {
      var ult = meses.length - 1;
      return nome(meses[0], 0) + ' a ' + nome(meses[ult], ult) + sufixo;
    }
    if (meses.length > 3) return meses.length + ' meses' + (mesmoAno ? ' de ' + anos[0] : '');
    var nomes = meses.map(nome);
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] + sufixo;
  }

  /* '2026-11', '2026-T4', '2026' ou '2026-09+2026-11' por extenso */
  function nomePeriodo(p, capital) {
    var tipo = R.tipoPeriodo(p);
    if (tipo === 'dias') return (capital ? 'Últimos' : 'últimos') + ' 30\u00a0dias';
    if (tipo === 'multi') return nomeVarios(p, capital);
    if (tipo === 'ano') return p;
    var ano = p.slice(0, 4);
    if (tipo === 'tri') return p.slice(6) + 'º trimestre' + (capital ? ' de ' : ' ') + ano;
    var n = MESES[Number(p.slice(5, 7)) - 1] || p;
    if (capital) n = n.charAt(0).toUpperCase() + n.slice(1);
    return n + (capital ? ' de ' : ' ') + ano;
  }
  var fmtInt = new Intl.NumberFormat('pt-BR');
  var fmtReal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  function mi(v) {
    if (Math.abs(v) >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' mi';
    if (Math.abs(v) >= 1e3) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mil';
    return fmtReal.format(v);
  }
  function dm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }
  function plural(n, um, varios) { return fmtInt.format(n) + ' ' + (n === 1 ? um : varios); }
  var SIGLAS = ['SPI', 'SPC', 'RJ', 'RJGC', 'DDS', 'PJ', 'LTDA', 'ME', 'EIRELI', 'RP'];
  var MINUSCULAS = ['de', 'da', 'do', 'das', 'dos', 'e'];
  function titulo(s) {
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().replace(/[^\s·–-]+/g, function (w, i) {
      if (SIGLAS.indexOf(w.toUpperCase()) >= 0) return w.toUpperCase();
      if (i > 0 && MINUSCULAS.indexOf(w) >= 0) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
  }
  function limparImob(s) {
    /* SPI, SPC e RJ (2026-12-11): 'RIVA VENDAS SPC – EQUIPE X' -> 'Riva Vendas SPC · Equipe X' */
    return titulo(s.replace(/^DIRECIONAL VENDAS (SPI|SPC|RJ)\s*[–-]\s*/i, function (_, r) { return 'Vendas ' + r.toUpperCase() + ' · '; })
      .replace(/^(SPI|SPC|RJ|RJGC)\s*-\s*CANAL IMOB (PJ\s*[–-]\s*)?/i, function (_, r) { return 'Canal Imob ' + r.toUpperCase() + ' · '; })
      .replace(/^RIVA VENDAS (SPI|SPC|RJ)\s*[–-]\s*/i, function (_, r) { return 'Riva Vendas ' + r.toUpperCase() + ' · '; })
      .replace(/^DDS (SPI|SPC|RJ)\s*[–-]\s*/i, function (_, r) { return 'DDS ' + r.toUpperCase() + ' · '; }))
      .replace(/^(.+? · )(.*)$/, function (_, a, b) { return a + titulo(b); });
  }

  /* ---------- API ---------- */
  function falha(codigo, mensagem) { return { codigo: codigo, mensagem: mensagem }; }

  function chamar(mes) {
    if (MODO_DEMO) return chamarDemo(mes);
    return pedir({ acao: 'mes', mes: mes }).then(function (json) {
      /* o Web App antigo ignora trimestre/ano e devolve o mes atual */
      if (json.mes !== mes && R.tipoPeriodo(mes) !== 'mes') throw falha('versao', 'O filtro por trimestre e ano precisa da versão nova do Web App no Apps Script.');
      return json;
    });
  }

  function pedir(corpo, limite) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, limite || TIMEOUT);
    /* text/plain evita o preflight de CORS; o Apps Script le e.postData.contents */
    return fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ senha: estado.senha }, corpo)),
      signal: ctrl.signal
    }).then(function (r) { return r.text(); }, function () {
      throw falha('rede', 'A planilha não respondeu. Verifique a conexão e tente de novo.');
    }).then(function (texto) {
      var json;
      try { json = JSON.parse(texto); } catch (e) { throw falha('formato', 'O Web App não respondeu no formato esperado.'); }
      if (!json.ok) throw falha(json.erro || 'interno', json.mensagem || 'Erro no Web App.');
      return json;
    }).finally(function () { clearTimeout(timer); });
  }

  var demo = null;
  var demoMarcas = {}; // no modo demonstracao as marcacoes ficam so na memoria
  function chamarDemo(mes) {
    var carga = demo ? Promise.resolve(demo) : fetch('dados-locais/resultado-mes.json')
      .then(function (r) {
        if (!r.ok) throw falha('demo', 'Arquivo dados-locais/resultado-mes.json não encontrado.');
        return r.json();
      }).then(function (j) { demo = j; return j; });
    return carga.then(function (d) {
      var meses = {};
      var d4 = d.abas.filter(function (a) { return a.aba === 'Envios D4Sign'; })[0] || null;
      var abas = d.abas.filter(function (a) { return a !== d4; }).map(function (a) {
        var iV = a.cabecalho.indexOf('Data da venda');
        var iC = a.cabecalho.indexOf('Data Confirmação Venda 2.0');
        return {
          aba: a.aba, cabecalho: a.cabecalho,
          linhas: a.linhas.filter(function (l) {
            var mv = R.dataIso(l[iV]).slice(0, 7), mc = R.dataIso(l[iC]).slice(0, 7);
            if (mc || mv) meses[mc || mv] = true;
            return R.noPeriodo(mv, mes) || R.noPeriodo(mc, mes);
          })
        };
      });
      return { ok: true, mes: mes, meses: Object.keys(meses).sort().reverse(), atualizadoEm: d.atualizadoEm, intervaloMinutos: 30, abas: abas, d4sign: d4, marcas: JSON.parse(JSON.stringify(demoMarcas)) };
    });
  }

  /* ---------- botao de atualizar: busca no Salesforce na hora ---------- */
  var rodadaAtu = 0;    // muda ao sair: a resposta que chegar depois e ignorada
  var voltaAtu = null;  // devolve o botao ao estado parado

  function mostrarAtu(qual, msg) {
    clearTimeout(voltaAtu);
    var b = $('atu');
    b.dataset.estado = qual;
    var rotulo = qual === 'carregando' ? 'Atualizando do Salesforce' : 'Atualizar agora';
    b.setAttribute('aria-label', rotulo);
    b.title = rotulo;
    b.setAttribute('aria-disabled', qual === 'carregando' ? 'true' : 'false');
    $('atualizacao').hidden = qual === 'carregando';
    $('dot').hidden = qual === 'carregando';
    $('atu-andando').hidden = qual !== 'carregando';
    $('atu-msg').textContent = msg || '';
    $('atu-msg').classList.toggle('erro', qual === 'erro');
    if (qual === 'ok' || qual === 'erro') {
      voltaAtu = setTimeout(function () { mostrarAtu('parado'); }, qual === 'erro' || msg ? 12000 : 4000);
    }
  }

  function pedirAtualizacao() {
    if (MODO_DEMO) {
      return new Promise(function (ok) { setTimeout(ok, 2500); }).then(function () { return { situacao: 'atualizado' }; });
    }
    return pedir({ acao: 'atualizar' }, TIMEOUT_ATUALIZAR).catch(function (f) {
      if (/Acao desconhecida/.test(f.mensagem)) throw falha('versao', 'Para usar este botão, publique a versão nova do script no Apps Script.');
      throw f;
    });
  }

  /* rele o periodo na tela; se ele mudar no meio, busca o novo */
  function recarregar(rodada) {
    var pedido = pedidoAtual;
    estado.cache = {};
    if (tipoAtual() === 'dias') estado.mes = ultimos30(); // a pagina pode ter virado o dia aberta
    return buscarPeriodo(estado.mes, pedido).then(function (res) {
      if (rodada !== rodadaAtu) return null;
      return pedido === pedidoAtual ? res : recarregar(rodada);
    });
  }

  /* dados novos na tela sem mexer nos filtros nem no tamanho das listas */
  function trocarDados(res) {
    $('conteudo').classList.remove('carregando');
    zerarAno(); // dados do ano sao de antes da atualizacao
    if ($('painel').hidden) { receber(res); return; }
    guardar(res);
    desenharTopo(res);
    preencherGerais();
    estado.vendas = R.filtrarGeral(estado.todas, estado.geral);
    estado.resumo = R.resumo(estado.vendas);
    desenharTudo();
    if ($('gv').open) { if (vendaAberta()) desenharGaveta(); else $('gv').close(); }
    carregarAno(false);
  }

  function atualizarAgora() {
    if ($('atu').dataset.estado === 'carregando') return;
    var rodada = rodadaAtu;
    mostrarAtu('carregando');
    pedirAtualizacao().then(function (r) {
      if (rodada !== rodadaAtu) return;
      return recarregar(rodada).then(function (res) {
        if (!res) return;
        trocarDados(res);
        var min = Math.ceil((r.aguardeSeg || 0) / 60);
        mostrarAtu('ok', r.situacao === 'recente' ? 'Os dados já são recentes. Dá para buscar no Salesforce de novo em ' + min + ' min.' : '');
      });
    }).catch(function (f) {
      if (rodada !== rodadaAtu) return;
      if (f.codigo === 'senha') { sair(MSG_SENHA); return; }
      mostrarAtu('erro', 'Não deu para atualizar. ' + (f.mensagem || ''));
    });
  }

  /* ---------- senha ---------- */
  function gateCarregando(sim) {
    $('gate-entrar').disabled = sim;
    $('gate-entrar').textContent = sim ? 'Entrando…' : 'Entrar';
  }
  function gateErro(msg) {
    $('gate-erro').hidden = !msg;
    $('gate-erro-txt').textContent = msg || '';
    $('gate-senha').setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  function mostrarGate(msg) {
    $('app').hidden = true;
    $('gate').hidden = false;
    $('gate-demo').hidden = !MODO_DEMO;
    gateCarregando(false);
    gateErro(msg);
    $('gate-senha').value = '';
    $('gate-senha').focus();
  }
  function mostrarApp() {
    $('gate').hidden = true;
    $('app').hidden = false;
    $('aviso-demo').hidden = !MODO_DEMO;
  }
  function sair(msg) {
    try { sessionStorage.removeItem(CHAVE_SESSAO); } catch (e) { /* ignora */ }
    estado.senha = '';
    pedidoAtual++; // descarta carga que ainda esteja em andamento
    estado.cache = {};
    estado.geral = geralVazio();
    zerarAno();
    $('ano-ops').close();
    $('ano-av').close();
    rodadaAtu++;
    mostrarAtu('parado');
    $('av').close();
    $('gv').close();
    mostrarGate(msg);
  }
  function iniciarGate() {
    $('gate-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var senha = $('gate-senha').value;
      if (!senha) { $('gate-senha').focus(); return; }
      estado.senha = senha;
      gateCarregando(true);
      gateErro('');
      chamar(estado.mes).then(function (res) {
        try { sessionStorage.setItem(CHAVE_SESSAO, senha); } catch (e) { /* ignora */ }
        mostrarApp();
        receber(res);
      }).catch(function (f) {
        estado.senha = '';
        gateCarregando(false);
        gateErro(f.codigo === 'senha' ? MSG_SENHA : f.mensagem);
        $('gate-senha').select();
      });
    });
    $('gate-olho').addEventListener('click', function () {
      var c = $('gate-senha');
      var mostrar = c.type === 'password';
      c.type = mostrar ? 'text' : 'password';
      this.setAttribute('aria-pressed', mostrar ? 'true' : 'false');
      this.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    });
    $('sair').addEventListener('click', function () { sair(''); });
    $('atu').addEventListener('click', atualizarAgora);
  }

  /* ---------- carga ---------- */
  function mostrarEstado(qual) {
    $('carregando').hidden = qual !== 'carregando';
    $('erro').hidden = qual !== 'erro';
    $('painel').hidden = qual !== 'ok';
  }
  var pedidoAtual = 0; // resposta atrasada de um periodo anterior e ignorada
  function carregar(mes) {
    estado.mes = mes;
    if (estado.cache[mes]) { pedidoAtual++; receber(estado.cache[mes]); return; }
    mostrarEstado('carregando'); // esqueleto no lugar do painel, tambem ao trocar de mes
    desenharPeriodo();
    var pedido = ++pedidoAtual;
    buscarPeriodo(mes, pedido).then(function (res) {
      if (pedido === pedidoAtual) receber(res);
    }).catch(function (f) {
      if (pedido !== pedidoAtual) return;
      $('conteudo').classList.remove('carregando');
      if (f.codigo === 'senha') { sair(MSG_SENHA); return; }
      $('erro-txt').textContent = f.mensagem;
      mostrarEstado('erro');
    });
  }
  /* varios meses ou 30 dias: um pedido por mes (o Web App so entende um periodo por vez) */
  function buscarPeriodo(periodo, pedido) {
    var tipo = R.tipoPeriodo(periodo);
    if (tipo !== 'multi' && tipo !== 'dias') return chamar(periodo);
    var meses = R.mesesDoPeriodo(periodo);
    var respostas = [];
    var proximo = 0;
    var falhou = false;
    function puxar() {
      if (falhou || pedido !== pedidoAtual || proximo >= meses.length) return Promise.resolve();
      var i = proximo++;
      var carga = estado.cache[meses[i]] ? Promise.resolve(estado.cache[meses[i]]) : chamar(meses[i]);
      return carga.then(function (res) {
        if (pedido !== pedidoAtual) return; // outro periodo (ou saiu): para aqui
        estado.cache[meses[i]] = res;
        respostas[i] = res;
        return puxar();
      }, function (f) { falhou = true; throw f; });
    }
    var filas = [];
    for (var n = 0; n < Math.min(BUSCAS_JUNTAS, meses.length); n++) filas.push(puxar());
    return Promise.all(filas).then(function () {
      /* pedido trocado no meio: quem chamou descarta a resposta */
      if (pedido !== pedidoAtual) return null;
      return R.juntarRespostas(respostas, periodo);
    });
  }
  function guardar(res) {
    estado.cache[res.mes] = res;
    estado.mes = res.mes;
    if (res.meses && res.meses.length) estado.meses = res.meses.filter(function (m) { return m >= '2015-01'; });
    estado.marcas = res.marcas || null;
    estado.todas = R.vendasDoMes(res.abas, res.mes, res.d4sign, estado.marcas);
  }

  function receber(res) {
    guardar(res);
    estado.filtro = filtroVazio();
    estado.verImob = PAGINA_IMOB;
    $('busca').value = '';
    $('conteudo').classList.remove('carregando');
    desenharTopo(res);
    aplicarGeral();
    mostrarEstado('ok');
    carregarAno(false);
  }

  /* ---------- grafico do ano por mes ---------- */
  var NOMES_PARTE = { comercial: 'Comerciais', convertida: 'Facilitadas convertidas', acomunicar: 'Facilitadas a comunicar', cancelada: 'Facilitadas canceladas' };
  var BRILHO = { comercial: 'rgba(228,3,43,.55)', convertida: 'rgba(34,160,82,.6)', acomunicar: 'rgba(122,132,138,.6)', cancelada: 'rgba(240,138,20,.65)' };
  var MINIMO_PARTE = 9; // px de uma parte com poucas vendas
  var ALTURA_ANO = 268; // px do maior empilhado; a linha tem 300 com o rotulo do total
  var LINHA_ANO = 300;
  /* nos 30 dias vale o ano do ultimo dia: em janeiro, o grafico ja e o do ano novo */
  function anoDoPeriodo() { return (tipoAtual() === 'dias' ? estado.mes.split('..')[1] : estado.mes).slice(0, 4); }
  function telaEstreita() { return window.matchMedia('(max-width:640px)').matches; }
  function miCurto(v) { return (v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }

  /* esquece o ano carregado e ignora a resposta que ainda estiver a caminho */
  function zerarAno() {
    var a = estado.ano;
    a.pedido++;
    a.ano = '';
    a.res = null;
    a.dados = null;
    a.erro = '';
    a.carregando = false;
    a.ativo = -1;
    esconderDica(true);
  }

  /* busca o ano inteiro a parte, sem segurar o resto da pagina. forcar: depois do Atualizar */
  function carregarAno(forcar) {
    var a = estado.ano;
    var ano = anoDoPeriodo();
    if (!forcar && a.ano === ano && (a.res || a.carregando)) { desenharAno(); return; }
    a.ano = ano;
    a.res = null;
    a.erro = '';
    a.ativo = -1;
    var pedido = ++a.pedido;
    a.carregando = false; // um pedido de outro ano em andamento passa a ser ignorado
    if (!forcar && estado.cache[ano]) { a.res = estado.cache[ano]; desenharAno(); return; }
    a.carregando = true;
    desenharAno();
    chamar(ano).then(function (res) {
      if (pedido !== a.pedido) return;
      a.carregando = false;
      a.res = res;
      estado.cache[ano] = res;
      desenharAno();
    }).catch(function (f) {
      if (pedido !== a.pedido) return;
      a.carregando = false;
      if (f.codigo === 'senha') { sair(MSG_SENHA); return; }
      a.erro = f.mensagem || 'Não deu para carregar o ano.';
      desenharAno();
    });
  }

  /* passo redondo da grade: o topo fica com ate 5 linhas */
  function escalaAno(max) {
    var passos = [1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8];
    var passo = passos.filter(function (p) { return max / p <= 5; })[0] || passos[passos.length - 1];
    var topo = Math.max(passo, Math.ceil(max / passo) * passo);
    return { passo: passo, topo: topo, px: ALTURA_ANO / topo };
  }

  function desenharAno() {
    var a = estado.ano;
    if (!a.ano) return;
    $('ano-num').textContent = a.ano;
    $('ano-carregando').hidden = !a.carregando;
    $('ano-erro').hidden = !a.erro;
    $('ano-erro-txt').textContent = a.erro;
    $('ano-area').hidden = !a.res;
    $('ano-legenda').hidden = !a.res;
    desenharFiltroAno();
    if (!a.res) { $('ano-sem-cot').hidden = true; return; }
    var cot = a.res.cotacoes === undefined ? null : a.res.cotacoes;
    a.dados = R.graficoAno(a.res.abas, a.ano, cot, a.res.marcas || null, estado.geral, a.card);
    $('ano-sem-cot').hidden = a.dados.temCotacoes;
    desenharLegendaAno();
    desenharColunasAno();
    if (a.ativo < 0 && telaEstreita()) a.ativo = mesPadraoAno();
    esconderDica(true);
    mostrarDicaAno(a.ativo);
  }

  function somaAno(parte) {
    return estado.ano.dados.meses.reduce(function (s, m) { s.vgv += m.partes[parte].vgv; s.n += m.partes[parte].n; return s; }, { vgv: 0, n: 0 });
  }

  function desenharLegendaAno() {
    var d = estado.ano.dados;
    var t = {};
    R.PARTES.forEach(function (p) { t[p] = somaAno(p); });
    var fac = t.convertida.vgv + t.acomunicar.vgv + t.cancelada.vgv;
    function pct(v) { return fac ? Math.round(v / fac * 100) + '% das facilitadas' : 'sem facilitadas'; }
    var dias = [];
    d.meses.forEach(function (m) { m.partes.convertida.ops.forEach(function (v) { if (v.dias !== null) dias.push(v.dias); }); });
    var media = dias.length ? Math.round(dias.reduce(function (x, y) { return x + y; }, 0) / dias.length) : null;
    var apoio = {
      comercial: plural(t.comercial.n, 'venda', 'vendas'),
      convertida: pct(t.convertida.vgv) + (media === null ? '' : ' · ' + plural(media, 'dia', 'dias') + ' em média'),
      acomunicar: pct(t.acomunicar.vgv),
      cancelada: d.temCotacoes ? pct(t.cancelada.vgv) : 'Aguardando a aba de cotações'
    };
    var box = $('ano-legenda');
    box.textContent = '';
    R.PARTES.forEach(function (p) {
      var c = el('div', 'ano-leg');
      var nome = el('span', 'nome');
      nome.appendChild(el('i', 'sw-p p-' + p));
      nome.appendChild(document.createTextNode(NOMES_PARTE[p]));
      c.appendChild(nome);
      c.appendChild(el('span', 'v num', p === 'cancelada' && !d.temCotacoes ? '—' : mi(t[p].vgv)));
      c.appendChild(el('span', 'd num', apoio[p]));
      box.appendChild(c);
    });
  }

  function desenharColunasAno() {
    var a = estado.ano;
    var meses = a.dados.meses;
    var max = Math.max.apply(null, meses.map(function (m) {
      return R.PARTES.reduce(function (s, p) { return s + m.partes[p].vgv; }, 0);
    }));
    var esc = escalaAno(max || 1e6);
    var g = $('ano-grafico');
    g.textContent = '';
    var eixo = el('div', 'ano-eixo');
    eixo.style.gridColumn = '1';
    for (var v = 0; v <= esc.topo + 1; v += esc.passo) {
      var b = Math.round(v * esc.px);
      var lab = el('span', null, v === 0 ? '0' : miCurto(v).replace(/,0$/, '') + ' mi');
      lab.style.bottom = b + 'px';
      eixo.appendChild(lab);
      var linha = el('i', 'ano-grade' + (v === 0 ? ' zero' : ''));
      linha.style.top = (LINHA_ANO - b) + 'px';
      g.appendChild(linha);
    }
    g.appendChild(eixo);
    var atual = mesAtual();
    meses.forEach(function (m, i) {
      var nomeMes = MESES[i].charAt(0).toUpperCase() + MESES[i].slice(1, 3);
      var col = el('div', 'ano-col' + (m.mes === atual ? ' atual' : ''));
      col.style.gridColumn = String(i + 2);
      col.dataset.i = i;
      if (m.total.n) col.appendChild(el('span', 'ano-tot', miCurto(m.total.vgv)));
      var pilha = el('div', 'ano-pilha');
      var ordem = ['cancelada', 'acomunicar', 'convertida', 'comercial'];
      var alturas = R.alturasDaPilha(ordem.map(function (p) { return m.partes[p].vgv; }), esc.px, MINIMO_PARTE);
      ordem.forEach(function (p, k) {
        var parte = m.partes[p];
        if (!parte.n) return;
        var seg = el('button', 'ano-seg p-' + p);
        seg.type = 'button';
        seg.style.height = (alturas[k] || MINIMO_PARTE) + 'px'; // com venda e VGV zero tambem aparece
        seg.setAttribute('aria-label', MESES[i] + ', ' + NOMES_PARTE[p].toLowerCase() + ', ' + mi(parte.vgv) + ', ' + plural(parte.n, 'venda', 'vendas'));
        seg.addEventListener('click', function () {
          if (telaEstreita()) { a.ativo = i; mostrarDicaAno(i); return; } // sem redesenhar: o foco fica no botao
          abrirOpsDoGrafico(i, p);
        });
        pilha.appendChild(seg);
      });
      col.appendChild(pilha);
      col.style.setProperty('--brilho', BRILHO[maiorParte(m)]);
      /* o hover e so a propria barra; o espaco em volta dela nao conta */
      pilha.addEventListener('mouseenter', function () { if (!telaEstreita()) mostrarDicaAno(i); });
      pilha.addEventListener('mouseleave', function () { if (!telaEstreita()) esconderDica(); });
      pilha.addEventListener('focusin', function () { mostrarDicaAno(i); });
      pilha.addEventListener('focusout', function () { if (!telaEstreita()) esconderDica(); });
      g.appendChild(col);
      var temOps = R.PARTES.some(function (p) { return m.partes[p].n; });
      var rot = el('button', 'ano-mes', nomeMes);
      rot.type = 'button';
      rot.disabled = !temOps;
      rot.dataset.i = i;
      rot.style.gridColumn = String(i + 2);
      rot.setAttribute('aria-label', 'Ver as OPs de ' + MESES[i]);
      rot.addEventListener('click', function () {
        if (telaEstreita()) { a.ativo = i; mostrarDicaAno(i); return; }
        abrirOpsDoGrafico(i, null);
      });
      g.appendChild(rot);
    });
  }

  function maiorParte(m) {
    return R.PARTES.reduce(function (maior, p) { return m.partes[p].vgv > m.partes[maior].vgv ? p : maior; }, R.PARTES[0]);
  }

  /* celular: abre no mes corrente do ano, senao no ultimo com venda */
  function mesPadraoAno() {
    var meses = estado.ano.dados.meses;
    var atual = mesAtual();
    for (var i = 11; i >= 0; i--) if (meses[i].mes === atual && meses[i].total.n) return i;
    for (var j = 11; j >= 0; j--) if (meses[j].total.n) return j;
    return -1;
  }

  var sumirDica = null;
  function marcarColuna(i) {
    Array.prototype.forEach.call($('ano-grafico').querySelectorAll('.ano-col, .ano-mes'), function (e) {
      e.classList.toggle('ativa', e.dataset.i === String(i));
    });
  }

  /* o brilho apaga na hora; o balao espera um instante para deslizar ate a barra vizinha */
  function esconderDica(agora) {
    var dica = $('ano-dica');
    clearTimeout(sumirDica);
    marcarColuna(-1);
    if (agora) { dica.classList.remove('on'); dica.hidden = true; return; }
    sumirDica = setTimeout(function () { dica.classList.remove('on'); }, 140);
  }

  function mostrarDicaAno(i) {
    var dica = $('ano-dica');
    var d = estado.ano.dados;
    if (i < 0 || !d) return;
    clearTimeout(sumirDica);
    marcarColuna(i);
    var m = d.meses[i];
    dica.textContent = '';
    var t = el('div', 't');
    t.appendChild(el('b', null, nomePeriodo(m.mes, true)));
    t.appendChild(el('span', null, 'Total ' + mi(m.total.vgv) + ' · ' + plural(m.total.n, 'un.', 'un.')));
    dica.appendChild(t);
    function linha(p, rotulo) {
      var l = el('div', 'l');
      l.appendChild(el('i', 'sw-p p-' + p));
      l.appendChild(el('span', null, rotulo));
      l.appendChild(el('span', null, mi(m.partes[p].vgv) + ' · ' + plural(m.partes[p].n, 'un.', 'un.')));
      dica.appendChild(l);
    }
    linha('comercial', 'Comerciais');
    linha('convertida', 'Facilitadas convertidas');
    if (m.diasMedia !== null) dica.appendChild(el('div', 'sub2', 'Em média ' + plural(m.diasMedia, 'dia', 'dias') + ' da Confirmação 2.0 ao 1º envio secretaria'));
    linha('acomunicar', 'Facilitadas a comunicar');
    if (d.temCotacoes) {
      dica.appendChild(el('div', 'sep'));
      linha('cancelada', 'Facilitadas canceladas');
    }
    dica.appendChild(el('div', 'ajuda', 'Clique numa cor para ver as OPs, ou no mês para ver todas'));
    var ver = el('button', 'ver', 'Ver as OPs do mês');
    ver.type = 'button';
    ver.addEventListener('click', function () { abrirOpsDoGrafico(i, null); });
    dica.appendChild(ver);
    var estavaVisivel = !dica.hidden && dica.classList.contains('on');
    dica.hidden = false;
    if (telaEstreita()) { dica.style.transform = ''; dica.classList.add('on'); return; }
    var barra = $('ano-grafico').querySelector('.ano-col[data-i="' + i + '"] .ano-pilha');
    var area = $('ano-area').getBoundingClientRect();
    var r = barra.getBoundingClientRect();
    var esquerda = r.right - area.left + 12;
    if (esquerda + 300 > area.width) esquerda = r.left - area.left - 312;
    /* aparecendo agora: nasce ja no lugar, em vez de atravessar o grafico */
    if (!estavaVisivel) dica.style.transition = 'none';
    dica.style.transform = 'translateX(' + Math.max(0, Math.round(esquerda)) + 'px)';
    if (!estavaVisivel) { void dica.offsetWidth; dica.style.transition = ''; }
    dica.classList.add('on');
  }

  /* ---------- filtro proprio do card: so vale depois de Aplicar ---------- */
  var ANO_LISTAS = [
    { id: 'ano-imob', campo: 'imobs', venda: 'imob', rotulo: limparImob, nome: 'Equipe / imobiliária', vazio: 'Todas' },
    { id: 'ano-gerente', campo: 'gerentes', venda: 'gerente', rotulo: titulo, nome: 'Gerente regional', vazio: 'Todos' },
    { id: 'ano-diretor', campo: 'diretores', venda: 'diretor', rotulo: titulo, nome: 'Diretor de vendas', vazio: 'Todos' }
  ];

  /* todas as vendas do grafico do ano, so com os filtros do topo */
  function vendasDoAno() {
    var a = estado.ano;
    var cot = a.res.cotacoes === undefined ? null : a.res.cotacoes;
    var g = R.graficoAno(a.res.abas, a.ano, cot, a.res.marcas || null, estado.geral, R.filtroCardVazio());
    var lista = [];
    g.meses.forEach(function (m) { R.PARTES.forEach(function (p) { lista = lista.concat(m.partes[p].ops); }); });
    return lista;
  }

  function desenharFiltroAno() {
    var c = estado.ano.card;
    var ativos = ANO_LISTAS.filter(function (l) { return c[l.campo].length; });
    var etiqueta = $('ano-etiqueta');
    etiqueta.hidden = !ativos.length;
    etiqueta.textContent = ativos.length === 1 ? ativos[0].nome + ': ' + c[ativos[0].campo].length : 'Filtros do gráfico: ' + ativos.length;
    $('ano-filtro-ponto').hidden = !ativos.length;
    $('ano-filtro').setAttribute('aria-label', 'Filtros do gráfico' + (ativos.length ? ', ' + plural(ativos.length, 'ativo', 'ativos') : ''));
    $('ano-filtro').disabled = !estado.ano.res;
  }

  function preencherFiltroAno(card) {
    var vendas = vendasDoAno();
    ANO_LISTAS.forEach(function (l) {
      var marcados = card[l.campo];
      var valores = unicos(vendas, l.venda);
      valores = valores.concat(marcados.filter(function (m) { return valores.indexOf(m) < 0; }));
      var sel = $(l.id);
      encher(sel, null, valores, l.rotulo);
      Array.prototype.forEach.call(sel.options, function (o) { o.selected = marcados.indexOf(o.value) >= 0; });
      seletores[l.id].atualizar();
    });
  }

  function iniciarFiltroAno() {
    ANO_LISTAS.forEach(function (l) { seletores[l.id] = window.Seletor.criar($(l.id), { vazio: l.vazio, varias: 'marcados' }); });
    var janela = $('ano-av');
    $('ano-filtro').addEventListener('click', function () {
      if (!estado.ano.res) return;
      preencherFiltroAno(estado.ano.card);
      janela.showModal();
    });
    $('ano-av-fechar').addEventListener('click', function () { janela.close(); });
    janela.addEventListener('click', function (ev) { if (ev.target === janela) janela.close(); });
    janela.addEventListener('close', function () { ANO_LISTAS.forEach(function (l) { seletores[l.id].fechar(false); }); });
    $('ano-av-limpar').addEventListener('click', function () { preencherFiltroAno(R.filtroCardVazio()); });
    $('ano-av-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var card = R.filtroCardVazio();
      ANO_LISTAS.forEach(function (l) { card[l.campo] = selecionados($(l.id)); });
      estado.ano.card = card;
      estado.ano.ativo = -1;
      janela.close();
      desenharAno();
    });
  }

  /* popup com as OPs de uma parte do mes; parte null = o mes inteiro. Nao mexe no periodo nem nos filtros */
  function etiquetasDoAno() {
    var g = estado.geral, c = estado.ano.card;
    var lista = [];
    if (g.regionais.length) lista.push(tag('', 'Regional: ' + g.regionais.length));
    if (g.emps.length) lista.push(tag('', 'Empreendimento: ' + g.emps.length));
    if (g.cidades.length) lista.push(tag('', 'Cidade: ' + g.cidades.length));
    if (g.canal) lista.push(tag('', CANAIS[g.canal] || g.canal));
    if (!lista.length) lista.push(tag('', 'Filtros do topo: todos'));
    ANO_LISTAS.forEach(function (l) { if (c[l.campo].length) lista.push(tag('t-roxo', l.nome + ': ' + c[l.campo].length)); });
    return lista;
  }

  function abrirOpsDoGrafico(i, parte) {
    var m = estado.ano.dados.meses[i];
    var partes = parte ? [parte] : R.PARTES;
    var ops = [];
    partes.forEach(function (p) { m.partes[p].ops.forEach(function (v) { ops.push({ v: v, p: p }); }); });
    ops.sort(function (a, b) { return b.v.valor - a.v.valor; });
    var nomeMes = nomePeriodo(m.mes, true).replace(' de ', ' ');
    var cor = $('ano-ops-cor');
    cor.className = 'sw-p' + (parte ? ' p-' + parte : '');
    cor.hidden = !parte;
    $('ano-ops-nome').textContent = parte ? NOMES_PARTE[parte] + ' · ' + nomeMes : nomeMes;
    var sub;
    if (parte) {
      sub = plural(m.partes[parte].n, 'OP', 'OPs') + ' · ' + mi(m.partes[parte].vgv);
      if (parte === 'convertida' && m.diasMedia !== null) sub += ' · em média ' + plural(m.diasMedia, 'dia', 'dias') + ' da Confirmação 2.0 ao 1º envio secretaria';
    } else {
      sub = plural(m.total.n, 'OP', 'OPs') + ' · ' + mi(m.total.vgv);
      if (m.partes.cancelada.n) sub += ' · inclui ' + plural(m.partes.cancelada.n, 'cancelada', 'canceladas');
    }
    $('ano-ops-sub').textContent = sub;
    var tags = $('ano-ops-tags');
    tags.textContent = '';
    etiquetasDoAno().forEach(function (t) { tags.appendChild(t); });

    var conv = parte === 'convertida';
    var cols = (parte ? [] : [['Parte']]).concat([['OP'], ['Cliente'], ['Empreendimento'], ['Imobiliária / equipe'], ['Fase'], ['VGV', 'r']],
      conv ? [['Confirmação 2.0', 'c'], ['1º envio secretaria', 'c'], ['Dias', 'r']] : [['Data da venda', 'c'], ['Confirmação 2.0', 'c']]);
    var cab = $('ano-ops-cab');
    cab.textContent = '';
    cols.forEach(function (c) { cab.appendChild(el('th', c[1] || null, c[0])); });
    var corpo = $('ano-ops-corpo');
    corpo.textContent = '';
    ops.forEach(function (o) {
      var v = o.v;
      var tr = el('tr');
      if (!parte) {
        var td = el('td');
        var sp = el('span', 'parte');
        sp.appendChild(el('i', 'sw-p p-' + o.p));
        sp.appendChild(document.createTextNode(NOMES_PARTE[o.p]));
        td.appendChild(sp);
        tr.appendChild(td);
      }
      tr.appendChild(el('td', 'op', v.op));
      tr.appendChild(el('td', 'nome-cli', v.cliente));
      tr.appendChild(el('td', null, v.emp));
      tr.appendChild(el('td', 'fraco', limparImob(v.imob || '')));
      var tf = el('td');
      tf.appendChild(tag(o.p === 'convertida' ? 't-ok' : 't-fase', v.fase));
      tr.appendChild(tf);
      tr.appendChild(el('td', 'r num nw', fmtReal.format(v.valor)));
      if (conv) {
        tr.appendChild(el('td', 'c num', dm(v.conf) || '—'));
        tr.appendChild(el('td', 'c num', dm(v.secretaria) || '—'));
        tr.appendChild(el('td', 'r num dias' + (v.dias > 30 ? ' longe' : ''), v.dias === null ? '—' : String(v.dias)));
      } else {
        tr.appendChild(el('td', 'c num', dm(v.venda) || '—'));
        tr.appendChild(el('td', 'c num', dm(v.conf) || '—'));
      }
      corpo.appendChild(tr);
    });
    var janela = $('ano-ops');
    if (!janela.open) janela.showModal();
    janela.querySelector('.ano-ops-corpo').scrollTop = 0;
  }

  function iniciarOpsDoAno() {
    var janela = $('ano-ops');
    $('ano-ops-fechar').addEventListener('click', function () { janela.close(); });
    janela.addEventListener('click', function (ev) { if (ev.target === janela) janela.close(); });
  }

  function iniciarAno() {
    iniciarFiltroAno();
    iniciarOpsDoAno();
    $('ano-tentar').addEventListener('click', function () { carregarAno(true); });
    /* o grafico se ajusta sozinho pela grade: so redesenha ao passar entre celular e computador */
    window.matchMedia('(max-width:640px)').addEventListener('change', function () {
      estado.ano.ativo = -1;
      if (estado.ano.dados && !$('painel').hidden) desenharAno();
    });
    /* o balao e posicionado pela barra: mudou a largura, fecha */
    window.addEventListener('resize', function () { if (!telaEstreita()) esconderDica(true); });
  }

  /* ---------- filtros gerais ---------- */
  function aplicarGeral() {
    preencherGerais();
    estado.vendas = R.filtrarGeral(estado.todas, estado.geral);
    estado.resumo = R.resumo(estado.vendas);
    estado.verOps = PAGINA_OPS;
    estado.verEmp = PAGINA_EMP;
    estado.verImob = PAGINA_IMOB;
    desenharTudo();
  }

  function desenharTudo() {
    desenharResumo();
    desenharAno();
    desenharMatriz();
    desenharPendencias();
    desenharEmpreendimentos();
    desenharImobiliarias();
    preencherSelects();
    desenharOps();
  }

  function encher(sel, todos, valores, rotulo) {
    sel.textContent = '';
    if (todos !== null) { var o = el('option', null, todos); o.value = ''; sel.appendChild(o); }
    valores.forEach(function (v) { var op = el('option', null, rotulo ? rotulo(v) : v); op.value = v; sel.appendChild(op); });
  }

  function unicos(lista, campo) {
    var m = {};
    lista.forEach(function (v) { if (v[campo]) m[v[campo]] = true; });
    return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
  }

  /* cidades em grupos por regional (SP Capital, SP Interior, Rio de Janeiro); a cidade
     entra no grupo da regional das suas vendas. "Outras" e sem regional ficam no fim. */
  function encherCidades(sel, vendas, atuais) {
    sel.textContent = '';
    var porRegiao = {}, soltas = {};
    vendas.forEach(function (v) {
      if (!v.cidade) return;
      if (v.regiao && v.cidade !== 'Outras') (porRegiao[v.regiao] = porRegiao[v.regiao] || {})[v.cidade] = true;
      else soltas[v.cidade] = true;
    });
    var postas = {};
    function opcao(pai, c) { var o = el('option', null, c); o.value = c; pai.appendChild(o); postas[c] = true; }
    function ordem(a, b) { return a.localeCompare(b, 'pt-BR'); }
    R.REGIOES.forEach(function (r) {
      var lista = Object.keys(porRegiao[r.id] || {}).filter(function (c) { return !postas[c]; }).sort(ordem);
      if (!lista.length) return;
      var g = document.createElement('optgroup');
      g.label = r.titulo;
      lista.forEach(function (c) { opcao(g, c); });
      sel.appendChild(g);
    });
    /* o que esta escolhido continua na lista mesmo sem venda no mes */
    var resto = Object.keys(soltas).concat(atuais).filter(function (c) { return c && !postas[c]; });
    resto = resto.filter(function (c, i) { return resto.indexOf(c) === i; })
      .sort(function (a, b) { return (a === 'Outras') - (b === 'Outras') || ordem(a, b); });
    if (resto.length) {
      var g = document.createElement('optgroup');
      g.label = '';
      resto.forEach(function (c) { opcao(g, c); });
      sel.appendChild(g);
    }
  }

  /* o que esta escolhido continua na lista mesmo sem venda no mes */
  function preencherGerais() {
    var g = estado.geral;
    function com(lista, atuais) {
      return lista.concat([].concat(atuais).filter(function (x) { return x && lista.indexOf(x) < 0; }));
    }
    /* com regionais marcadas, cidade e empreendimento mostram so o que e delas */
    var daRegional = estado.todas.filter(function (v) { return !g.regionais.length || g.regionais.indexOf(v.regional) >= 0; });
    var daCidade = daRegional.filter(function (v) { return !g.cidades.length || g.cidades.indexOf(v.cidade) >= 0; });
    var emps = com(unicos(daCidade, 'emp'), g.emps);
    emps.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
    encher($('g-emp'), null, emps);
    Array.prototype.forEach.call($('g-emp').options, function (o) { o.selected = g.emps.indexOf(o.value) >= 0; });
    encher($('g-regional'), null, R.REGIONAIS.map(function (r) { return r.id; }), function (id) {
      return R.REGIONAIS.filter(function (r) { return r.id === id; })[0].rotulo;
    });
    Array.prototype.forEach.call($('g-regional').options, function (o) { o.selected = g.regionais.indexOf(o.value) >= 0; });
    encherCidades($('g-cidade'), daRegional, g.cidades);
    Array.prototype.forEach.call($('g-cidade').options, function (o) { o.selected = g.cidades.indexOf(o.value) >= 0; });
    $('g-canal').value = g.canal;
    seletores['g-regional'].atualizar();
    seletores['g-emp'].atualizar();
    seletores['g-cidade'].atualizar();
    seletores['g-canal'].atualizar();
    $('g-limpar').disabled = !g.regionais.length && !g.emps.length && !g.cidades.length && !g.canal;
  }

  /* ---------- topo ---------- */
  /* meses com venda (o atual sempre entra) */
  function mesesDisponiveis() {
    var lista = estado.meses.slice();
    if (lista.indexOf(mesAtual()) < 0) lista.push(mesAtual());
    return lista;
  }
  /* periodos de um tipo que tem venda, do mais antigo para o mais novo */
  function periodos(tipo) {
    if (tipo === 'multi' || tipo === 'dias') return [estado.mes];
    var m = {};
    mesesDisponiveis().forEach(function (x) { m[R.periodoDe(x, tipo)] = true; });
    if (tipo === tipoAtual()) m[estado.mes] = true;
    return Object.keys(m).sort();
  }

  function desenharPeriodo() {
    var tipo = tipoAtual();
    Array.prototype.forEach.call(document.querySelectorAll('.per-tipo'), function (e) { e.textContent = (tipo === 'dias' ? 'dos ' : 'do ') + PERIODOS[tipo]; });
    /* no trimestre o proprio nome ja diz o que e: "Vendas do 4º trimestre 2026" */
    $('per-titulo').textContent = tipo === 'multi' ? 'de' : tipo === 'dias' ? 'dos' : tipo === 'tri' ? 'do' : 'do ' + PERIODOS[tipo];
    $('mes-nome').textContent = nomePeriodo(estado.mes);
    $('per-valor').textContent = nomePeriodo(estado.mes, true);
    $('per-datas').hidden = tipo !== 'dias';
    $('per-datas').textContent = tipo === 'dias' ? datasDoPeriodo(estado.mes) : '';
    var lista = periodos(tipo);
    var i = lista.indexOf(estado.mes);
    $('per-ant').disabled = tipo === 'multi' || i <= 0;
    $('per-prox').disabled = tipo === 'multi' || i >= lista.length - 1;
    $('per-botao').title = tipo === 'multi'
      ? estado.mes.split('+').map(function (m) { return nomePeriodo(m, true); }).join(', ') : '';
  }

  /* o painel navega por ano e tipo sem carregar nada ate o clique na opcao */
  var vista = { tipo: 'mes', ano: '', marcados: [] };
  function anos() { return periodos('ano'); }

  function desenharPainelPeriodo() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-per]'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.per === vista.tipo ? 'true' : 'false');
    });
    var pontas = ultimos30().split('..');
    $('per-30-datas').textContent = diaCurto(pontas[0]) + ' a ' + diaCurto(pontas[1]);
    $('per-30').setAttribute('aria-pressed', tipoAtual() === 'dias' ? 'true' : 'false');
    var porAno = vista.tipo === 'ano';
    $('per-ano').hidden = porAno;
    $('per-ano-txt').textContent = vista.ano;
    var lista = anos();
    $('per-ano-ant').disabled = vista.ano <= lista[0];
    $('per-ano-prox').disabled = vista.ano >= lista[lista.length - 1];

    var temVenda = {};
    periodos(vista.tipo).forEach(function (p) { temVenda[p] = true; });
    var opcoes = porAno
      ? lista.slice().reverse().map(function (a) { return { valor: a, txt: a }; })
      : vista.tipo === 'tri'
        ? ['jan a mar', 'abr a jun', 'jul a set', 'out a dez'].map(function (d, i) { return { valor: vista.ano + '-T' + (i + 1), txt: (i + 1) + 'º tri', sub: d }; })
        : MESES.map(function (n, i) { return { valor: vista.ano + '-' + String(i + 1).padStart(2, '0'), txt: n.charAt(0).toUpperCase() + n.slice(1, 3) }; });
    var grade = $('per-grade');
    grade.textContent = '';
    grade.classList.toggle('duas-col', vista.tipo === 'tri');
    opcoes.forEach(function (o) {
      var b = el('button', 'per-op num', o.txt);
      b.type = 'button';
      if (o.sub) b.appendChild(el('small', null, o.sub));
      b.disabled = !temVenda[o.valor];
      var marcavel = vista.tipo === 'mes';
      var marcado = marcavel ? vista.marcados.indexOf(o.valor) >= 0 : o.valor === estado.mes;
      b.setAttribute('aria-pressed', marcado ? 'true' : 'false');
      b.setAttribute('aria-label', nomePeriodo(o.valor, true));
      b.addEventListener('click', function () {
        if (!marcavel) { fecharPeriodo(true); carregar(o.valor); return; }
        var i = vista.marcados.indexOf(o.valor);
        if (i < 0) vista.marcados.push(o.valor); else vista.marcados.splice(i, 1);
        desenharPainelPeriodo();
        var novo = $('per-grade').querySelector('[data-valor="' + o.valor + '"]');
        if (novo) novo.focus();
      });
      b.dataset.valor = o.valor;
      grade.appendChild(b);
    });

    $('per-acoes').hidden = vista.tipo !== 'mes';
    var n = vista.marcados.length;
    $('per-contagem').textContent = n ? plural(n, 'mês marcado', 'meses marcados') : 'Marque um ou mais meses';
    $('per-limpar').disabled = !n;
    $('per-aplicar').disabled = !n;
  }

  function aplicarMeses() {
    if (!vista.marcados.length) return;
    var periodo = vista.marcados.slice().sort().join('+');
    fecharPeriodo(true);
    carregar(periodo);
  }

  function abrirPeriodo() {
    var varios = tipoAtual() === 'multi';
    var meses = varios || tipoAtual() === 'mes' ? estado.mes.split('+') : [];
    vista = {
      tipo: varios || tipoAtual() === 'dias' ? 'mes' : tipoAtual(),
      ano: varios ? meses[meses.length - 1].slice(0, 4) : anoDoPeriodo(),
      marcados: meses
    };
    desenharPainelPeriodo();
    $('per-painel').hidden = false;
    $('per-botao').setAttribute('aria-expanded', 'true');
    var atual = tipoAtual() === 'dias' ? $('per-30') : $('per-grade').querySelector('[aria-pressed="true"]');
    if (atual) atual.focus();
  }
  function fecharPeriodo(devolverFoco) {
    if ($('per-painel').hidden) return;
    $('per-painel').hidden = true;
    $('per-botao').setAttribute('aria-expanded', 'false');
    if (devolverFoco) $('per-botao').focus();
  }

  function andarPeriodo(passo) {
    var lista = periodos(tipoAtual());
    var alvo = lista[lista.indexOf(estado.mes) + passo];
    if (alvo) carregar(alvo);
  }

  function iniciarPeriodo() {
    $('per-botao').addEventListener('click', function () { if ($('per-painel').hidden) abrirPeriodo(); else fecharPeriodo(false); });
    $('per-30').addEventListener('click', function () { fecharPeriodo(true); carregar(ultimos30()); });
    $('per-ant').addEventListener('click', function () { andarPeriodo(-1); });
    $('per-prox').addEventListener('click', function () { andarPeriodo(1); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-per]'), function (b) {
      b.addEventListener('click', function () { vista.tipo = b.dataset.per; desenharPainelPeriodo(); });
    });
    $('per-limpar').addEventListener('click', function () { vista.marcados = []; desenharPainelPeriodo(); });
    $('per-aplicar').addEventListener('click', aplicarMeses);
    $('per-ano-ant').addEventListener('click', function () { vista.ano = String(Number(vista.ano) - 1); desenharPainelPeriodo(); });
    $('per-ano-prox').addEventListener('click', function () { vista.ano = String(Number(vista.ano) + 1); desenharPainelPeriodo(); });
    $('per').addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('per-painel').hidden) { ev.preventDefault(); fecharPeriodo(true); }
    });
    /* composedPath: a opcao clicada pode ja ter saido da tela quando o evento sobe */
    document.addEventListener('click', function (ev) {
      if (ev.composedPath().indexOf($('per')) < 0) fecharPeriodo(false);
    });
  }

  function desenharTopo(res) {
    desenharPeriodo();

    var txt = 'Sem data de atualização';
    var velho = true;
    var a = res.atualizadoEm || '';
    var m = a.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (m) {
      var quando = new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00-03:00');
      var min = (Date.now() - quando.getTime()) / 60000;
      var intervalo = res.intervaloMinutos || 30;
      velho = min > intervalo * 2.5;
      var hoje = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date()) === m[1] + '-' + m[2] + '-' + m[3];
      if (hoje) {
        /* o botao nao muda o relogio do gatilho: a proxima sai da ultima automatica */
        var base = (res.baseAutomatica || '').replace(' ', 'T').slice(0, 16);
        var manual = !!base && base !== a.replace(' ', 'T').slice(0, 16);
        var prox = new Date((manual ? new Date(base + ':00-03:00') : quando).getTime() + intervalo * 60000);
        while (manual && prox.getTime() <= Date.now()) prox = new Date(prox.getTime() + intervalo * 60000);
        var hp = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(prox);
        txt = 'Atualizado às ' + m[4] + ':' + m[5] + (velho ? '' : ' · próxima às ' + hp);
      } else {
        txt = 'Atualizado em ' + m[3] + '/' + m[2] + ' às ' + m[4] + ':' + m[5];
      }
    }
    $('atualizacao').textContent = txt;
    $('dot').classList.toggle('velho', velho);
  }

  /* ---------- resumo ---------- */
  function desenharResumo() {
    var m = estado.resumo.matriz;
    function detalhe(c) {
      return c.n ? plural(c.n, 'venda', 'vendas') + ' · ticket médio ' + mi(c.vgv / c.n) : 'Nenhuma venda';
    }
    [['com', m.comercial.total], ['fac', m.facilitada.total], ['vgv', m.total.total]].forEach(function (x) {
      $('s-' + x[0]).textContent = mi(x[1].vgv);
      $('s-' + x[0] + '-d').textContent = detalhe(x[1]);
    });
    /* divisao do VGV total entre comercial e facilitada */
    var tot = m.total.total.vgv;
    var pc = tot ? Math.round(m.comercial.total.vgv / tot * 100) : 0;
    $('s-barra-com').style.width = (tot ? pc : 0) + '%';
    $('s-barra-fac').style.width = (tot ? 100 - pc : 0) + '%';
    $('s-leg').textContent = tot ? 'Comercial ' + pc + '% · Facilitada ' + (100 - pc) + '%' : '';
  }

  function desenharMatriz() {
    var m = estado.resumo.matriz;
    Array.prototype.forEach.call(document.querySelectorAll('#matriz .cel'), function (b) {
      var linha = m[b.dataset.tipo || 'total'];
      var c = linha[b.dataset.conf || 'total'];
      b.textContent = '';
      b.appendChild(el('span', 'cel-n num', fmtInt.format(c.n)));
      b.appendChild(el('span', 'cel-v num', mi(c.vgv)));
      var rot = (b.dataset.tipo ? (b.dataset.tipo === 'comercial' ? 'Comerciais' : 'Facilitadas') : 'Todas') +
        (b.dataset.conf === 'ok' ? ' confirmadas' : b.dataset.conf === 'sem' ? ' sem confirmação' : '');
      b.setAttribute('aria-label', rot + ': ' + c.n + ' vendas, ' + mi(c.vgv) + '. Filtrar lista.');
    });
  }

  function desenharPendencias() {
    var p = estado.resumo.pendencias;
    $('pend-sub').textContent = !p.total
      ? 'Nenhuma venda para conferir.'
      : 'Assinatura, FID e sinal nas ' + plural(p.total, 'venda', 'vendas') + '. Uma venda pode ter mais de uma pendência.' +
        (p.temD4 ? '' : ' Assinatura indisponível: dados do D4Sign ainda não chegaram.');
    var itens = [
      { id: 'assinatura', titulo: 'Sem assinatura', desc: 'Cliente ainda não assinou o PCV', n: p.assinatura, off: !p.temD4 },
      { id: 'fid', titulo: 'FID pendente', desc: 'Venda sem número de FID', n: p.fid },
      { id: 'sinal', titulo: 'Sinal pendente', desc: 'Sem boleto/PIX nem cartão pago', n: p.sinal },
      { id: 'nenhuma', titulo: 'Sem pendência', desc: 'Assinada, com FID e sinal pago', n: p.semPendencia, off: !p.temD4 }
    ];
    var lista = $('pend-lista');
    lista.textContent = '';
    itens.forEach(function (i) {
      var b = el('button', 'pend-l' + (i.id === 'nenhuma' ? ' pend-ok' : ''));
      b.type = 'button';
      b.disabled = !!i.off || !i.n;
      var t = el('span', 'pend-t');
      t.appendChild(el('b', null, i.titulo));
      t.appendChild(el('span', null, i.desc));
      b.appendChild(t);
      b.appendChild(el('span', 'pend-n num', i.off ? '–' : fmtInt.format(i.n)));
      var barra = el('span', 'pend-barra');
      barra.setAttribute('aria-hidden', 'true');
      var cheio = el('i');
      cheio.style.width = (!i.off && p.total ? i.n / p.total * 100 : 0) + '%';
      barra.appendChild(cheio);
      b.appendChild(barra);
      b.addEventListener('click', function () {
        estado.filtro = filtroVazio();
        estado.filtro.pend = [i.id];
        $('busca').value = '';
        reiniciarOps();
        $('ops').scrollIntoView({ block: 'start' });
      });
      lista.appendChild(b);
    });
  }

  function desenharEmpreendimentos() {
    var lista = $('emp-lista');
    lista.textContent = '';
    var g = estado.resumo.empreendimentos;
    var maisEmp = $('emp-mais');
    maisEmp.hidden = g.length <= PAGINA_EMP;
    maisEmp.textContent = estado.verEmp < g.length ? 'Ver mais' : 'Ver menos';
    if (!g.length) { lista.appendChild(el('p', 'vazio', 'Nenhuma venda ' + noTexto() + '.')); return; }
    var max = g[0].n;
    g.slice(0, estado.verEmp).forEach(function (e) {
      var l = el('button', 'emp-l');
      l.type = 'button';
      l.setAttribute('aria-label', e.nome + ': ' + plural(e.n, 'venda', 'vendas') + '. Ver as vendas na lista de oportunidades.');
      l.addEventListener('click', function () { verDoEmpreendimento(e.nome); });
      l.appendChild(el('span', null, e.nome)).style.fontWeight = '500';
      var trilho = el('div', 'emp-barra');
      var bar = trilho.appendChild(el('div', 'emp-barra'));
      bar.style.width = (e.n / max * 100) + '%';
      bar.style.minWidth = '48px';
      [['com', e.comerciais, 'comerciais'], ['fac', e.facilitadas, 'facilitadas']].forEach(function (x) {
        if (!x[1]) return;
        var seg = el('div', 'emp-seg ' + x[0]);
        seg.style.flexGrow = x[1];
        seg.title = x[1] + ' ' + x[2];
        seg.appendChild(el('b', 'num', fmtInt.format(x[1])));
        seg.appendChild(el('i'));
        bar.appendChild(seg);
      });
      trilho.setAttribute('role', 'img');
      trilho.setAttribute('aria-label', e.comerciais + ' comerciais e ' + e.facilitadas + ' facilitadas');
      l.appendChild(trilho);
      l.appendChild(el('span', 'num r', fmtInt.format(e.n))).style.fontWeight = '700';
      var conf = l.appendChild(el('span', 'num r conf', e.confirmadas + ' confirm.'));
      conf.style.cssText = 'font-size:.78rem;color:var(--slate)';
      l.appendChild(el('span', 'num r', mi(e.vgv))).style.fontSize = '.82rem';
      lista.appendChild(l);
    });
  }

  /* a mesma tabela serve aos dois rankings; a escolha vale ate trocar */
  var RANKINGS = {
    equipe: { lista: 'imobiliarias', titulo: 'Por imobiliária / equipe', coluna: 'Imobiliária / equipe', um: 'imobiliária/equipe', varios: 'imobiliárias/equipes' },
    corretor: { lista: 'corretores', titulo: 'Por corretor', coluna: 'Corretor', um: 'corretor', varios: 'corretores' },
    gerente: { lista: 'gerentes', titulo: 'Por gerente regional', coluna: 'Gerente regional', um: 'gerente regional', varios: 'gerentes regionais' },
    diretor: { lista: 'diretores', titulo: 'Por diretor de vendas', coluna: 'Diretor de vendas', um: 'diretor de vendas', varios: 'diretores de vendas' }
  };

  function desenharImobiliarias() {
    var r = RANKINGS[estado.rankPor];
    var g = estado.resumo[r.lista];
    $('t-imob').textContent = r.titulo;
    $('rank-col').textContent = r.coluna;
    Array.prototype.forEach.call(document.querySelectorAll('#rank-seg [data-rank]'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.rank === estado.rankPor ? 'true' : 'false');
    });
    var corpo = $('imob-corpo');
    corpo.textContent = '';
    g.slice(0, estado.verImob).forEach(function (x, i) {
      var tr = el('tr');
      tr.addEventListener('click', function () {
        if (String(window.getSelection())) return; // so copiando um texto
        verDoRanking(x.nome);
      });
      tr.appendChild(el('td')).appendChild(el('span', 'rank-n num' + (i === 0 ? ' top' : ''), i + 1));
      var nome = tr.appendChild(el('td'));
      var rotulo = estado.rankPor === 'equipe' ? limparImob(x.nome) : titulo(x.nome);
      var botao = nome.appendChild(el('div')).appendChild(el('button', 'abrir', rotulo));
      botao.type = 'button';
      botao.setAttribute('aria-label', rotulo + ': ver as vendas na lista de oportunidades');
      if (x.equipe) nome.appendChild(el('div', 'fraco', limparImob(x.equipe) + (x.outrasEquipes ? ' +' + x.outrasEquipes : '')));
      tr.appendChild(el('td', 'num c', x.comerciais));
      tr.appendChild(el('td', 'num c', x.facilitadas));
      tr.appendChild(el('td', 'num c', x.confirmadas));
      tr.appendChild(el('td', 'num c', x.n)).style.fontWeight = '700';
      tr.appendChild(el('td', 'num r nw', mi(x.vgv)));
      corpo.appendChild(tr);
    });
    $('imob-sub').textContent = g.length > PAGINA_IMOB && estado.verImob < g.length
      ? 'Top ' + PAGINA_IMOB + ' de ' + g.length + ' por VGV'
      : plural(g.length, r.um, r.varios);
    var mais = $('imob-mais');
    mais.hidden = g.length <= PAGINA_IMOB;
    mais.textContent = estado.verImob < g.length ? 'Ver mais' : 'Ver menos';
  }

  /* clique no ranking: a lista mostra so as vendas daquela linha. Os outros
     filtros da lista saem, para ela bater com os numeros clicados */
  function verDoRanking(nome) {
    var campo = estado.rankPor; // 'equipe' usa o seletor da lista; os outros, a etiqueta
    var semNome = nome === '(sem ' + (campo === 'equipe' ? 'imobiliária' : campo) + ')';
    estado.filtro = filtroVazio();
    if (campo === 'equipe') estado.filtro.imob = semNome ? R.SEM : nome;
    else estado.filtro.pessoa = { campo: campo, nome: semNome ? '' : nome };
    $('busca').value = '';
    reiniciarOps();
    $('ops').scrollIntoView({ block: 'start' });
  }

  /* clique num empreendimento: a lista de OPs mostra so as vendas dele */
  function verDoEmpreendimento(nome) {
    estado.filtro = filtroVazio();
    estado.filtro.pessoa = { campo: 'emp', nome: nome === '(sem empreendimento)' ? '' : nome };
    $('busca').value = '';
    reiniciarOps();
    $('ops').scrollIntoView({ block: 'start' });
  }

  /* ---------- lista de OPs ---------- */
  function preencherSelects() {
    var imobs = unicos(estado.vendas, 'imob'); // inclui equipe que so tem RTC
    if (estado.vendas.some(function (v) { return !v.imob; })) imobs.push(R.SEM);
    if (imobs.indexOf(estado.filtro.imob) < 0) estado.filtro.imob = '';
    encher($('f-imob'), 'Todas as equipes', imobs, function (x) { return x === R.SEM ? '(sem imobiliária)' : limparImob(x); });
    $('f-imob').value = estado.filtro.imob;
    seletores['f-imob'].atualizar();
  }

  function filtradas() {
    var f = estado.filtro;
    var b = f.busca.trim().toLowerCase();
    return estado.vendas.filter(function (v) {
      if (!R.passaTipo(v, f.tipo, f.conf, f.pend)) return false;
      if (f.imob && (v.imob || R.SEM) !== f.imob) return false;
      if (f.pessoa && v[f.pessoa.campo] !== f.pessoa.nome) return false;
      if (f.pessoa && f.pessoa.campo === 'diretor' && v.canal !== 'house') return false; // vendas do Canal Imob nao sao do diretor
      if (!R.passaAvancado(v, f.av)) return false;
      if (b && [v.op, v.cliente, v.unidade, v.emp, v.imob, v.corretor, v.fase, v.fid].join(' ').toLowerCase().indexOf(b) < 0) return false;
      return true;
    }).sort(compararOrdem);
  }

  /* ---------- ordenacao da lista de OPs ---------- */
  var OPC_ORDEM = {
    texto: [{ id: 'asc', txt: 'Classificar de A a Z', dir: 'up' }, { id: 'desc', txt: 'Classificar de Z a A', dir: 'down' }],
    data: [{ id: 'desc', txt: 'Mais recentes primeiro', dir: 'down' }, { id: 'asc', txt: 'Mais antigas primeiro', dir: 'up' }],
    conf: [{ id: 'desc', txt: 'Confirmação mais recente', dir: 'down' }, { id: 'asc', txt: 'Confirmação mais antiga', dir: 'up' }, { id: 'sem', txt: 'Sem confirmação primeiro', dir: 'up' }],
    status: [{ id: 'pend', txt: 'Pendentes primeiro', dir: 'up' }, { id: 'ok', txt: 'Concluídas primeiro', dir: 'down' }],
    valor: [{ id: 'desc', txt: 'Maior valor primeiro', dir: 'down' }, { id: 'asc', txt: 'Menor valor primeiro', dir: 'up' }]
  };
  /* cada coluna: rotulo, tipo de menu e o valor usado para ordenar */
  var COL_ORDEM = {
    data: { txt: 'Data', tipo: 'data', val: function (v) { return v.dataConta || ''; } },
    op: { txt: 'OP / cliente', tipo: 'texto', val: function (v) { return v.cliente || ''; } },
    un: { txt: 'Unidade', tipo: 'texto', val: function (v) { return v.unidade || ''; } },
    tipo: { txt: 'Tipo', tipo: 'texto', val: function (v) { return nomeTipo(v); } },
    fase: { txt: 'Fase', tipo: 'texto', val: function (v) { return v.fase || ''; } },
    conf: { txt: 'Confirmação 2.0', tipo: 'conf', val: function (v) { return v.confirmada && v.conf ? v.conf : ''; } },
    fid: { txt: 'FID', tipo: 'status', val: function (v) { return !!v.fidOk; } },
    ass: { txt: 'Assinatura', tipo: 'status', val: function (v) { return v.assinatura === 'assinado'; } },
    sinal: { txt: 'Sinal', tipo: 'status', val: function (v) { return !!v.sinalPago; } },
    imob: { txt: 'Imobiliária / corretor', tipo: 'texto', val: function (v) { return v.imob || v.corretor ? limparImob(v.imob) + ' ' + titulo(v.corretor) : ''; } },
    valor: { txt: 'Valor', tipo: 'valor', val: function (v) { return v.valor || 0; } }
  };

  function compararOrdem(a, b) {
    var o = estado.ordem;
    if (!o) return 0;
    var c = COL_ORDEM[o.col];
    var x = c.val(a), y = c.val(b);
    if (c.tipo === 'valor') return o.opt === 'asc' ? x - y : y - x;
    if (c.tipo === 'status') return o.opt === 'pend' ? x - y : y - x;
    if (c.tipo === 'conf' && o.opt === 'sem') return (x ? 1 : 0) - (y ? 1 : 0);
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1); // vazio vai sempre para o fim
    var cmp = String(x).localeCompare(String(y), 'pt-BR', { sensitivity: 'base', numeric: true });
    return o.opt === 'desc' ? -cmp : cmp;
  }

  function opcaoOrdem(o) {
    return o ? OPC_ORDEM[COL_ORDEM[o.col].tipo].filter(function (x) { return x.id === o.opt; })[0] : null;
  }

  function desenharOrdem() {
    var o = estado.ordem;
    var opc = opcaoOrdem(o);
    Array.prototype.forEach.call(document.querySelectorAll('.ord'), function (b) {
      var ativa = !!o && b.dataset.ord === o.col;
      if (ativa) b.dataset.dir = opc.dir; else delete b.dataset.dir;
      b.parentNode.setAttribute('aria-sort', !ativa ? 'none' : opc.dir === 'up' ? 'ascending' : 'descending');
    });
    var chip = $('ord-chip');
    chip.hidden = !o;
    var t = $('ord-chip-txt');
    t.textContent = '';
    if (o) {
      t.appendChild(document.createTextNode('Ordenado por '));
      t.appendChild(el('b', null, COL_ORDEM[o.col].txt));
      t.appendChild(document.createTextNode(' · ' + opc.txt.charAt(0).toLowerCase() + opc.txt.slice(1)));
    }
  }

  function ordenarPor(o) {
    estado.ordem = o;
    fecharMenuOrdem(false);
    reiniciarOps();
  }

  var menuOrdem = null;
  function fecharMenuOrdem(devolverFoco) {
    if (!menuOrdem) return;
    var botao = menuOrdem.botao;
    menuOrdem.remove();
    menuOrdem = null;
    botao.setAttribute('aria-expanded', 'false');
    if (devolverFoco) botao.focus();
  }

  function abrirMenuOrdem(botao) {
    var aberto = menuOrdem && menuOrdem.botao === botao;
    fecharMenuOrdem(false);
    if (aberto) return;
    var col = botao.dataset.ord;
    var c = COL_ORDEM[col];
    var o = estado.ordem;
    var m = el('div', 'ord-menu');
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', 'Ordenar ' + c.txt);
    m.appendChild(el('div', 'ord-cap', 'Ordenar ' + c.txt)).setAttribute('aria-hidden', 'true');
    OPC_ORDEM[c.tipo].forEach(function (x) {
      var marcada = !!o && o.col === col && o.opt === x.id;
      var it = el('button', 'ord-item');
      it.type = 'button';
      it.setAttribute('role', 'menuitemradio');
      it.setAttribute('aria-checked', marcada ? 'true' : 'false');
      it.appendChild(el('span', null, x.txt));
      if (marcada) it.insertAdjacentHTML('beforeend', '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5l2.5 2.5L11 4.5"/></svg>');
      it.addEventListener('click', function () { ordenarPor({ col: col, opt: x.id }); botao.focus(); });
      m.appendChild(it);
    });
    if (o && o.col === col) {
      var tirar = m.appendChild(el('button', 'ord-item ord-tirar', 'Remover ordenação'));
      tirar.type = 'button';
      tirar.setAttribute('role', 'menuitem');
      tirar.addEventListener('click', function () { ordenarPor(null); botao.focus(); });
    }
    m.botao = botao;
    m.addEventListener('keydown', function (ev) {
      var itens = Array.prototype.slice.call(m.querySelectorAll('.ord-item'));
      var i = itens.indexOf(document.activeElement);
      if (ev.key === 'Escape') { ev.preventDefault(); fecharMenuOrdem(true); }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); itens[(i + 1) % itens.length].focus(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); itens[(i - 1 + itens.length) % itens.length].focus(); }
      else if (ev.key === 'Tab') fecharMenuOrdem(false);
    });
    document.body.appendChild(m);
    menuOrdem = m;
    botao.setAttribute('aria-expanded', 'true');
    var r = botao.getBoundingClientRect();
    var larg = m.offsetWidth;
    var esq = botao.parentNode.classList.contains('r') ? r.right - larg : r.left - 6;
    m.style.left = Math.max(8, Math.min(esq, document.documentElement.clientWidth - larg - 8)) + 'px';
    m.style.top = (r.bottom + 8) + 'px';
    var marcada = m.querySelector('[aria-checked="true"]') || m.querySelector('.ord-item');
    marcada.focus();
  }

  function iniciarOrdem() {
    Array.prototype.forEach.call(document.querySelectorAll('.ord'), function (b) {
      b.addEventListener('click', function (ev) { ev.stopPropagation(); abrirMenuOrdem(b); });
      b.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowDown' && !menuOrdem) { ev.preventDefault(); abrirMenuOrdem(b); }
      });
    });
    document.addEventListener('mousedown', function (ev) {
      if (menuOrdem && !menuOrdem.contains(ev.target) && ev.target.closest('.ord') !== menuOrdem.botao) fecharMenuOrdem(false);
    });
    window.addEventListener('resize', function () { fecharMenuOrdem(false); });
    window.addEventListener('scroll', function () { fecharMenuOrdem(false); }, true);
    $('ord-chip').addEventListener('click', function () { ordenarPor(null); $('ops').querySelector('.ord').focus(); });
  }

  function desenharFiltros() {
    var f = estado.filtro;
    Array.prototype.forEach.call(document.querySelectorAll('[data-seg]'), function (c) {
      c.setAttribute('aria-pressed', f[c.dataset.seg] === c.dataset.v ? 'true' : 'false');
    });
    Array.prototype.forEach.call($('f-pend').options, function (o) { o.selected = f.pend.indexOf(o.value) >= 0; });
    $('f-imob').value = f.imob;
    seletores['f-pend'].atualizar();
    seletores['f-imob'].atualizar();
    var avancados = R.contarAvancados(f.av);
    $('f-av-n').hidden = !avancados;
    $('f-av-n').textContent = avancados;
    $('f-av').setAttribute('aria-label', 'Filtros avançados' + (avancados ? ', ' + plural(avancados, 'ativo', 'ativos') : ''));
    var p = f.pessoa;
    $('f-pessoa-grupo').hidden = !p;
    $('f-pessoa-lab').textContent = p ? (p.campo === 'emp' ? 'Empreendimento' : RANKINGS[p.campo].coluna) : '';
    $('f-pessoa-nome').textContent = p ? (p.campo === 'emp' ? p.nome || '(sem empreendimento)' : titulo(p.nome) || '(sem ' + p.campo + ')') : '';
    $('f-limpar').disabled = !f.tipo && !f.conf && !f.pend.length && !f.imob && !p && !f.busca && !avancados;
  }

  function tag(cls, txt) { return el('span', 'tag ' + cls, txt); }

  function desenharOps() {
    desenharFiltros();
    desenharOrdem();
    var lista = filtradas();
    var corpo = $('ops-corpo');
    corpo.textContent = '';
    lista.slice(0, estado.verOps).forEach(function (v) {
      var tr = el('tr', v.rtc ? 'rtc' : null);
      tr.dataset.op = v.op;
      if (v.op === estado.aberta) tr.classList.add('aberta');
      tr.addEventListener('click', function () {
        if (String(window.getSelection())) return; // so copiando um texto
        abrirVenda(v.op);
      });
      var td = el('td', 'num nw');
      td.appendChild(el('div', null, dm(v.dataConta))).style.fontWeight = '700';
      td.appendChild(el('div', 'fraco', v.pelaConfirmacao ? 'Confirmação 2.0' : 'Data da venda'));
      tr.appendChild(td);

      td = el('td', 'op-cli');
      var abrir = td.appendChild(el('div')).appendChild(el('button', 'abrir num', v.op));
      abrir.type = 'button';
      abrir.setAttribute('aria-haspopup', 'dialog');
      if (v.cliente) td.appendChild(el('div', 'cli', titulo(v.cliente)));
      tr.appendChild(td);

      td = el('td');
      td.appendChild(el('div', 'nw', v.unidade)).style.fontWeight = '500';
      td.appendChild(el('div', 'fraco un-emp', v.emp));
      tr.appendChild(td);

      td = el('td', 'c');
      td.appendChild(tagTipo(v));
      var nota = v.rtc ? 'fora do resultado' : v.virouComercial ? 'era facilitada' : '';
      if (nota) td.appendChild(el('div', 'fraco', nota)).style.marginTop = '.25rem';
      tr.appendChild(td);

      tr.appendChild(el('td', null, v.fase));

      td = el('td', 'c');
      td.appendChild(v.confirmada ? tag('t-ok', 'Confirmada ' + dm(v.conf)) : tag('t-sem', 'Pendente'));
      tr.appendChild(td);

      td = el('td', 'c');
      var fid = td.appendChild(v.fidOk ? tag('t-ok', 'Aprovado') : tag('t-sem', 'Pendente'));
      if (v.fidOk) fid.title = 'FID ' + v.fid;
      tr.appendChild(td);

      td = el('td', 'c');
      var a = ASSINATURA[v.assinatura];
      if (!a) td.appendChild(el('span', 'fraco', '–'));
      else td.appendChild(tag(a.cls, a.txt));
      tr.appendChild(td);

      td = el('td', 'c');
      var sinal = td.appendChild(tagSinal(v));
      if (v.sinalPago) sinal.title = meioSinal(v);
      tr.appendChild(td);

      td = el('td');
      td.appendChild(el('div', null, limparImob(v.imob))).style.fontSize = '.8rem';
      td.appendChild(el('div', 'fraco', titulo(v.corretor)));
      tr.appendChild(td);

      tr.appendChild(el('td', 'num r nw valor', fmtReal.format(v.valor))).style.fontWeight = '700';
      corpo.appendChild(tr);
    });
    $('ops-vazio').hidden = lista.length > 0;
    /* a RTC e contada a parte: nunca entra no numero nem no VGV */
    var total = estado.resumo.total.n;
    var contam = lista.filter(function (v) { return !v.rtc; });
    var rtc = lista.length - contam.length;
    var foraTxt = rtc ? plural(rtc, 'RTC', 'RTC') + ' fora do resultado' : '';
    var txt = contam.length === total
      ? plural(total, 'venda', 'vendas') + ' ' + noTexto()
      : plural(contam.length, 'venda', 'vendas') + ' de ' + fmtInt.format(total) + ' · ' + mi(contam.reduce(function (s, v) { return s + v.valor; }, 0));
    $('ops-sub').textContent = !contam.length && rtc ? foraTxt : txt + (rtc ? ' + ' + foraTxt : '');
    var mais = $('ops-mais');
    mais.hidden = lista.length <= PAGINA_OPS;
    mais.textContent = estado.verOps < lista.length ? 'Ver mais' : 'Ver menos';
    $('exportar').disabled = !lista.length;
  }

  function exportar() {
    var cols = ['Data', 'Conta por', 'OP', 'Cliente', 'Unidade', 'Empreendimento', 'Cidade', 'Tipo', 'Era facilitada', 'Fase',
      'Data da venda', 'Data Confirmação 2.0', 'FID', 'Número do FID', 'Assinatura (D4Sign)', 'Boleto/PIX pago', 'Cartão pago', 'Ato pago não vinculado', 'Conta no resultado', 'Imobiliária', 'House/Canal Imob', 'Corretor', 'Gerente regional', 'Diretor de vendas', 'Valor'];
    /* celula que comeca com = + - @ vira formula no Excel: prefixa com ' */
    function q(v) { var s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
    function br(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }
    var linhas = filtradas().map(function (v) {
      return [br(v.dataConta), v.pelaConfirmacao ? 'Confirmação 2.0' : 'Data da venda', v.op, v.cliente, v.unidade, v.emp, v.cidade,
        nomeTipo(v), v.virouComercial ? 'Sim' : 'Não', v.fase, br(v.venda), br(v.conf),
        v.fidOk ? 'Aprovado' : 'Pendente', v.fid, ASSINATURA[v.assinatura] ? ASSINATURA[v.assinatura].txt : '',
        v.boleto ? 'Sim' : 'Não', v.cartao ? 'Sim' : 'Não', v.naoVinculado ? 'Sim' : 'Não', v.rtc ? 'Não' : 'Sim', v.imob, CANAIS[v.canal] || '', v.corretor, v.gerente, v.diretor,
        v.valor.toFixed(2).replace('.', ',')].map(q).join(';');
    });
    var csv = '﻿' + [cols.join(';')].concat(linhas).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'vendas-' + estado.mes.replace('..', '-a-') + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  /* ---------- sidebar da venda ---------- */
  function nomeTipo(v) { return v.rtc ? 'RTC' : v.tipo === 'comercial' ? 'Comercial' : 'Facilitada'; }
  function tagTipo(v) { return tag(v.rtc ? 't-roxo' : v.tipo === 'comercial' ? 't-com' : 't-fac', nomeTipo(v)); }
  function tagSinal(v) {
    if (v.sinalPago) return tag('t-ok', 'Pago');
    return v.naoVinculado ? tag('t-roxo', 'Pago, não Vinculado') : tag('t-sem', 'Pendente');
  }
  function meioSinal(v) { return v.boleto && v.cartao ? 'Boleto/PIX e cartão' : v.boleto ? 'Boleto/PIX' : 'Cartão'; }
  function dma(iso) { return iso ? dm(iso) + '/' + iso.slice(0, 4) : '—'; }
  function dmaHora(iso) { return dma(iso) + (iso && iso.length > 10 ? ' ' + iso.slice(11, 16) : ''); }
  /* 'yyyy-MM-dd HH:mm' -> '30/11 às 14:20' */
  function quandoTxt(t) {
    var m = String(t).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
    return m ? ' em ' + dm(m[1]) + ' às ' + m[2] : '';
  }

  function vendaAberta() {
    return estado.vendas.filter(function (v) { return v.op === estado.aberta; })[0];
  }

  function abrirVenda(op) {
    estado.aberta = op;
    desenharGaveta();
    marcarLinha();
    if (!$('gv').open) $('gv').showModal();
    $('gv-corpo').scrollTop = 0;
  }

  function marcarLinha() {
    Array.prototype.forEach.call($('ops-corpo').children, function (tr) {
      tr.classList.toggle('aberta', tr.dataset.op === estado.aberta);
    });
  }

  function desenharMarca(k, ligada, bloqueada, ajuda, nota, notaOk) {
    var chave = $('gv-' + k);
    chave.setAttribute('aria-checked', ligada ? 'true' : 'false');
    /* aria-disabled em vez de disabled: salvando, o foco nao se perde */
    chave.setAttribute('aria-disabled', bloqueada ? 'true' : 'false');
    $('gv-' + k + '-caixa').classList.toggle('ligada', ligada);
    $('gv-' + k + '-ajuda').textContent = ajuda;
    var p = $('gv-' + k + '-nota');
    p.hidden = !nota;
    p.textContent = nota;
    p.classList.toggle('ok', !!notaOk);
  }

  function linhasDl(id, itens) {
    var dl = $(id);
    dl.textContent = '';
    itens.forEach(function (x) {
      var d = dl.appendChild(el('div'));
      d.appendChild(el('dt', null, x[0]));
      d.appendChild(el('dd', null, x[1] || '—'));
    });
  }

  function desenharGaveta() {
    var v = vendaAberta();
    if (!v) return;
    var lista = filtradas().map(function (x) { return x.op; });
    var pos = lista.indexOf(v.op);
    if (pos >= 0) estado.abertaPos = pos;
    $('gv-ant').disabled = !lista.length || (pos >= 0 ? pos === 0 : estado.abertaPos === 0);
    $('gv-prox').disabled = !lista.length || (pos >= 0 ? pos === lista.length - 1 : estado.abertaPos >= lista.length);

    $('gv-cliente').textContent = v.cliente ? titulo(v.cliente) : v.op;
    $('gv-sub').textContent = [v.op, v.unidade, v.emp].join(' · ');
    $('gv-valor').textContent = fmtReal.format(v.valor);
    var tags = $('gv-tags');
    tags.textContent = '';
    tags.appendChild(tagTipo(v));
    tags.appendChild(tag('t-fase', v.fase));

    var semSuporte = estado.marcas === null;
    var aviso = semSuporte ? 'Para marcar, é preciso publicar a versão nova do script no Google Apps Script.' : '';
    desenharMarca('ato', v.naoVinculado, semSuporte || v.sinalPago || estado.salvando,
      'Use quando o sinal já foi pago, mas o sistema ainda não mostra.',
      v.sinalPago ? 'O sistema já identificou o ato: a tag é “Pago” e não precisa marcar.'
        : v.naoVinculado ? 'Marcado' + quandoTxt(v.atoEm) + '. Vira “Pago” sozinho quando o sistema identificar o ato.' : aviso, v.sinalPago);
    desenharMarca('rtc', v.rtc, semSuporte || estado.salvando,
      'Venda sendo refeita, que já contou no resultado antes.',
      v.rtc ? 'Fora do resultado do mês, trimestre e ano, dos empreendimentos, das imobiliárias e das pendências. Continua na lista de oportunidades. Marcada' + quandoTxt(v.rtcEm) + '.' : aviso);

    var a = ASSINATURA[v.assinatura];
    var sit = $('gv-sit');
    sit.textContent = '';
    [['Confirmação 2.0', v.confirmada ? tag('t-ok', 'Confirmada ' + dm(v.conf)) : tag('t-sem', 'Pendente')],
      ['FID' + (v.fidOk ? ' · ' + v.fid : ''), v.fidOk ? tag('t-ok', 'Aprovado') : tag('t-sem', 'Pendente')],
      ['Assinatura (D4Sign)', a ? tag(a.cls, a.txt) : el('span', null, 'Indisponível')],
      ['Sinal' + (v.sinalPago ? ' · ' + meioSinal(v) : ''), tagSinal(v)]
    ].forEach(function (x) {
      var c = sit.appendChild(el('div'));
      c.appendChild(el('span', null, x[0]));
      c.appendChild(x[1]);
    });

    linhasDl('gv-venda', [
      ['Unidade', v.unidade], ['Empreendimento', v.emp], ['Cidade', v.cidade],
      ['Data da venda', dma(v.venda)], ['Data Confirmação 2.0', dma(v.conf)],
      ['Conta no resultado por', v.rtc ? 'Não conta (RTC)' : v.pelaConfirmacao ? 'Confirmação 2.0' : 'Data da venda'],
      ['Era facilitada', v.virouComercial ? 'Sim' : 'Não'],
      ['Envio D4Sign: criação', dmaHora(v.d4Criado)],
      ['Cliente assinou PCV', dma(v.pcv)], ['1º envio à secretaria', dma(v.secretaria)],
      ['Ranking', v.ranking], ['Origem do cliente', v.origem]
    ]);
    linhasDl('gv-atend', [
      ['Imobiliária / equipe', limparImob(v.imob)], ['Canal', CANAIS[v.canal] || 'Outro'], ['Corretor', titulo(v.corretor)], ['Gerente regional', titulo(v.gerente)], ['Diretor de vendas', titulo(v.diretor)]
    ]);
  }

  function andarVenda(passo) {
    var lista = filtradas().map(function (x) { return x.op; });
    var pos = lista.indexOf(estado.aberta);
    /* a venda pode ter saido do filtro ao ser marcada: segue de onde ela estava */
    var alvo = pos >= 0 ? pos + passo : passo > 0 ? estado.abertaPos : estado.abertaPos - 1;
    if (!lista[alvo]) return;
    $('gv-erro').hidden = true;
    abrirVenda(lista[alvo]);
  }

  function salvarMarca(op, campo, valor) {
    if (!MODO_DEMO) return pedir({ acao: 'marcar', op: op, campo: campo, valor: valor }).then(function (r) { return r.marca; });
    var m = demoMarcas[op] || { ato: '', rtc: '' };
    var agora = new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }).format(new Date());
    m[campo] = valor ? agora : '';
    demoMarcas[op] = m;
    return Promise.resolve({ ato: m.ato, rtc: m.rtc });
  }

  function alternarMarca(campo) {
    var chave = $('gv-' + campo);
    var v = vendaAberta();
    if (!v || estado.salvando || chave.getAttribute('aria-disabled') === 'true') return;
    var valor = chave.getAttribute('aria-checked') !== 'true';
    var op = v.op;
    estado.salvando = true;
    $('gv-erro').hidden = true;
    $('gv-status').textContent = 'Salvando…';
    desenharGaveta();
    salvarMarca(op, campo, valor).then(function (marca) {
      estado.salvando = false;
      /* vale para todos os periodos ja carregados */
      Object.keys(estado.cache).forEach(function (k) {
        if (estado.cache[k].marcas) estado.cache[k].marcas[op] = marca;
      });
      if (!estado.senha && !MODO_DEMO) return; // saiu no meio
      if (estado.marcas) estado.marcas[op] = marca;
      R.aplicarMarcas(estado.todas, estado.marcas);
      estado.resumo = R.resumo(estado.vendas);
      desenharTudo(); // mantem os filtros e o tamanho da lista
      $('gv-status').textContent = 'Marcação salva.';
      desenharGaveta();
    }, function (f) {
      estado.salvando = false;
      if (f.codigo === 'senha') { sair(MSG_SENHA); return; }
      $('gv-status').textContent = '';
      $('gv-erro').textContent = 'Não foi possível salvar a marcação. ' + (f.mensagem || '');
      $('gv-erro').hidden = false;
      desenharGaveta();
    });
  }

  function iniciarGaveta() {
    var janela = $('gv');
    $('gv-fechar').addEventListener('click', function () { janela.close(); });
    $('gv-ant').addEventListener('click', function () { andarVenda(-1); });
    $('gv-prox').addEventListener('click', function () { andarVenda(1); });
    $('gv-ato').addEventListener('click', function () { alternarMarca('ato'); });
    $('gv-rtc').addEventListener('click', function () { alternarMarca('rtc'); });
    /* clique no fundo escuro fecha */
    janela.addEventListener('click', function (ev) { if (ev.target === janela) janela.close(); });
    janela.addEventListener('close', function () {
      if (janela.open) return; // o aviso pode chegar depois de reabrirem
      var op = estado.aberta;
      estado.aberta = '';
      $('gv-erro').hidden = true;
      $('gv-status').textContent = '';
      marcarLinha();
      var linha = $('ops-corpo').querySelector('tr[data-op="' + CSS.escape(op) + '"] .abrir');
      if (linha) linha.focus({ preventScroll: true });
    });
  }

  /* ---------- filtros avancados (popup): so vale depois de Aplicar ---------- */
  /* id do select -> campo do filtro; os que tem 'venda' tiram as opcoes das vendas */
  var AV_LISTAS = [
    { id: 'av-gerente', campo: 'gerentes', venda: 'gerente', vazio: 'Todos', rotulo: titulo, semNome: 'Sem gerente' },
    { id: 'av-fase', campo: 'fases', venda: 'fase', vazio: 'Todas as fases' },
    { id: 'av-emp', campo: 'emps', venda: 'emp', vazio: 'Todos' },
    { id: 'av-corretor', campo: 'corretores', venda: 'corretor', vazio: 'Todos', rotulo: titulo },
    { id: 'av-assin', campo: 'assinaturas', vazio: 'Todas' },
    { id: 'av-sinal', campo: 'sinais', vazio: 'Todos' },
    { id: 'av-ranking', campo: 'rankings', venda: 'ranking', vazio: 'Todos', semNome: 'Sem ranking' },
    { id: 'av-origem', campo: 'origens', venda: 'origem', vazio: 'Todas', semNome: 'Sem origem' }
  ];

  /* o que ja esta marcado continua na lista, para dar para desmarcar */
  function opcoesDe(l, marcados) {
    var valores = unicos(estado.vendas, l.venda);
    if (l.semNome && estado.vendas.some(function (v) { return !v[l.venda]; })) valores.push(R.SEM);
    return valores.concat(marcados.filter(function (m) { return valores.indexOf(m) < 0; }));
  }

  function preencherAvancados(av) {
    AV_LISTAS.forEach(function (l) {
      var sel = $(l.id);
      var marcados = av[l.campo];
      if (l.venda) {
        encher(sel, null, opcoesDe(l, marcados), function (v) { return v === R.SEM ? l.semNome : l.rotulo ? l.rotulo(v) : v; });
      }
      Array.prototype.forEach.call(sel.options, function (o) { o.selected = marcados.indexOf(o.value) >= 0; });
      seletores[l.id].atualizar();
    });
    /* sem D4Sign a assinatura e desconhecida */
    $('av-assin-botao').disabled = !estado.resumo.pendencias.temD4;
    $('av-data-base').value = av.dataBase;
    seletores['av-data-base'].atualizar();
    $('av-data-de').value = av.dataDe;
    $('av-data-ate').value = av.dataAte;
    $('av-valor-de').value = av.valorDe === null ? '' : av.valorDe.toLocaleString('pt-BR');
    $('av-valor-ate').value = av.valorAte === null ? '' : av.valorAte.toLocaleString('pt-BR');
  }

  function lerAvancados() {
    var av = R.avancadoVazio();
    AV_LISTAS.forEach(function (l) { av[l.campo] = selecionados($(l.id)); });
    av.dataBase = $('av-data-base').value;
    av.dataDe = $('av-data-de').value;
    av.dataAte = $('av-data-ate').value;
    av.valorDe = R.lerValor($('av-valor-de').value);
    av.valorAte = R.lerValor($('av-valor-ate').value);
    return av;
  }

  function iniciarAvancados() {
    AV_LISTAS.forEach(function (l) { seletores[l.id] = window.Seletor.criar($(l.id), { vazio: l.vazio, varias: 'marcados' }); });
    seletores['av-data-base'] = window.Seletor.criar($('av-data-base'));
    var janela = $('av');
    $('f-av').addEventListener('click', function () {
      preencherAvancados(estado.filtro.av);
      janela.showModal();
      $('av-corpo').scrollTop = 0;
    });
    $('av-fechar').addEventListener('click', function () { janela.close(); });
    /* clique no fundo escuro (o form cobre a janela toda) fecha sem aplicar */
    janela.addEventListener('click', function (ev) { if (ev.target === janela) janela.close(); });
    janela.addEventListener('close', function () {
      Object.keys(seletores).forEach(function (id) { if (id.indexOf('av-') === 0) seletores[id].fechar(false); });
    });
    /* lista aberta no fim da janela: rola ate ela aparecer */
    $('av-corpo').addEventListener('click', function (ev) {
      var botao = ev.target.closest('.sel-botao');
      if (botao && botao.getAttribute('aria-expanded') === 'true') botao.nextElementSibling.scrollIntoView({ block: 'nearest' });
    });
    $('av-limpar').addEventListener('click', function () { preencherAvancados(R.avancadoVazio()); });
    $('av-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      estado.filtro.av = lerAvancados();
      janela.close();
      reiniciarOps();
    });
  }

  function selecionados(sel) {
    return Array.prototype.filter.call(sel.options, function (o) { return o.selected; }).map(function (o) { return o.value; });
  }

  function reiniciarOps() { estado.verOps = PAGINA_OPS; desenharOps(); }

  /* ao fechar um card, a pagina volta para ele */
  function voltarAo(botao) { botao.closest('section').scrollIntoView({ block: 'nearest' }); }

  function iniciarControles() {
    ['g-canal', 'f-imob'].forEach(function (id) { seletores[id] = window.Seletor.criar($(id)); });
    seletores['g-emp'] = window.Seletor.criar($('g-emp'), { vazio: 'Todos os empreendimentos', varias: 'selecionados' });
    seletores['g-cidade'] = window.Seletor.criar($('g-cidade'), { vazio: 'Todas as cidades', varias: 'cidades' });
    seletores['g-regional'] = window.Seletor.criar($('g-regional'), { vazio: 'Todas as regionais', varias: 'regionais' });
    seletores['f-pend'] = window.Seletor.criar($('f-pend'), { vazio: 'Todas as situações' });
    iniciarPeriodo();
    iniciarAvancados();
    iniciarAno();
    iniciarGaveta();
    iniciarOrdem();
    $('tentar').addEventListener('click', function () { carregar(estado.mes); });

    Array.prototype.forEach.call(document.querySelectorAll('#matriz .cel'), function (b) {
      b.addEventListener('click', function () {
        estado.filtro.tipo = b.dataset.tipo;
        estado.filtro.conf = b.dataset.conf;
        estado.filtro.pend = [];
        reiniciarOps();
        $('ops').scrollIntoView({ block: 'start' });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-seg]'), function (c) {
      c.addEventListener('click', function () {
        estado.filtro[c.dataset.seg] = c.dataset.v;
        reiniciarOps();
      });
    });
    $('f-pend').addEventListener('change', function () {
      var antes = estado.filtro.pend;
      var marcadas = selecionados(this);
      /* "Sem pendencia" nao combina com as outras: vale a que foi marcada por ultimo */
      if (marcadas.indexOf('nenhuma') >= 0 && marcadas.length > 1) {
        marcadas = antes.indexOf('nenhuma') < 0 ? ['nenhuma'] : marcadas.filter(function (x) { return x !== 'nenhuma'; });
      }
      estado.filtro.pend = marcadas;
      reiniciarOps();
    });
    $('f-imob').addEventListener('change', function () { estado.filtro.imob = this.value; reiniciarOps(); });
    $('f-pessoa').addEventListener('click', function () { estado.filtro.pessoa = null; reiniciarOps(); $('f-limpar').focus(); });
    $('f-limpar').addEventListener('click', function () {
      estado.filtro = filtroVazio();
      $('busca').value = '';
      reiniciarOps();
    });
    $('g-regional').addEventListener('change', function () {
      estado.geral.regionais = selecionados(this);
      estado.geral = R.ajustarGeral(estado.geral, estado.todas);
      aplicarGeral();
    });
    $('g-emp').addEventListener('change', function () {
      estado.geral.emps = selecionados(this);
      aplicarGeral();
    });
    $('g-cidade').addEventListener('change', function () {
      var cidades = selecionados(this);
      estado.geral.cidades = cidades;
      /* a cidade agora vem do cadastro em cada venda, nao do nome do empreendimento */
      if (cidades.length) estado.geral.emps = estado.geral.emps.filter(function (e) {
        return estado.todas.some(function (v) { return v.emp === e && cidades.indexOf(v.cidade) >= 0; });
      });
      aplicarGeral();
    });
    $('g-canal').addEventListener('change', function () { estado.geral.canal = this.value; aplicarGeral(); });
    $('g-limpar').addEventListener('click', function () { estado.geral = geralVazio(); aplicarGeral(); });
    var t;
    $('busca').addEventListener('input', function () {
      var v = this.value;
      clearTimeout(t);
      t = setTimeout(function () { estado.filtro.busca = v; reiniciarOps(); }, 150);
    });
    $('ops-mais').addEventListener('click', function () {
      var fechar = estado.verOps === Infinity;
      estado.verOps = fechar ? PAGINA_OPS : Infinity;
      desenharOps();
      if (fechar) voltarAo(this);
    });
    $('emp-mais').addEventListener('click', function () {
      var fechar = estado.verEmp === Infinity;
      estado.verEmp = fechar ? PAGINA_EMP : Infinity;
      desenharEmpreendimentos();
      if (fechar) voltarAo(this);
    });
    $('imob-mais').addEventListener('click', function () {
      var fechar = estado.verImob === Infinity;
      estado.verImob = fechar ? PAGINA_IMOB : Infinity;
      desenharImobiliarias();
      if (fechar) voltarAo(this);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#rank-seg [data-rank]'), function (b) {
      b.addEventListener('click', function () {
        if (estado.rankPor === b.dataset.rank) return;
        estado.rankPor = b.dataset.rank;
        estado.verImob = PAGINA_IMOB;
        desenharImobiliarias();
      });
    });
    $('exportar').addEventListener('click', exportar);
  }

  iniciarGate();
  iniciarControles();
  var salva = null;
  try { salva = sessionStorage.getItem(CHAVE_SESSAO); } catch (e) { /* ignora */ }
  if (salva) { estado.senha = salva; mostrarApp(); carregar(estado.mes); }
  else mostrarGate('');
})();
