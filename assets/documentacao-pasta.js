/* ============================================================
   DOCUMENTACAO DO CLIENTE - estado da pasta e checklist
   ------------------------------------------------------------
   Funcoes puras (sem DOM, sem rede). Toda funcao devolve um estado
   novo; o estado e JSON puro e nunca guarda o texto bruto do OCR.
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var noNode = typeof module !== 'undefined' && module.exports;
  var Regras = noNode ? require('./documentacao-regras.js') : raiz.DocRegras;
  var Leitura = noNode ? require('./documentacao-leitura.js') : raiz.DocLeitura;

  var TIPOS_COMPARTILHADOS = { cert_casamento: 1, cert_uniao: 1 };
  var TIPOS_HOLERITE = { holerite: 1, prolabore: 1 };
  var TIPOS_FGTS = { ctps: 1, fgts: 1, ir: 1 };
  var TIPOS_ID = ['cnh', 'rg', 'cpf', 'passaporte', 'rne'];
  // documentos que saem no nome do proprio cliente (o comprovante de residencia tem regra propria)
  var TIPOS_NOMINAIS = TIPOS_ID.concat(['ctps', 'holerite', 'prolabore', 'extrato', 'ir', 'fgts']);
  var FEMININOS = { cnh: 1, ctps: 1, cert_nascimento: 1, cert_casamento: 1, cert_obito: 1, decl_resid: 1, simples: 1 };
  var MAX_ATRASO_HOLERITE = 2; // meses antes do mes atual
  var MAX_ATRASO_EXTRATO = 2;  // a sequencia de extratos precisa terminar ate aqui

  // quais campos cada tipo de documento pode preencher no comprador
  var CAMPOS_POR_TIPO = {
    nome: ['cnh', 'rg', 'cpf', 'passaporte', 'rne', 'ctps', 'holerite', 'prolabore'],
    cpf: ['cnh', 'rg', 'cpf', 'passaporte', 'rne', 'ctps', 'holerite', 'prolabore'],
    rg: ['cnh', 'rg', 'rne'],
    nascimento: ['cnh', 'rg', 'cpf', 'passaporte', 'rne', 'ctps', 'cert_nascimento'],
    endereco: ['resid', 'decl_resid'],
    empregador: ['holerite', 'prolabore', 'ctps'],
    rendaBruta: ['holerite', 'prolabore'],
    admissao: ['holerite', 'prolabore', 'ctps']
  };

  // ---------- utilidades ----------

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }

  function achar(lista, fn) {
    for (var i = 0; i < lista.length; i++) { if (fn(lista[i])) return lista[i]; }
    return null;
  }

  function contem(lista, v) { return lista.indexOf(v) >= 0; }

  function partesData(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? { a: +m[1], m: +m[2], d: +m[3] } : null;
  }

  function dias(deISO, ateISO) {
    var a = partesData(deISO), b = partesData(ateISO);
    if (!a || !b) return null;
    return Math.round((Date.UTC(b.a, b.m - 1, b.d) - Date.UTC(a.a, a.m - 1, a.d)) / 86400000);
  }

  // 'AAAA-MM' -> numero de meses desde o ano 0
  function mesesDe(comp) {
    var m = /^(\d{4})-(\d{2})/.exec(String(comp || ''));
    return m ? (+m[1]) * 12 + (+m[2] - 1) : null;
  }

  function semAcento(s) {
    var t = String(s == null ? '' : s);
    if (t.normalize) t = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return t;
  }

  function tokensNome(s) {
    var t = semAcento(s).toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/);
    return t.filter(function (x) { return x && x !== 'DE' && x !== 'DA' && x !== 'DO' && x !== 'DOS' && x !== 'DAS' && x !== 'E'; });
  }

  // vazio em qualquer lado conta como igual; senao primeiro e ultimo nome precisam bater
  function nomesBatem(a, b) {
    var x = tokensNome(a), y = tokensNome(b);
    if (!x.length || !y.length) return true;
    return x[0] === y[0] && x[x.length - 1] === y[y.length - 1];
  }

  function soDigitos(s) { return String(s || '').replace(/\D/g, ''); }

  function indiceDoItem(itemId) {
    var n = parseInt(String(itemId || '').split(':')[0], 10);
    return isNaN(n) ? -1 : n;
  }

  function chaveDoItem(itemId) {
    var p = String(itemId || '').split(':');
    return p.length > 1 ? p.slice(1).join(':') : '';
  }

  function tipoDe(doc) { return doc.leitura ? doc.leitura.tipo : null; }

  function listarItens(e) { return Regras.listarItens(e.config); }

  function buscarDoc(e, docId) {
    return achar(e.documentos, function (d) { return d.id === docId; });
  }

  function itemPorId(e, itemId) {
    if (itemId == null) return null;
    return achar(listarItens(e), function (it) { return it.id === itemId; });
  }

  function tiposDoItem(e, itemId) {
    var it = itemPorId(e, itemId);
    return it ? it.tipos.slice() : null;
  }
  function mesmosTipos(a, b) { return !!a && !!b && a.join() === b.join(); }

  function leituraVazia() {
    return { tipo: null, confianca: 0, dataEmissao: null, competencias: [], nomeLido: null, temCpf: false, campos: {} };
  }

  // certidao de casamento e de uniao estavel valem para todos os compradores
  function espalharCompartilhado(e, d) {
    if (!TIPOS_COMPARTILHADOS[tipoDe(d)]) return;
    d.compradores = e.compradores.map(function (c, i) { return i; });
  }

  function minusculaInicial(t) {
    t = String(t || '');
    if (/^[0-9]/.test(t) || /^[A-Z]{2}/.test(t) || /^(Imposto de Renda|Contrato Social)/.test(t)) return t;
    return t.charAt(0).toLowerCase() + t.slice(1);
  }

  function textoOrigem(tipo) {
    return 'Lido ' + (FEMININOS[tipo] ? 'da ' : 'do ') + Leitura.rotuloOrigem(tipo);
  }

  // ---------- criacao e configuracao ----------

  function compradorVazio() { return { dados: {}, origem: {}, origemDoc: {} }; }

  function novaPasta(config) {
    var cfg = clonar(config);
    var comp = [];
    for (var i = 0; i < (cfg.compradores || []).length; i++) comp.push(compradorVazio());
    return { config: cfg, venda: { empreendimento: '', unidade: '', corretor: '' }, compradores: comp, documentos: [] };
  }

  function reconfigurar(estado, config) {
    var e = clonar(estado);
    e.config = clonar(config);
    var n = (config.compradores || []).length;
    var comp = [];
    for (var i = 0; i < n; i++) comp.push(e.compradores[i] || compradorVazio());
    e.compradores = comp;

    var itens = listarItens(e);
    e.documentos.forEach(function (d) {
      d.compradores = d.compradores.filter(function (i) { return i < n; });
      if (d.itemId == null) return;
      var it = achar(itens, function (x) { return x.id === d.itemId; });
      var tipo = tipoDe(d);
      // o id do item se repete com outro sentido em outro perfil: sem tipo, so fica se o item pede os mesmos documentos
      var ok = it && (tipo == null ? mesmosTipos(it.tipos, tiposDoItem(estado, d.itemId)) : contem(it.tipos, tipo)) && indiceDoItem(d.itemId) < n;
      if (!ok) {
        d.itemId = null; d.compradores = []; d.confirmado = false;
        if (d.lugar) { d.lugar = 'sugestao'; d.divergencia = null; }
      }
    });
    refazerDados(e);
    return e;
  }

  // ---------- documentos ----------

  function adicionarDocumento(estado, dados) {
    var e = clonar(estado);
    var it = itemPorId(e, dados.itemId);
    // tiposDoItem: o que o item pedia quando o arquivo foi anexado (a senha pode demorar e o perfil mudar)
    if (it && dados.tiposDoItem && !mesmosTipos(it.tipos, dados.tiposDoItem)) it = null;
    e.documentos.push({
      id: dados.id, nome: dados.nome, paginas: clonar(dados.paginas || []),
      itemId: it ? it.id : null, compradores: it ? [it.comprador] : [], leitura: null, confirmado: false,
      // 'item': o corretor anexou por ali; 'sugestao': a ferramenta sugeriu; 'aceito': o corretor confirmou
      lugar: it ? 'item' : 'sugestao', tipoDefinido: false, divergencia: null,
      qualidade: clonar(dados.qualidade || []), processando: true
    });
    return e;
  }

  // com dois compradores quem decide e repartir()
  function sugerirCompradores(e, tipo) {
    if (TIPOS_COMPARTILHADOS[tipo]) return e.compradores.map(function (c, i) { return i; });
    return e.compradores.length === 1 ? [0] : [];
  }

  // primeiro item do comprador que aceita o tipo; prefere o item dedicado (ctps) e o ainda nao conferido
  function sugerirItem(e, tipo, comprador, hojeISO) {
    if (!tipo) return null;
    var candidatos = listarItens(e).filter(function (it) {
      return it.comprador === comprador && contem(it.tipos, tipo);
    });
    if (!candidatos.length) return null;
    // quem usa FGTS: ctps, extrato do FGTS e IR vao primeiro ao item do FGTS enquanto faltar aquele tipo
    var fgts = achar(candidatos, function (it) { return it.chave === 'fgts' && it.todosOsTipos; });
    if (fgts && !docsDoItem(e, fgts).some(function (d) { return tipoDe(d) === tipo; })) return fgts.id;
    var dedicado = achar(candidatos, function (it) { return it.tipos.length === 1 && it.tipos[0] === tipo; });
    if (dedicado) return dedicado.id;
    var pendente = achar(candidatos, function (it) { return estadoItem(e, it, hojeISO).estado !== 'conferido'; });
    return (pendente || candidatos[0]).id;
  }

  // guarda so os campos estruturados que o tipo pode preencher (nunca texto bruto)
  function camposEstruturados(tipo, campos) {
    var out = {};
    if (!tipo) return out;
    Object.keys(CAMPOS_POR_TIPO).forEach(function (campo) {
      var v = campos[campo];
      if (v != null && v !== '' && contem(CAMPOS_POR_TIPO[campo], tipo)) out[campo] = v;
    });
    return out;
  }

  function camposLidos(campos) {
    var out = {};
    Object.keys(CAMPOS_POR_TIPO).forEach(function (campo) { if (campos[campo]) out[campo] = campos[campo]; });
    return out;
  }

  // ---------- de quem e o documento ----------

  function distanciaUm(a, b) { // uma letra trocada, a mais ou a menos
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0;
    while (i < a.length && a.charAt(i) === b.charAt(i)) i++;
    var x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
  }

  // o leitor troca uma letra ou corta o fim; PAULO e PAULA, porem, sao pessoas diferentes
  function palavraParecida(a, b) {
    if (a === b) return true;
    if (a.length === 1 || b.length === 1) return a.charAt(0) === b.charAt(0);
    if (/[AO]$/.test(a) && /[AO]$/.test(b) && a.slice(0, -1) === b.slice(0, -1)) return false;
    return Math.min(a.length, b.length) >= 5 && distanciaUm(a, b);
  }

  function nomesParecidos(a, b) {
    var x = tokensNome(a), y = tokensNome(b);
    if (!x.length || !y.length) return true;
    var fx = x[x.length - 1], fy = y[y.length - 1];
    var cortado = fx.length >= 3 && fy.length >= 3 && (fx.indexOf(fy) === 0 || fy.indexOf(fx) === 0);
    return palavraParecida(x[0], y[0]) && (cortado || palavraParecida(fx, fy));
  }

  // CPF igual decide; CPFs diferentes so passam com o nome identico (leitura ruim de um deles)
  function mesmaPessoa(a, b) {
    var ca = soDigitos(a.cpf), cb = soDigitos(b.cpf);
    if (ca && cb && ca === cb) return true;
    if (!a.nome || !b.nome) return !(ca && cb);
    if (ca && cb) return tokensNome(a.nome).join(' ') === tokensNome(b.nome).join(' ');
    return nomesParecidos(a.nome, b.nome);
  }

  function pessoaDoDoc(d) {
    var l = d.leitura || {};
    return { nome: l.nomeLido || '', cpf: l.cpfLido || (l.campos && l.campos.cpf) || '' };
  }

  // 0: identificacao; 1: holerite e pro-labore; 2: os demais. Quem vem antes manda nos dados
  function pesoDoDoc(d) {
    return contem(TIPOS_ID, tipoDe(d)) ? 0 : (TIPOS_HOLERITE[tipoDe(d)] ? 1 : 2);
  }

  function lidosDoComprador(e, idx) {
    var docs = e.documentos.filter(function (d) {
      return contem(d.compradores, idx) && !d.processando && !d.divergencia && tipoDe(d) && !TIPOS_COMPARTILHADOS[tipoDe(d)];
    });
    return docs.map(function (d, i) {
      var mes = TIPOS_HOLERITE[tipoDe(d)] ? maiorCompetencia([d]) : null;
      return { d: d, i: i, peso: pesoDoDoc(d), mes: mes ? mesesDe(mes) : 0 };
    }).sort(function (a, b) { return a.peso - b.peso || b.mes - a.mes || a.i - b.i; }).map(function (x) { return x.d; });
  }

  // quem e o comprador: o digitado a mao, ou o primeiro documento que diz o nome. null quando ninguem disse
  function identidade(e, idx, filtro) {
    var c = e.compradores[idx];
    if (!c) return null;
    var p = { nome: c.origem.nome === 'manual' ? c.dados.nome : '', cpf: c.origem.cpf === 'manual' ? c.dados.cpf : '' };
    if (p.nome || p.cpf) return p;
    var d = achar(lidosDoComprador(e, idx), function (x) {
      var q = pessoaDoDoc(x);
      return pesoDoDoc(x) < 2 && (q.nome || q.cpf) && (!filtro || filtro(x));
    });
    if (!d) return null;
    p = pessoaDoDoc(d);
    p.doc = d.id;
    return p;
  }

  // nome lido diferente do comprador, ainda nao conferido pelo corretor
  function outraPessoa(e, idx, d) {
    if (d.confirmado || d.divergencia || !contem(TIPOS_NOMINAIS, tipoDe(d))) return false;
    var perfil = e.config.compradores[idx] && e.config.compradores[idx].perfil;
    if (tipoDe(d) === 'extrato' && perfil === 'pj') return false; // a conta e da empresa
    var quem = identidade(e, idx);
    return !!quem && quem.doc !== d.id && !mesmaPessoa(quem, pessoaDoDoc(d));
  }

  // refaz tudo o que veio dos documentos; o digitado a mao nunca muda
  function refazerDados(e) {
    e.compradores.forEach(function (c, idx) {
      if (!c.origemDoc) c.origemDoc = {};
      Object.keys(c.origemDoc).forEach(function (campo) {
        if (c.origem[campo] !== 'manual') { delete c.dados[campo]; delete c.origem[campo]; }
        delete c.origemDoc[campo];
      });
      lidosDoComprador(e, idx).forEach(function (d) {
        if (outraPessoa(e, idx, d)) return;
        var campos = d.leitura.campos || {};
        Object.keys(campos).forEach(function (campo) {
          if (c.origem[campo] === 'manual' || c.dados[campo]) return;
          c.dados[campo] = campos[campo];
          c.origem[campo] = textoOrigem(tipoDe(d));
          c.origemDoc[campo] = d.id;
        });
      });
    });
  }

  // dois compradores: reparte por pessoa o que o corretor ainda nao colocou no lugar.
  // As identificacoes dizem quem e quem; sem elas o documento continua perguntando
  function repartir(e, hojeISO) {
    var n = e.compradores.length;
    if (n < 2) return;
    var soltos = e.documentos.filter(function (d) {
      return !d.processando && tipoDe(d) && !TIPOS_COMPARTILHADOS[tipoDe(d)] &&
        (d.lugar === 'sugestao' || (d.lugar === 'aceito' && !d.compradores.length && d.itemId != null));
    });
    if (!soltos.length) return;
    var pessoas = e.compradores.map(function (c, i) { return identidade(e, i, function (x) { return !contem(soltos, x); }); });
    function donos(d) {
      var q = pessoaDoDoc(d), out = [];
      if (!q.nome && !q.cpf) return out;
      pessoas.forEach(function (p, i) {
        if (p && ((p.nome && q.nome) || (p.cpf && q.cpf)) && mesmaPessoa(p, q)) out.push(i);
      });
      return out;
    }
    var ids = soltos.filter(function (d) { var q = pessoaDoDoc(d); return pesoDoDoc(d) === 0 && (q.nome || q.cpf); });
    function ocupar(d, i) { if (i >= 0 && i < n && !pessoas[i] && !donos(d).length) pessoas[i] = pessoaDoDoc(d); }
    // uma identificacao sozinha nao diz se e do comprador 1 ou do 2; com outra ja da para propor
    var novas = [];
    ids.forEach(function (d) {
      var q = pessoaDoDoc(d);
      if (!donos(d).length && !novas.some(function (x) { return mesmaPessoa(x, q); })) novas.push(q);
    });
    if (novas.length > 1 || pessoas.some(function (x) { return x; })) {
      ids.forEach(function (d) { if (d.compradores.length === 1) ocupar(d, d.compradores[0]); }); // quem ja tinha lugar fica
      ids.forEach(function (d) { ocupar(d, pessoas.indexOf(null)); });
    }

    soltos.forEach(function (d) { d.itemId = null; }); // nenhum conta a si mesmo ao escolher o item
    soltos.forEach(function (d) {
      var quem = donos(d);
      d.compradores = quem.length === 1 ? quem : [];
      d.itemId = sugerirItem(e, tipoDe(d), d.compradores.length ? d.compradores[0] : 0, hojeISO);
    });
  }

  function redistribuir(estado, hojeISO) {
    var e = clonar(estado);
    repartir(e, hojeISO);
    refazerDados(e);
    return e;
  }

  function aplicarLeitura(estado, docId, resultado, hojeISO) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    var campos = resultado.campos || {};
    var tipo = resultado.tipo || null;
    var it = d.lugar === 'item' ? itemPorId(e, d.itemId) : null;
    var lido = tipo; // de que tipo sao os campos lidos
    if (it) {
      var seguro = !!tipo && (resultado.confianca || 0) >= Leitura.LIMIAR_SEGURO;
      var aceito = seguro && contem(it.tipos, tipo);
      d.divergencia = seguro && !aceito ? tipo : null;
      tipo = it.tipos.length === 1 ? it.tipos[0] : (aceito ? tipo : null);
      d.tipoDefinido = !!tipo;
      lido = d.divergencia || tipo;
    }

    d.leitura = {
      tipo: tipo,
      confianca: resultado.confianca || 0,
      dataEmissao: campos.dataEmissao || null,
      competencias: (campos.competencias || []).slice(),
      nomeLido: campos.nome || null,
      temCpf: !!campos.cpf,
      campos: camposEstruturados(lido, campos)
    };
    if (campos.cpf && !d.leitura.campos.cpf) d.leitura.cpfLido = campos.cpf; // so para saber de quem e
    if (!lido && Object.keys(campos).length) d.leitura.lidos = camposLidos(campos); // aproveitados quando o corretor disser o tipo
    d.processando = false;
    d.confirmado = false;

    if (it) {
      d.compradores = [it.comprador];
      espalharCompartilhado(e, d);
      repartir(e, hojeISO);
      refazerDados(e);
      return e;
    }

    d.compradores = e.compradores.length ? sugerirCompradores(e, tipo) : [];
    var principal = d.compradores.length ? d.compradores[0] : 0;
    d.itemId = e.compradores.length ? sugerirItem(e, tipo, principal, hojeISO) : null;
    repartir(e, hojeISO);
    refazerDados(e);
    return e;
  }

  // o documento parece outro: 'manter' no item escolhido ou 'mover' para o item do tipo lido
  function resolverDivergencia(estado, docId, escolha, hojeISO) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d || !d.divergencia) return e;
    var visto = d.divergencia;
    d.divergencia = null;
    if (escolha === 'mover') {
      var principal = d.compradores.length ? d.compradores[0] : 0;
      d.leitura.tipo = visto;
      d.tipoDefinido = true;
      d.lugar = 'aceito';
      d.itemId = null; // o documento nao pode contar a si mesmo ao escolher o item
      d.itemId = sugerirItem(e, visto, principal, hojeISO);
      espalharCompartilhado(e, d);
    } else {
      d.leitura.campos = camposEstruturados(tipoDe(d), d.leitura.campos);
    }
    refazerDados(e);
    return e;
  }

  function sugestoes(e, hojeISO) {
    return e.documentos.filter(function (d) { return d.lugar === 'sugestao' && !d.processando; }).map(function (d) {
      var it = itemPorId(e, d.itemId);
      var conf = d.leitura ? d.leitura.confianca : 0;
      return { doc: d, item: it, segura: !!(it && tipoDe(d) && conf >= Leitura.LIMIAR_SEGURO && d.compradores.length) };
    });
  }

  function aceitarSugestao(estado, docId) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (d && d.lugar === 'sugestao' && d.itemId != null) {
      d.lugar = 'aceito';
      d.tipoDefinido = !!tipoDe(d); // confirma o tipo e o lugar, nao o conteudo
    }
    return e;
  }

  function aceitarSeguras(estado, hojeISO) {
    return sugestoes(estado, hojeISO).reduce(function (e, s) {
      return s.segura ? aceitarSugestao(e, s.doc.id) : e;
    }, clonar(estado));
  }

  // o que o corretor respondeu ali mesmo; nao confirma o documento
  function informar(estado, docId, dados) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    if (!d.leitura) d.leitura = leituraVazia();
    if (dados.dataEmissao) d.leitura.dataEmissao = dados.dataEmissao;
    if (dados.competencias) d.leitura.competencias = dados.competencias.slice();
    refazerDados(e); // o mes decide de qual holerite vem a renda
    return e;
  }

  // a unica pergunta que a tela precisa fazer sobre este documento
  function oQueFalta(e, docId) {
    var d = buscarDoc(e, docId);
    var it = d && !d.processando && !d.divergencia ? itemPorId(e, d.itemId) : null;
    if (!it) return null;
    var tipo = tipoDe(d);
    if (!tipo) return 'tipo';
    var semMeses = !d.leitura.competencias.length && !d.confirmado;
    if (TIPOS_HOLERITE[tipo] && semMeses && d.lugar) return 'mes';
    // confirmar nao inventa os meses: sem eles nao da para saber o que falta
    if (tipo === 'extrato' && it.periodoMeses != null && !d.leitura.competencias.length) return 'periodo';
    if (faltaData(e, docId)) return 'data';
    if (d.lugar !== 'sugestao' && d.compradores.some(function (i) { return outraPessoa(e, i, d); })) return 'pessoa';
    return it.confirmarAtualizada && !d.confirmado && d.lugar && d.lugar !== 'sugestao' ? 'atualizada' : null;
  }

  // a leitura terminou: vale o lugar que o documento tem agora, nao o de quando entrou na fila
  function concluirLeitura(estado, docId, r, hojeISO) {
    var d = buscarDoc(estado, docId);
    if (!d) return clonar(estado);
    var e = adicionarDocumento(remover(estado, docId), {
      id: d.id, nome: d.nome, paginas: r.paginas, qualidade: r.qualidade, itemId: d.lugar === 'item' ? d.itemId : null
    });
    return aplicarLeitura(e, docId, r.leitura, hojeISO);
  }

  function mover(estado, docId, destino) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    var chaveAntes = chaveDoItem(d.itemId);
    d.itemId = destino.itemId == null ? null : destino.itemId;
    d.lugar = 'aceito';
    // so trocar o comprador nao responde se o documento e mesmo o do item
    if (d.divergencia && !(d.itemId != null && chaveDoItem(d.itemId) === chaveAntes)) {
      var novo = itemPorId(e, d.itemId), visto = d.divergencia;
      d.divergencia = null;
      if (novo && contem(novo.tipos, visto)) d.leitura.tipo = visto;
      else if (!novo || !contem(novo.tipos, tipoDe(d))) d.leitura.tipo = null;
      d.tipoDefinido = !!d.leitura.tipo;
      d.leitura.campos = camposEstruturados(tipoDe(d), d.leitura.campos);
    }
    if (destino.compradores) {
      d.compradores = destino.compradores.slice();
    } else if (d.itemId == null) {
      d.compradores = [];
    } else {
      var idx = indiceDoItem(d.itemId);
      if (d.compradores.indexOf(idx) < 0) d.compradores = [idx];
    }
    d.compradores = d.compradores.filter(function (i) { return i >= 0 && i < e.compradores.length; });
    refazerDados(e);
    return e;
  }

  function confirmar(estado, docId, extra) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    d.confirmado = true;
    if (d.itemId != null) d.lugar = 'aceito';
    if (extra && extra.dataEmissao) {
      if (!d.leitura) d.leitura = leituraVazia();
      d.leitura.dataEmissao = extra.dataEmissao;
    }
    refazerDados(e);
    return e;
  }

  function remover(estado, docId) {
    var e = clonar(estado);
    e.documentos = e.documentos.filter(function (d) { return d.id !== docId; });
    refazerDados(e);
    return e;
  }

  function editarCampo(estado, i, campo, valor) {
    var e = clonar(estado);
    var c = e.compradores[i];
    if (!c) return e;
    if (c.origemDoc) delete c.origemDoc[campo];
    if (valor == null || valor === '') { delete c.dados[campo]; delete c.origem[campo]; }
    else { c.dados[campo] = valor; c.origem[campo] = 'manual'; }
    return e;
  }

  function editarVenda(estado, campo, valor) {
    var e = clonar(estado);
    e.venda[campo] = valor;
    return e;
  }

  function totalPaginas(e) {
    var n = 0;
    e.documentos.forEach(function (d) { n += d.paginas.length; });
    return n;
  }

  function girarPagina(estado, docId, indice) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d || !d.paginas[indice]) return e;
    d.paginas[indice].rotacao = ((d.paginas[indice].rotacao || 0) + 90) % 360;
    return e;
  }

  // giros: [{arquivo, indice, rotacao}]; a pagina pode ter mudado de documento desde o aviso
  function girarSugerido(estado, giros) {
    var e = clonar(estado);
    giros.forEach(function (g) {
      e.documentos.forEach(function (d) {
        d.paginas.forEach(function (p) {
          if (p.arquivo === g.arquivo && p.indice === g.indice) p.rotacao = g.rotacao; // conta a partir do arquivo original
        });
      });
    });
    return e;
  }

  // sem paginas o documento deixa de existir (e desfaz o que ele preencheu)
  function tirarPagina(estado, docId, indice) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d || !d.paginas[indice]) return e;
    if (d.paginas.length === 1) return remover(e, docId);
    d.paginas.splice(indice, 1);
    return e;
  }

  // as paginas de `indice` em diante viram um documento novo, sem tipo, logo apos o original
  function dividirDocumento(estado, docId, indice, novoId) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d || indice < 1 || indice >= d.paginas.length) return e;
    var novo = {
      id: novoId, nome: d.nome + ' (parte 2)', paginas: d.paginas.splice(indice),
      itemId: null, compradores: [],
      leitura: leituraVazia(), lugar: 'sugestao', tipoDefinido: false, divergencia: null,
      confirmado: false, qualidade: [], processando: false
    };
    e.documentos.splice(e.documentos.indexOf(d) + 1, 0, novo);
    return e;
  }

  // o corretor diz o que o documento e; mantem os compradores escolhidos. Se ele ja pos o documento
  // num item que aceita o tipo, fica ali; senao vai ao item que aceita
  function definirTipo(estado, docId, tipo, hojeISO) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    if (!d.leitura) d.leitura = leituraVazia();
    var atual = d.lugar === 'item' || d.lugar === 'aceito' ? itemPorId(e, d.itemId) : null;
    d.lugar = 'aceito';
    d.tipoDefinido = !!tipo;
    d.divergencia = null;
    d.leitura.tipo = tipo || null;
    d.leitura.campos = camposEstruturados(tipo, d.leitura.lidos || d.leitura.campos || {});
    delete d.leitura.lidos;
    d.confirmado = false;
    d.itemId = null; // o documento nao pode contar a si mesmo ao escolher o item
    if (!tipo) { d.compradores = []; refazerDados(e); return e; }
    if (!d.compradores.length && e.compradores.length === 1) d.compradores = [0];
    var principal = d.compradores.length ? d.compradores[0] : 0;
    if (atual && contem(atual.tipos, tipo)) d.itemId = atual.id;
    else d.itemId = e.compradores.length ? sugerirItem(e, tipo, principal, hojeISO) : null;
    espalharCompartilhado(e, d);
    refazerDados(e);
    return e;
  }

  // nunca usa o nome do arquivo, que pode trazer CPF
  var MOTIVO_NAO_CLASSIFICADO = 'Diga o que é este documento ou tire da pasta.';

  function rotuloNaoClassificado(n) { return 'Documento não classificado ' + n; }

  function aClassificar(e) {
    return e.documentos.filter(function (d) { return d.itemId == null && !d.processando && !d.confirmado; });
  }

  // o corretor confirmou e nenhum item da lista pede: vai no fim da pasta
  function outrosDocumentos(e) {
    return e.documentos.filter(function (d) { return d.itemId == null && !d.processando && d.confirmado; });
  }

  // ---------- estado dos itens ----------

  // CTPS, extrato do FGTS e IR de quem usa FGTS sao pedidos duas vezes: anexados uma vez, contam no
  // item do FGTS e no outro item de renda ou de carteira. Nunca viram identificacao sozinhos
  function contaTambem(e, item, d) {
    if (!TIPOS_FGTS[tipoDe(d)] || !contem(d.compradores, item.comprador) || indiceDoItem(d.itemId) !== item.comprador) return false;
    var doComprador = listarItens(e).filter(function (it) { return it.comprador === item.comprador; });
    if (!achar(doComprador, function (it) { return it.chave === 'fgts'; })) return false;
    if (item.chave === 'fgts') return true;
    if (chaveDoItem(d.itemId) !== 'fgts') return false;
    var outros = doComprador.filter(function (it) {
      return it.chave !== 'fgts' && it.chave !== 'id' && contem(it.tipos, tipoDe(d));
    });
    var outro = achar(outros, function (it) { return it.tipos.length === 1; }) || outros[0];
    return !!outro && outro.id === item.id;
  }

  function docsDoItem(e, item) {
    return e.documentos.filter(function (d) {
      if (d.itemId == null || d.processando) return false;
      if (d.itemId === item.id || contaTambem(e, item, d)) return true;
      return chaveDoItem(d.itemId) === item.chave && contem(d.compradores, item.comprador) && contem(item.tipos, tipoDe(d));
    });
  }

  function competenciasDistintas(docs) {
    var vistas = {}, n = 0;
    docs.forEach(function (d) {
      var cs = d.leitura ? d.leitura.competencias : [];
      cs.forEach(function (c) { if (!vistas[c]) { vistas[c] = 1; n++; } });
      if (!cs.length && d.confirmado) n++; // confirmado sem competencia lida vale por uma
    });
    return n;
  }

  function maiorCompetencia(docs) {
    var melhor = null;
    docs.forEach(function (d) {
      (d.leitura ? d.leitura.competencias : []).forEach(function (c) {
        if (mesesDe(c) != null && (melhor == null || mesesDe(c) > mesesDe(melhor))) melhor = c;
      });
    });
    return melhor;
  }

  function competenciaDe(n) { return Math.floor(n / 12) + '-' + (n % 12 < 9 ? '0' : '') + (n % 12 + 1); }

  function mesesLidos(docs) {
    var vistos = {}, meses = [];
    docs.forEach(function (d) {
      (d.leitura ? d.leitura.competencias : []).forEach(function (c) {
        var m = mesesDe(c);
        if (m != null && !vistos[m]) { vistos[m] = 1; meses.push(m); }
      });
    });
    return meses.sort(function (a, b) { return a - b; });
  }

  // o que falta para os extratos cobrirem `precisa` meses seguidos; null quando cobrem.
  // A sequencia precisa terminar perto de hoje, ou o corretor confirma que aquele e o mais novo
  function faltaNosExtratos(docs, precisa, hojeISO) {
    var meses = mesesLidos(docs), h = partesData(hojeISO), ini = 0, fim = null, maior = 0, i;
    if (!meses.length) return { motivo: 'Diga de que meses são os extratos.', linha: 'informar os meses dos extratos' };
    for (i = 0; i < meses.length; i++) {
      if (i < meses.length - 1 && meses[i + 1] === meses[i] + 1) continue;
      if (i - ini + 1 >= precisa) fim = meses[i];
      maior = Math.max(maior, i - ini + 1);
      ini = i + 1;
    }
    if (fim != null) {
      var ultima = competenciaDe(fim);
      var visto = docs.some(function (d) { return d.confirmado && d.leitura && contem(d.leitura.competencias, ultima); });
      if (visto || !h || fim >= h.a * 12 + (h.m - 1) - MAX_ATRASO_EXTRATO) return null;
      return { motivo: 'Os extratos vão só até ' + fmtCompetencia(ultima) + '. Veja se há mais novos ou abra o último e confirme.',
        linha: 'os extratos vão só até ' + fmtCompetencia(ultima) };
    }
    var primeiro = meses[0], ult = meses[meses.length - 1], buracos = [];
    for (i = primeiro; i <= ult; i++) if (!contem(meses, i)) buracos.push(fmtCompetencia(competenciaDe(i)));
    var tem = meses.length > 1 ? fmtCompetencia(competenciaDe(primeiro)) + ' a ' + fmtCompetencia(competenciaDe(ult)) : fmtCompetencia(competenciaDe(ult));
    var n = precisa - maior;
    var falta = buracos.length && buracos.length <= precisa
      ? (buracos.length > 1 ? 'faltam ' : 'falta ') + juntar(buracos)
      : (n > 1 ? 'faltam ' + n + ' meses' : 'falta 1 mês');
    return { motivo: 'Precisa de ' + precisa + ' meses seguidos. Tenho ' + tem + ': ' + falta + '.', linha: 'extratos de ' + tem + ', ' + falta + ' (precisa de ' + precisa + ' seguidos)' };
  }

  function fmtCompetencia(c) {
    var m = /^(\d{4})-(\d{2})/.exec(c);
    return m ? m[2] + '/' + m[1] : c;
  }

  function resultado(estado, motivo, linha) { return { estado: estado, motivo: motivo || '', linha: linha || '' }; }

  function avaliar(e, item, hojeISO) {
    var docs = docsDoItem(e, item);
    var tituloMin = minusculaInicial(item.titulo);
    if (!docs.length) return resultado('falta', 'Ainda não enviado', '');

    // vencido: confirmar nunca resolve
    if (item.validadeDias != null) {
      for (var v = 0; v < docs.length; v++) {
        var emissao = docs[v].leitura && !docs[v].divergencia ? docs[v].leitura.dataEmissao : null;
        var idade = emissao ? dias(emissao, hojeISO) : null;
        if (idade != null && idade > item.validadeDias) {
          return resultado('vencido', 'Vencido: emitido há ' + idade + ' dias',
            tituloMin + ' vencido (emitido há ' + idade + ' dias)');
        }
      }
    }

    var comp = e.compradores[item.comprador] || compradorVazio();
    var duvida = function (motivo, linha) { return resultado('duvida', motivo, linha); };
    var i, d;

    // 1. parece outro documento, ou o tipo ainda nao foi dito
    for (i = 0; i < docs.length; i++) {
      d = docs[i];
      if (d.divergencia) {
        return duvida('Isto parece ' + Leitura.rotuloOrigem(d.divergencia) + '. Mantenha aqui ou mova.',
          'conferir o documento em ' + tituloMin);
      }
      if (d.lugar && !tipoDe(d)) {
        return duvida('Diga que documento é este.', 'dizer que documento foi anexado em ' + tituloMin);
      }
    }
    // leitura com pouca confianca
    for (i = 0; i < docs.length; i++) {
      d = docs[i];
      var conf = d.leitura ? d.leitura.confianca : 0;
      if (conf < Leitura.LIMIAR_SEGURO && !d.confirmado && !d.tipoDefinido) {
        return duvida('Não deu para ter certeza do documento. Confira e confirme.',
          'confirmar: ' + tituloMin);
      }
    }
    // 2. comprador indefinido
    if (e.compradores.length > 1) {
      for (i = 0; i < docs.length; i++) {
        if (!docs[i].compradores.length) {
          return duvida('Confirme de qual comprador é este documento.',
            'confirmar de qual comprador é: ' + tituloMin);
        }
      }
    }
    // lugar sugerido pela ferramenta e ainda nao confirmado
    if (docs.some(function (x) { return x.lugar === 'sugestao'; })) {
      return duvida('Confirme se este documento está no lugar certo.', 'confirmar o lugar: ' + tituloMin);
    }
    if (docs.some(function (x) { return outraPessoa(e, item.comprador, x); })) {
      return duvida('Este documento está no nome de outra pessoa. Confira.', 'documento no nome de outra pessoa em ' + tituloMin);
    }
    // 3. certidao: sempre confirmar a data
    if (item.confirmarAtualizada) {
      for (i = 0; i < docs.length; i++) {
        if (!docs[i].confirmado) {
          return duvida('Confirme se a certidão está atualizada.', 'confirmar a data da ' + tituloMin);
        }
      }
    }
    // 4. validade sem data
    if (item.validadeDias != null) {
      for (i = 0; i < docs.length; i++) {
        if (!(docs[i].leitura && docs[i].leitura.dataEmissao)) {
          return duvida('Não achei a data de emissão. Informe a data.', 'confirmar a data do ' + tituloMin);
        }
      }
    }

    // separa extratos dos demais comprovantes
    var extratos = docs.filter(function (x) { return tipoDe(x) === 'extrato'; });
    var outros = docs.filter(function (x) { return tipoDe(x) !== 'extrato'; });

    // 5/6/7. quantidade, recencia e periodo
    if (!item.todosOsTipos) {
      var semMes = achar(outros, function (x) {
        return x.lugar && TIPOS_HOLERITE[tipoDe(x)] && !x.confirmado && !x.leitura.competencias.length;
      });
      if (semMes) {
        var qual = Leitura.rotuloOrigem(tipoDe(semMes));
        return duvida('Não achei o mês do ' + qual + '. Informe o mês.', 'informar o mês do ' + qual);
      }
      var qtOk = outros.length > 0;
      var faltaQt = 0;
      if (outros.length && item.quantidade > 1) {
        var tem = competenciasDistintas(outros);
        faltaQt = item.quantidade - tem;
        qtOk = faltaQt <= 0;
      }
      var faltaPer = item.periodoMeses != null && extratos.length ? faltaNosExtratos(extratos, item.periodoMeses, hojeISO) : null;
      var perOk = item.periodoMeses != null && extratos.length > 0 && !faltaPer;
      if (!qtOk && !perOk) {
        if (outros.length && item.quantidade > 1) {
          return duvida('Falta' + (faltaQt > 1 ? 'm ' + faltaQt + ' meses' : ' mais 1 mês') + ': precisa de ' + item.quantidade + ' competências diferentes.',
            'falta' + (faltaQt > 1 ? 'm ' + faltaQt : ' mais 1') + ' em ' + tituloMin);
        }
        return faltaPer ? duvida(faltaPer.motivo, faltaPer.linha) : duvida('Confira os documentos deste item.', 'conferir ' + tituloMin);
      }
      // recencia dos holerites
      var hol = outros.filter(function (x) { return TIPOS_HOLERITE[tipoDe(x)]; });
      if (hol.length) {
        var ult = maiorCompetencia(hol), h = partesData(hojeISO);
        var recente = hol.filter(function (x) { return x.leitura.competencias.indexOf(ult) >= 0; });
        var confirmadoRecente = recente.some(function (x) { return x.confirmado; });
        if (ult && h && !confirmadoRecente && mesesDe(ult) < h.a * 12 + (h.m - 1) - MAX_ATRASO_HOLERITE) {
          return duvida('O holerite mais recente é de ' + fmtCompetencia(ult) + '. Veja se há um mais novo.',
            'o holerite mais recente é de ' + fmtCompetencia(ult));
        }
      }
    }

    // 8. todos os tipos
    if (item.todosOsTipos) {
      var faltam = item.tipos.filter(function (t) {
        return !docs.some(function (x) { return tipoDe(x) === t; });
      });
      if (faltam.length) {
        var nomes = faltam.map(function (t) { return Leitura.rotuloOrigem(t); }).join(', ');
        return duvida('Faltam: ' + nomes + '.', 'falta ' + nomes + ' em ' + tituloMin);
      }
    }

    // 9. o cartao do CPF nao identifica sozinho; RG sem CPF
    if (item.chave === 'id') {
      if (docs.every(function (x) { return tipoDe(x) === 'cpf'; })) {
        return duvida('O CPF sozinho não identifica o cliente. Envie também RG, CNH ou outro documento com foto.',
          'falta documento de identificação além do CPF');
      }
      var cpfDigitado = Leitura.validarCpf(comp.dados.cpf);
      var temCpfDoc = docs.some(function (x) { return tipoDe(x) === 'cpf' || (x.leitura && x.leitura.temCpf); });
      for (i = 0; i < docs.length; i++) {
        if (tipoDe(docs[i]) === 'rg' && !docs[i].confirmado && !cpfDigitado && !temCpfDoc) {
          return duvida('Não achei o CPF neste documento. Envie o CPF ou digite o número no resumo.', 'falta o CPF do cliente');
        }
      }
    }

    // 10. a declaracao complementa o comprovante, nao o substitui
    if (contem(item.tipos, 'decl_resid') && docs.every(function (x) { return tipoDe(x) === 'decl_resid'; })) {
      return duvida('A declaração não substitui o comprovante. Envie também o comprovante de residência.',
        'falta o comprovante de residência além da declaração');
    }

    // o cartao CNPJ vai junto do contrato social, nao no lugar dele
    if (contem(item.tipos, 'cartao_cnpj') && docs.every(function (x) { return tipoDe(x) === 'cartao_cnpj'; })) {
      return duvida('O cartão CNPJ não substitui o contrato social. Envie também o contrato social.', 'falta o contrato social além do cartão CNPJ');
    }

    // 11. comprovante em outro nome
    if (contem(item.tipos, 'decl_resid') && !docs.some(function (x) { return tipoDe(x) === 'decl_resid'; })) {
      for (i = 0; i < docs.length; i++) {
        d = docs[i];
        if (tipoDe(d) === 'resid' && !d.confirmado && d.leitura.nomeLido && !nomesBatem(comp.dados.nome, d.leitura.nomeLido)) {
          return duvida('Comprovante em outro nome. Envie também uma declaração de residência.',
            'comprovante de residência em outro nome, falta a declaração de residência');
        }
      }
    }

    return resultado('conferido', '', '');
  }

  // item com validade precisa de uma data: confirmar sem ela nao resolve
  function faltaData(e, docId) {
    var d = buscarDoc(e, docId);
    if (!d || d.itemId == null) return false;
    var it = achar(listarItens(e), function (x) { return x.id === d.itemId; });
    return !!it && it.validadeDias != null && !(d.leitura && d.leitura.dataEmissao);
  }

  function estadoItem(e, item, hojeISO) {
    var r = avaliar(e, item, hojeISO);
    return { estado: r.estado, motivo: r.motivo };
  }

  // ---------- checklist, progresso e pendencias ----------

  function checklist(e, hojeISO) {
    var itens = listarItens(e);
    var grupos = [];
    e.compradores.forEach(function (c, i) {
      ['pessoais', 'financeiros'].forEach(function (g) {
        var doGrupo = itens.filter(function (it) { return it.comprador === i && it.grupo === g; });
        if (!doGrupo.length) return;
        grupos.push({
          comprador: i, grupo: g,
          itens: doGrupo.map(function (it) {
            return { item: it, status: estadoItem(e, it, hojeISO), documentos: docsDoItem(e, it) };
          })
        });
      });
    });
    return grupos;
  }

  function progresso(e, hojeISO) {
    var itens = listarItens(e), prontos = 0;
    itens.forEach(function (it) { if (avaliar(e, it, hojeISO).estado === 'conferido') prontos++; });
    var total = itens.length;
    return { prontos: prontos, total: total, pct: total ? Math.round(prontos / total * 100) : 0 };
  }

  function pendencias(e, hojeISO) {
    var lista = [];
    listarItens(e).forEach(function (it) {
      var r = avaliar(e, it, hojeISO);
      if (r.estado !== 'conferido') {
        lista.push({ comprador: it.comprador, itemId: it.id, titulo: it.titulo, tipo: r.estado, motivo: r.motivo });
      }
    });
    aClassificar(e).forEach(function (d, n) {
      lista.push({ comprador: null, itemId: null, titulo: rotuloNaoClassificado(n + 1), tipo: 'duvida', motivo: MOTIVO_NAO_CLASSIFICADO });
    });
    return lista;
  }

  function juntar(nomes) {
    if (nomes.length === 1) return nomes[0];
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  }

  function nomeCurto(it) {
    if (it.chave === 'id') return 'identificação';
    if (it.chave === 'resid') return 'residência';
    return minusculaInicial(it.titulo);
  }

  function linhasPendencias(e, hojeISO) {
    var linhas = [], itens = listarItens(e);
    e.compradores.forEach(function (c, i) {
      var prefixo = 'Comprador ' + (i + 1) + ': ';
      var faltas = [];
      itens.forEach(function (it) {
        if (it.comprador !== i) return;
        var r = avaliar(e, it, hojeISO);
        if (r.estado === 'falta') faltas.push(nomeCurto(it));
        else if (r.estado !== 'conferido') linhas.push(prefixo + r.linha);
      });
      if (faltas.length) linhas.push(prefixo + (faltas.length === 1 ? 'falta ' : 'faltam ') + juntar(faltas));
    });
    aClassificar(e).forEach(function (d, n) {
      linhas.push(rotuloNaoClassificado(n + 1) + ': ' + minusculaInicial(MOTIVO_NAO_CLASSIFICADO));
    });
    return linhas;
  }

  var API = {
    novaPasta: novaPasta, tiposDoItem: tiposDoItem, reconfigurar: reconfigurar, adicionarDocumento: adicionarDocumento,
    aplicarLeitura: aplicarLeitura, redistribuir: redistribuir, mover: mover, confirmar: confirmar, remover: remover,
    editarCampo: editarCampo, editarVenda: editarVenda, estadoItem: estadoItem,
    checklist: checklist, progresso: progresso, pendencias: pendencias,
    linhasPendencias: linhasPendencias, aClassificar: aClassificar, outrosDocumentos: outrosDocumentos,
    totalPaginas: totalPaginas, girarPagina: girarPagina, girarSugerido: girarSugerido, tirarPagina: tirarPagina,
    dividirDocumento: dividirDocumento, definirTipo: definirTipo, rotuloNaoClassificado: rotuloNaoClassificado,
    faltaData: faltaData, resolverDivergencia: resolverDivergencia, sugestoes: sugestoes,
    concluirLeitura: concluirLeitura, aceitarSugestao: aceitarSugestao, aceitarSeguras: aceitarSeguras, informar: informar, oQueFalta: oQueFalta
  };

  if (noNode) module.exports = API;
  else raiz.DocPasta = API;
})(this);
