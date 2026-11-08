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
      var ok = it && (tipo == null || contem(it.tipos, tipo)) && indiceDoItem(d.itemId) < n;
      if (!ok) { d.itemId = null; d.compradores = []; }
    });
    return e;
  }

  // ---------- documentos ----------

  function adicionarDocumento(estado, dados) {
    var e = clonar(estado);
    e.documentos.push({
      id: dados.id, nome: dados.nome, paginas: clonar(dados.paginas || []),
      itemId: null, compradores: [], leitura: null, confirmado: false,
      qualidade: clonar(dados.qualidade || []), processando: true
    });
    return e;
  }

  function sugerirCompradores(e, tipo, campos) {
    var n = e.compradores.length;
    var todos = [];
    for (var i = 0; i < n; i++) todos.push(i);
    if (TIPOS_COMPARTILHADOS[tipo]) return todos;
    if (n === 1) return [0];
    var cpf = soDigitos(campos.cpf);
    if (cpf) {
      for (var j = 0; j < n; j++) {
        if (soDigitos(e.compradores[j].dados.cpf) === cpf) return [j];
      }
    }
    if (campos.nome) {
      for (var k = 0; k < n; k++) {
        var nome = e.compradores[k].dados.nome;
        if (nome && tokensNome(nome).length && tokensNome(campos.nome).length && nomesBatem(nome, campos.nome)) return [k];
      }
    }
    return [];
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

  // preenche o comprador com os campos lidos do documento (manual e primeira leitura vencem)
  function preencherDados(e, idx, doc) {
    var c = e.compradores[idx];
    if (!c || !doc.leitura || !doc.leitura.tipo || TIPOS_COMPARTILHADOS[doc.leitura.tipo]) return;
    if (!c.origemDoc) c.origemDoc = {};
    var campos = doc.leitura.campos || {};
    Object.keys(campos).forEach(function (campo) {
      if (c.origem[campo] === 'manual' || c.dados[campo]) return;
      c.dados[campo] = campos[campo];
      c.origem[campo] = textoOrigem(doc.leitura.tipo);
      c.origemDoc[campo] = doc.id;
    });
  }

  // desfaz o que este documento preencheu no comprador (nunca o digitado a mao)
  function limparDados(e, idx, docId) {
    var c = e.compradores[idx];
    if (!c || !c.origemDoc) return;
    Object.keys(c.origemDoc).forEach(function (campo) {
      if (c.origemDoc[campo] !== docId) return;
      if (c.origem[campo] !== 'manual') { delete c.dados[campo]; delete c.origem[campo]; }
      delete c.origemDoc[campo];
    });
  }

  function aplicarLeitura(estado, docId, resultado, hojeISO) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    var campos = resultado.campos || {};
    var tipo = resultado.tipo || null;

    d.leitura = {
      tipo: tipo,
      confianca: resultado.confianca || 0,
      dataEmissao: campos.dataEmissao || null,
      competencias: (campos.competencias || []).slice(),
      nomeLido: campos.nome || null,
      temCpf: !!campos.cpf,
      campos: camposEstruturados(tipo, campos)
    };
    d.processando = false;
    d.confirmado = false;

    d.compradores = e.compradores.length ? sugerirCompradores(e, tipo, campos) : [];
    var principal = d.compradores.length ? d.compradores[0] : 0;
    d.itemId = e.compradores.length ? sugerirItem(e, tipo, principal, hojeISO) : null;

    d.compradores.forEach(function (i) { preencherDados(e, i, d); });
    return e;
  }

  function mover(estado, docId, destino) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    d.compradores.forEach(function (i) { limparDados(e, i, d.id); });
    d.itemId = destino.itemId == null ? null : destino.itemId;
    if (destino.compradores) {
      d.compradores = destino.compradores.slice();
    } else if (d.itemId == null) {
      d.compradores = [];
    } else {
      var idx = indiceDoItem(d.itemId);
      if (d.compradores.indexOf(idx) < 0) d.compradores = [idx];
    }
    d.compradores = d.compradores.filter(function (i) { return i >= 0 && i < e.compradores.length; });
    d.compradores.forEach(function (i) { preencherDados(e, i, d); });
    return e;
  }

  function confirmar(estado, docId, extra) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    d.confirmado = true;
    if (extra && extra.dataEmissao) {
      if (!d.leitura) d.leitura = { tipo: null, confianca: 0, dataEmissao: null, competencias: [], nomeLido: null, temCpf: false, campos: {} };
      d.leitura.dataEmissao = extra.dataEmissao;
    }
    d.compradores.forEach(function (i) { preencherDados(e, i, d); });
    return e;
  }

  function remover(estado, docId) {
    var e = clonar(estado);
    var alvo = buscarDoc(e, docId);
    if (alvo) alvo.compradores.forEach(function (i) { limparDados(e, i, docId); });
    e.documentos = e.documentos.filter(function (d) { return d.id !== docId; });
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
      leitura: { tipo: null, confianca: 0, dataEmissao: null, competencias: [], nomeLido: null, temCpf: false, campos: {} },
      confirmado: false, qualidade: [], processando: false
    };
    e.documentos.splice(e.documentos.indexOf(d) + 1, 0, novo);
    return e;
  }

  // o corretor diz o que o documento e; mantem os compradores escolhidos e leva ao item que aceita o tipo
  function definirTipo(estado, docId, tipo, hojeISO) {
    var e = clonar(estado);
    var d = buscarDoc(e, docId);
    if (!d) return e;
    d.compradores.forEach(function (i) { limparDados(e, i, d.id); });
    if (!d.leitura) d.leitura = { tipo: null, confianca: 0, dataEmissao: null, competencias: [], nomeLido: null, temCpf: false, campos: {} };
    d.leitura.tipo = tipo || null;
    d.leitura.campos = {};
    d.confirmado = false;
    d.itemId = null; // o documento nao pode contar a si mesmo ao escolher o item
    if (!tipo) { d.compradores = []; return e; }
    if (!d.compradores.length && e.compradores.length === 1) d.compradores = [0];
    var principal = d.compradores.length ? d.compradores[0] : 0;
    d.itemId = e.compradores.length ? sugerirItem(e, tipo, principal, hojeISO) : null;
    if (TIPOS_COMPARTILHADOS[tipo]) {
      d.compradores = [];
      for (var i = 0; i < e.compradores.length; i++) d.compradores.push(i);
    }
    return e;
  }

  // nunca usa o nome do arquivo, que pode trazer CPF
  var MOTIVO_NAO_CLASSIFICADO = 'Diga o que é este documento ou tire da pasta.';

  function rotuloNaoClassificado(n) { return 'Documento não classificado ' + n; }

  function aClassificar(e) {
    return e.documentos.filter(function (d) { return d.itemId == null && !d.processando; });
  }

  // ---------- estado dos itens ----------

  function docsDoItem(e, item) {
    return e.documentos.filter(function (d) {
      if (d.itemId == null || d.processando) return false;
      if (d.itemId === item.id) return true;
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

  // tamanho da maior sequencia de meses seguidos que termina perto de hoje
  function mesesSeguidos(docs, hojeISO) {
    var h = partesData(hojeISO);
    if (!h) return 0;
    var limite = h.a * 12 + (h.m - 1) - MAX_ATRASO_EXTRATO;
    var vistos = {}, meses = [];
    docs.forEach(function (d) {
      (d.leitura ? d.leitura.competencias : []).forEach(function (c) {
        var m = mesesDe(c);
        if (m != null && !vistos[m]) { vistos[m] = 1; meses.push(m); }
      });
    });
    meses.sort(function (a, b) { return a - b; });
    var melhor = 0, ini = 0;
    for (var i = 0; i < meses.length; i++) {
      if (i === meses.length - 1 || meses[i + 1] !== meses[i] + 1) {
        if (meses[i] >= limite) melhor = Math.max(melhor, i - ini + 1);
        ini = i + 1;
      }
    }
    return melhor;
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
        var emissao = docs[v].leitura ? docs[v].leitura.dataEmissao : null;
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

    // 1. leitura com pouca confianca
    for (i = 0; i < docs.length; i++) {
      d = docs[i];
      var conf = d.leitura ? d.leitura.confianca : 0;
      if (conf < Leitura.LIMIAR_SEGURO && !d.confirmado) {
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
      var qtOk = outros.length > 0;
      var faltaQt = 0;
      if (outros.length && item.quantidade > 1) {
        var tem = competenciasDistintas(outros);
        faltaQt = item.quantidade - tem;
        qtOk = faltaQt <= 0;
      }
      var perOk = false;
      if (item.periodoMeses != null && extratos.length) {
        perOk = extratos.some(function (x) { return x.confirmado; }) || mesesSeguidos(extratos, hojeISO) >= item.periodoMeses;
      }
      if (!qtOk && !perOk) {
        if (outros.length && item.quantidade > 1) {
          return duvida('Falta' + (faltaQt > 1 ? 'm ' + faltaQt + ' meses' : ' mais 1 mês') + ': precisa de ' + item.quantidade + ' competências diferentes.',
            'falta' + (faltaQt > 1 ? 'm ' + faltaQt : ' mais 1') + ' em ' + tituloMin);
        }
        return duvida('Os extratos não cobrem ' + item.periodoMeses + ' meses. Confira as datas.',
          'confirmar que os extratos cobrem ' + item.periodoMeses + ' meses');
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
          return duvida('O RG não mostra o CPF. Envie o CPF ou digite o número.', 'falta o CPF do cliente');
        }
      }
    }

    // 10. a declaracao complementa o comprovante, nao o substitui
    if (contem(item.tipos, 'decl_resid') && docs.every(function (x) { return tipoDe(x) === 'decl_resid'; })) {
      return duvida('A declaração não substitui o comprovante. Envie também o comprovante de residência.',
        'falta o comprovante de residência além da declaração');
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
    novaPasta: novaPasta, reconfigurar: reconfigurar, adicionarDocumento: adicionarDocumento,
    aplicarLeitura: aplicarLeitura, mover: mover, confirmar: confirmar, remover: remover,
    editarCampo: editarCampo, editarVenda: editarVenda, estadoItem: estadoItem,
    checklist: checklist, progresso: progresso, pendencias: pendencias,
    linhasPendencias: linhasPendencias, aClassificar: aClassificar,
    totalPaginas: totalPaginas, girarPagina: girarPagina, tirarPagina: tirarPagina,
    dividirDocumento: dividirDocumento, definirTipo: definirTipo, rotuloNaoClassificado: rotuloNaoClassificado,
    faltaData: faltaData
  };

  if (noNode) module.exports = API;
  else raiz.DocPasta = API;
})(this);
