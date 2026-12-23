/* ============================================================
   DOCUMENTACAO DO CLIENTE - telas (HTML como texto)
   ------------------------------------------------------------
   Modulo puro: cada funcao recebe o estado e devolve uma string
   de HTML. Nao toca no DOM nem na rede; quem encaixa o HTML na
   pagina e o DocApp. Todo valor dinamico passa por esc().
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var noNode = typeof module !== 'undefined' && module.exports;
  var Regras = noNode ? require('./documentacao-regras.js') : raiz.DocRegras;
  var Pasta = noNode ? require('./documentacao-pasta.js') : raiz.DocPasta;
  var Leitura = noNode ? require('./documentacao-leitura.js') : raiz.DocLeitura;
  var Pdf = noNode ? require('./documentacao-pdf.js') : raiz.DocPdf;
  var Ferr = noNode ? require('./documentacao-ferramentas.js') : raiz.DocFerramentas;

  var PASTA_ICONES = 'assets/img/icones-3d/';

  // ordem das telas e passo de cada uma no celular (5 passos)
  var PASSOS = { tabela: 1, compradores: 2, documentos: 3, resumo: 4, baixar: 5 };

  var TITULOS_EM_BREVE = {
    ferramentas: 'Ferramentas de PDF'
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ico(nome, tam, extra) {
    return '<img src="' + PASTA_ICONES + esc(nome) + '.svg" width="' + tam + '" height="' + tam + '" alt=""' + (extra || '') + '>';
  }

  function achar(lista, id) {
    for (var i = 0; i < lista.length; i++) { if (lista[i].id === id) return lista[i]; }
    return null;
  }

  function comprador(estado, i) {
    return (estado && estado.config && estado.config.compradores[i]) || { perfil: 'assal', civil: 'solt', fgts: false };
  }

  function qtdCompradores(estado) { return estado.config.compradores.length; }

  // ---------- inicio ----------

  function privacidade() {
    return 'Os documentos não saem do seu aparelho. Ao fechar a página, nada fica guardado.';
  }

  function ferramentasSoltas() {
    var itens = [
      ['juntar', 'Juntar', 'Vários arquivos em um PDF, na ordem que você quiser'],
      ['dividir', 'Dividir', 'Separe páginas ou documentos que vieram juntos'],
      ['comprimir', 'Comprimir', 'Deixe o arquivo mais leve mantendo a leitura'],
      ['converter', 'Converter', 'Foto, Word, Excel ou PowerPoint em PDF']
    ];
    return itens.map(function (f) {
      return '<button type="button" class="tile tile-v" data-a="ferramentas" data-v="' + f[0] + '">' + ico(f[0], 60) +
        '<span><span class="tile-t">' + f[1] + '</span><span class="tile-d">' + f[2] + '</span></span></button>';
    }).join('');
  }

  function telaInicio(opcoes) {
    var aviso = opcoes && opcoes.aviso ? '<p class="dc-erro dc-aviso-ini" role="alert">' + esc(opcoes.aviso) + '</p>' : '';
    var cel =
      '<section class="dc-tela v-cel dc-fundo-cel" aria-labelledby="dc-ab-t-cel">' +
        '<div class="dc-corpo">' +
          '<div class="comp entra dc-ab-comp" aria-hidden="true">' +
            '<span class="anel anel-1"></span><span class="anel anel-2"></span>' +
            ico('pasta', 150, ' style="position:relative"') +
            '<span class="flut f1">' + ico('identidade', 66) + '</span>' +
            '<span class="flut flut2 f2">' + ico('holerite', 62) + '</span>' +
            '<span class="flut flut3 f3">' + ico('casa', 56) + '</span>' +
            '<span class="flut flut2 f4">' + ico('alianca', 52) + '</span>' +
          '</div>' +
          '<div class="entra entra2">' +
            '<p class="olho">Documentação do cliente</p>' +
            '<h1 class="pergunta" id="dc-ab-t-cel" style="margin-top:8px">Monte a pasta certa na primeira tentativa</h1>' +
            '<p class="sub" style="font-size:16px;margin-top:10px">Diga a tabela e a renda do cliente. A ferramenta mostra o que pedir, confere o que chegou e entrega um PDF único para o CCA.</p>' +
          '</div>' +
          '<div class="entra entra3 dc-aviso-cel">' + ico('cadeado', 34) +
            '<p class="sub"><b>Os documentos não saem do seu aparelho.</b> Ao fechar a página, nada fica guardado.</p></div>' +
          aviso +
        '</div>' +
        '<div class="dc-pe">' +
          '<button type="button" class="pri larga" data-a="comecar">Montar pasta do cliente</button>' +
          '<button type="button" class="gho larga" data-a="continuar">Continuar uma pasta baixada</button>' +
          '<button type="button" class="gho larga" data-a="ferramentas">Só juntar, dividir ou comprimir PDF</button>' +
        '</div>' +
      '</section>';

    var desk =
      '<div class="v-desk">' +
        '<section class="dc-hero" aria-labelledby="dc-ab-t-desk"><div class="dc-hero-in">' +
          '<div class="dc-hero-txt entra">' +
            '<p class="olho">Documentação do cliente</p>' +
            '<h1 class="dc-hero-t" id="dc-ab-t-desk">A pasta certa, <span>na primeira tentativa</span></h1>' +
            '<p class="lead" style="margin-top:16px">Diga a tabela e a renda do cliente. A ferramenta mostra o que pedir, confere o que chegou e entrega um PDF único para o CCA.</p>' +
            '<div class="dc-hero-acoes">' +
              '<button type="button" class="pri" data-a="comecar">Montar pasta do cliente</button>' +
              '<button type="button" class="sec" data-a="continuar">Continuar uma pasta baixada</button>' +
            '</div>' +
            '<div class="dc-hero-priv">' + ico('cadeado', 32) + '<p class="sub">' + privacidade() + '</p></div>' +
            aviso +
          '</div>' +
          '<div class="comp dc-hero-comp" aria-hidden="true">' +
            '<span class="anel anel-1"></span><span class="anel anel-2"></span><span class="anel anel-3"></span>' +
            ico('pasta', 196, ' style="position:relative"') +
            '<span class="flut f1">' + ico('identidade', 86) + '</span>' +
            '<span class="flut flut2 f2">' + ico('holerite', 80) + '</span>' +
            '<span class="flut flut3 f3">' + ico('casa', 72) + '</span>' +
            '<span class="flut flut2 f4">' + ico('extrato', 72) + '</span>' +
          '</div>' +
        '</div></section>' +
        '<div class="dc-pag">' +
          '<h2 class="h2">Precisa só mexer em um PDF?</h2>' +
          '<p class="sub" style="margin-top:4px">Ferramentas soltas, sem montar pasta.</p>' +
          '<div class="grade g4" style="margin-top:16px">' + ferramentasSoltas() + '</div>' +
        '</div>' +
      '</div>';

    return cel + desk;
  }

  // ---------- tabela ----------

  function tilesTabela(estado, vertical) {
    var atual = estado.config.modalidade;
    return Regras.MODALIDADES.map(function (m) {
      var on = m.id === atual;
      var cls = 'tile' + (vertical ? ' tile-v' : '') + (on ? ' on' : '');
      return '<button type="button" class="' + cls + '" data-a="tabela" data-v="' + esc(m.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        ico(m.icone, 52) +
        '<span><span class="tile-t">' + esc(m.titulo) + '</span><span class="tile-d">' + esc(m.detalhe) + '</span></span></button>';
    }).join('');
  }

  function telaTabela(estado) {
    return '<section class="dc-tela dc-fundo-cel">' +
      '<div class="dc-corpo">' +
        '<div><p class="olho">Tabela da venda</p>' +
        '<h1 class="pergunta" id="dc-titulo" style="margin-top:8px" tabindex="-1">Em qual tabela o cliente será analisado?</h1></div>' +
        '<div class="dc-pilha">' + tilesTabela(estado, false) + '</div>' +
      '</div>' +
      '<div class="dc-pe"><button type="button" class="pri larga" data-a="avancar">Continuar</button></div>' +
    '</section>';
  }

  // ---------- compradores ----------

  function chip(on, a, dados, texto) {
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-a="' + a + '"' + dados + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(texto) + '</button>';
  }

  function chipsQtd(estado) {
    var n = qtdCompradores(estado);
    return '<div class="chips">' + chip(n === 1, 'qtd', ' data-v="1"', '1 comprador') + chip(n === 2, 'qtd', ' data-v="2"', '2 compradores') + '</div>';
  }

  function chipsFgts(c, i) {
    return '<div class="chips">' + chip(!c.fgts, 'fgts', ' data-i="' + i + '" data-v="0"', 'Não') + chip(!!c.fgts, 'fgts', ' data-i="' + i + '" data-v="1"', 'Sim') + '</div>';
  }

  // pergunta so existe onde muda a lista: Autonomo na Tabela Direta
  function perguntaInformal(estado, c, i, margem) {
    if (estado.config.modalidade !== 'direta' || c.perfil !== 'aut') return '';
    return '<p class="rot" style="margin:' + margem + 'px 0 8px">Renda 100% informal?</p><div class="chips">' +
      chip(!c.informal, 'informal', ' data-i="' + i + '" data-v="0"', 'Não') +
      chip(!!c.informal, 'informal', ' data-i="' + i + '" data-v="1"', 'Sim') + '</div>';
  }

  function tilesPerfil(c, i, pequeno) {
    return Regras.PERFIS.map(function (p) {
      var on = p.id === c.perfil;
      var cls = 'tile' + (pequeno ? '' : ' tile-v') + (on ? ' on' : '');
      return '<button type="button" class="' + cls + '" data-a="perfil" data-i="' + i + '" data-v="' + esc(p.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        ico(p.icone, 36) + '<span><span class="tile-t">' + esc(p.titulo) + '</span>' + (p.detalhe ? '<span class="tile-d">' + esc(p.detalhe) + '</span>' : '') + '</span></button>';
    }).join('');
  }

  function blocoCelular(estado, i) {
    var c = comprador(estado, i);
    var civis = Regras.CIVIS.map(function (v) {
      return chip(v.id === c.civil, 'civil', ' data-i="' + i + '" data-v="' + esc(v.id) + '"', v.titulo);
    }).join('');
    return '<section class="dc-bloco" aria-label="Comprador ' + (i + 1) + '">' +
      '<h2 class="h3" style="font-size:18px">Comprador ' + (i + 1) + '</h2>' +
      '<p class="rot" style="margin:14px 0 8px">Como comprova a renda?</p>' +
      '<div class="dc-perfis">' + tilesPerfil(c, i, false) + '</div>' +
      perguntaInformal(estado, c, i, 16) +
      '<p class="rot" style="margin:16px 0 8px">Estado civil</p>' +
      '<div class="chips">' + civis + '</div>' +
      '<p class="rot" style="margin:16px 0 8px">Vai usar FGTS na compra?</p>' + chipsFgts(c, i) +
    '</section>';
  }

  function telaCompradores(estado) {
    var blocos = '';
    for (var i = 0; i < qtdCompradores(estado); i++) blocos += blocoCelular(estado, i);
    return '<section class="dc-tela dc-fundo-cel">' +
      '<div class="dc-corpo">' +
        '<div><p class="olho">Compradores</p>' +
        '<h1 class="pergunta" id="dc-titulo" style="margin-top:8px" tabindex="-1">Quem está comprando?</h1></div>' +
        chipsQtd(estado) + blocos +
      '</div>' +
      '<div class="dc-pe"><button type="button" class="pri larga" data-a="avancar">Ver documentos necessários</button></div>' +
    '</section>';
  }

  // ---------- configurar (desktop: tabela + compradores numa tela so) ----------

  function colunaComprador(estado, i) {
    var c = comprador(estado, i);
    var civis = Regras.CIVIS.map(function (v) {
      return '<option value="' + esc(v.id) + '"' + (v.id === c.civil ? ' selected' : '') + '>' + esc(v.titulo) + '</option>';
    }).join('');
    return '<div>' +
      '<h3 class="h3">Comprador ' + (i + 1) + '</h3>' +
      '<p class="rot" style="margin:12px 0 8px">Como comprova a renda?</p>' +
      '<div class="dc-pilha" style="gap:8px">' + tilesPerfil(c, i, true) + '</div>' +
      perguntaInformal(estado, c, i, 14) +
      '<div class="campo" style="margin-top:14px"><label for="c' + i + '-civil">Estado civil</label>' +
        '<select id="c' + i + '-civil" data-a="civil" data-i="' + i + '">' + civis + '</select></div>' +
      '<p class="rot" style="margin:14px 0 8px">Vai usar FGTS?</p>' + chipsFgts(c, i) +
    '</div>';
  }

  function contagemPorGrupo(estado) {
    var r = { pessoais: 0, financeiros: 0 };
    Regras.listarItens(estado.config).forEach(function (it) {
      if (r[it.grupo] != null) r[it.grupo]++;
    });
    return r;
  }

  function cartaoPedido(estado) {
    var n = contagemPorGrupo(estado);
    var dois = qtdCompradores(estado) > 1;
    return '<div class="card dc-lat">' +
      '<h2 class="h3" style="font-size:18px">O que será pedido</h2>' +
      '<p class="mini" style="margin-top:2px">Atualiza conforme suas escolhas.</p>' +
      '<div style="margin-top:12px" aria-live="polite">' +
        '<div class="linha"><span style="display:flex;align-items:center;gap:10px">' + ico('identidade', 32) + 'Documentos pessoais</span><b class="num">' + n.pessoais + '</b></div>' +
        '<div class="linha"><span style="display:flex;align-items:center;gap:10px">' + ico('extrato', 32) + 'Documentos financeiros</span><b class="num">' + n.financeiros + '</b></div>' +
      '</div>' +
      (dois ? '<p class="mini" style="margin-top:10px">A certidão de casamento e o comprovante de residência podem valer para os dois: o mesmo arquivo entra uma vez só.</p>' : '') +
      '<button type="button" class="pri larga" data-a="avancar" style="margin-top:16px">Ver documentos necessários</button>' +
    '</div>';
  }

  function telaConfigurar(estado) {
    var colunas = '';
    for (var i = 0; i < qtdCompradores(estado); i++) colunas += colunaComprador(estado, i);
    return '<div class="dc-pag">' +
      '<button type="button" class="gho" data-a="voltar" style="margin:0 0 8px -12px">&larr; Voltar ao início</button>' +
      '<p class="olho">Nova pasta</p>' +
      '<h1 class="h1" id="dc-titulo" style="margin-top:8px" tabindex="-1">Como é esta venda?</h1>' +
      '<div class="colunas" style="margin-top:24px">' +
        '<div class="col-pri" style="display:flex;flex-direction:column;gap:20px">' +
          '<section class="card"><h2 class="h3" style="font-size:18px">Em qual tabela o cliente será analisado?</h2>' +
            '<div class="grade g4" style="margin-top:14px">' + tilesTabela(estado, true) + '</div></section>' +
          '<section class="card">' +
            '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">' +
              '<h2 class="h3" style="font-size:18px">Quem está comprando?</h2>' + chipsQtd(estado) + '</div>' +
            '<div class="dc-compra-cols">' + colunas + '</div>' +
          '</section>' +
        '</div>' +
        '<aside class="col-lat" aria-label="Resumo do que será pedido">' + cartaoPedido(estado) + '</aside>' +
      '</div>' +
    '</div>';
  }


  // ---------- documentos (checklist, anexos, avisos) ----------

  var ACEITA = '.pdf,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
  var LIMITE_PDF_BYTES = 10 * 1024 * 1024;

  var ERROS = {
    senha: ['Arquivo com senha', 'Ficou de fora porque a senha não foi informada. Envie de novo e digite a senha, ou salve uma cópia sem senha.'],
    senhaerrada: ['Senha incorreta', 'A senha não abriu o arquivo e ele ficou de fora. Envie de novo para tentar outra.'],
    antigo: ['Formato antigo do Office', 'Salve como .docx/.xlsx/.pptx ou PDF e envie de novo.'],
    heic: ['Foto em formato HEIC', 'O navegador não abriu esta foto. Envie em JPG: no iPhone, Ajustes > Câmera > Formatos > Mais compatível.'],
    vazio: ['Arquivo vazio', 'O arquivo não tem conteúdo. Peça ao cliente para enviar de novo.'],
    corrompido: ['Não foi possível abrir', 'O arquivo está danificado ou não é um documento válido. Envie de novo ou salve outra cópia.'],
    desconhecido: ['Tipo de arquivo não aceito', 'Envie PDF, foto (JPG ou PNG), Word, Excel ou PowerPoint.'],
    grande: ['Arquivo grande demais', 'O limite é 40 MB por arquivo. Envie uma versão menor ou separada em partes.'],
    jaepdf: ['Este arquivo já é PDF', 'Use Juntar, Dividir ou Comprimir para trabalhar com ele.'],
    sopdf: ['Esta ferramenta usa PDF', 'Escolha um arquivo PDF. Para foto, Word, Excel ou PowerPoint, use primeiro a ferramenta Converter.'],
    paginas: ['Limite de páginas da pasta', 'A pasta aceita até 150 páginas. Este arquivo passaria disso e ficou de fora.']
  };

  function mensagemErro(codigo, nome) {
    var m = ERROS[codigo] || ERROS.corrompido;
    return { titulo: m[0], texto: m[1] };
  }

  var TAGS = {
    falta: ['t-falta', 'Falta'],
    conferido: ['t-ok', 'Conferido'],
    duvida: ['t-duv', 'Confirme'],
    vencido: ['t-venc', 'Vencido']
  };

  function tag(estado) {
    var t = TAGS[estado] || TAGS.falta;
    return '<span class="tag ' + t[0] + '">' + t[1] + '</span>';
  }

  function maiuscula(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }

  function rotulo(tipo) { return tipo ? maiuscula(Leitura.rotuloOrigem(tipo)) : 'Outro documento'; }

  function fmtDataBR(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  function hojeISOPadrao() { return new Date().toISOString().slice(0, 10); }

  function nomeComprador(estado, i) {
    var n = estado.compradores[i] && estado.compradores[i].dados && estado.compradores[i].dados.nome;
    return n ? String(n) : '';
  }

  function descricaoDocs(docs) {
    if (docs.length > 1) return docs.length + ' arquivos';
    var d = docs[0];
    var l = d.leitura;
    if (l && l.tipo) {
      var base = nomeComMes(d);
      return l.nomeLido ? base + ' de ' + l.nomeLido : base;
    }
    return d.nome;
  }

  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function mesPorExtenso(c) { var m = /^(\d{4})-(\d{2})/.exec(c); return m ? MESES[+m[2] - 1] + ' de ' + m[1] : c; }

  // "Extrato de abril de 2026", "Extrato de abril de 2026 a junho de 2026"
  function nomeComMes(d) {
    var base = rotulo(d.leitura.tipo), cs = (d.leitura.competencias || []).slice().sort();
    if (d.leitura.tipo !== 'extrato' || !cs.length) return base;
    return base + ' de ' + mesPorExtenso(cs[0]) + (cs.length > 1 ? ' a ' + mesPorExtenso(cs[cs.length - 1]) : '');
  }

  // opcoes de mes, do atual para tras
  function opcoesMes(hojeISO, n, atual) {
    var m = /^(\d{4})-(\d{2})/.exec(hojeISO), out = '<option value="">Escolha</option>';
    for (var i = 0, t = +m[1] * 12 + (+m[2] - 1); i < n; i++, t--) {
      var ano = Math.floor(t / 12), mes = t % 12;
      var v = ano + '-' + (mes < 9 ? '0' : '') + (mes + 1);
      out += '<option value="' + v + '"' + (v === atual ? ' selected' : '') + '>' + MESES[mes] + ' de ' + ano + '</option>';
    }
    return out;
  }

  function campoResposta(d, campo, rotuloTxt, miolo, valor) {
    var id = 'dc-r-' + campo + '-' + esc(d.id);
    var dados = 'id="' + id + '" data-a="informar" data-d="' + esc(d.id) + '" data-campo="' + campo + '"';
    return '<div class="campo"><label for="' + id + '">' + esc(rotuloTxt) + '</label>' +
      (miolo ? '<select ' + dados + '>' + miolo + '</select>'
        : '<input ' + dados + ' placeholder="dd/mm/aaaa" inputmode="numeric" autocomplete="off" value="' + esc(valor) + '">') + '</div>';
  }

  // o que a ferramenta precisa saber deste documento, logo abaixo da linha do item
  function perguntaDoc(estado, item, d, o, varios) {
    if (d.lugar === 'sugestao') return '';
    var hojeISO = o.hojeISO, resp = (o.respostas || {})[d.id] || {};
    var dd = ' data-d="' + esc(d.id) + '"', titulo, corpo;
    if (d.divergencia) {
      var movido = Pasta.resolverDivergencia(estado, d.id, 'mover', hojeISO).documentos.filter(function (x) { return x.id === d.id; })[0];
      var destino = itemDoDoc(estado, movido);
      titulo = 'Isto parece ' + (FEMININOS[d.divergencia] ? 'uma ' : 'um ') + Leitura.rotuloOrigem(d.divergencia) + '.';
      corpo = '<div class="chips"><button type="button" class="sec" data-a="div-manter"' + dd + '>Manter aqui</button>' +
        '<button type="button" class="sec" data-a="div-mover"' + dd + '>' + (destino ? 'Mover para ' + esc(destino.titulo) : 'Tirar deste item') + '</button></div>';
    } else {
      var falta = Pasta.oQueFalta(estado, d.id);
      if (!falta) return '';
      if (falta === 'tipo') {
        titulo = 'Que documento é este?';
        corpo = '<div class="chips">' + item.tipos.map(function (t) {
          return '<button type="button" class="chip" data-a="escolher-tipo"' + dd + ' data-v="' + esc(t) + '">' + esc(rotulo(t)) + '</button>';
        }).join('') + '</div>';
      } else if (falta === 'mes') {
        titulo = 'Não consegui ler o mês.';
        corpo = campoResposta(d, 'mes', 'Mês do ' + Leitura.rotuloOrigem(d.leitura.tipo), opcoesMes(hojeISO, 12, resp.mes));
      } else if (falta === 'periodo') {
        titulo = 'Não consegui ler o período do extrato.';
        corpo = '<div class="dc-perg-dois">' + campoResposta(d, 'de', 'De', opcoesMes(hojeISO, 18, resp.de)) + campoResposta(d, 'ate', 'Até', opcoesMes(hojeISO, 18, resp.ate)) + '</div>';
      } else if (falta === 'atualizada') {
        titulo = 'A certidão está atualizada?';
        corpo = '<p class="mini">' + (d.leitura.dataEmissao ? 'Data que li no documento: ' + fmtDataBR(d.leitura.dataEmissao) + '.' : 'Não achei a data de emissão. Abra e confira.') + '</p>' +
          '<div class="chips"><button type="button" class="sec" data-a="confirmar-lista"' + dd + '>Sim, está</button>' +
          '<button type="button" class="sec" data-a="abrir"' + dd + '>Ver documento</button></div>';
      } else if (falta === 'pessoa') {
        titulo = 'Este documento está no nome de outra pessoa.';
        corpo = '<p class="mini">' + (d.leitura.nomeLido ? 'Nome que li: ' + esc(d.leitura.nomeLido) + '.' : 'O CPF é diferente do CPF do cliente.') + '</p>' +
          '<div class="chips"><button type="button" class="sec" data-a="confirmar-lista"' + dd + '>Está certo, manter</button>' +
          '<button type="button" class="sec" data-a="abrir"' + dd + '>Ver documento</button></div>';
      } else {
        titulo = 'Não consegui ler a data.';
        corpo = campoResposta(d, 'data', 'Data de emissão', '', resp.data);
      }
    }
    return '<div class="dc-perg" role="group" aria-label="' + esc(titulo) + '"><p class="dc-perg-t">' + esc(titulo) + '</p>' +
      (varios ? '<p class="mini dc-arq-nome">' + esc(d.nome) + '</p>' : '') + corpo +
      (resp.erro ? '<p class="dc-erro" role="alert">' + esc(resp.erro) + '</p>' : '') + '</div>';
  }

  function linhaItem(estado, it, o) {
    var docs = it.documentos, st = it.status.estado, item = it.item;
    var perguntas = docs.filter(function (d) { return d.itemId === item.id; }).map(function (d) {
      return perguntaDoc(estado, item, d, o, docs.length > 1);
    }).join('');
    var lendo = estado.documentos.filter(function (d) { return d.processando && d.itemId === item.id; }).length;
    var d = docs.length ? (perguntas ? (docs.length > 1 ? docs.length + ' arquivos' : docs[0].nome) : it.status.motivo || descricaoDocs(docs)) : item.detalhe;
    if (lendo) d = lendo > 1 ? 'Lendo ' + lendo + ' arquivos…' : 'Lendo o arquivo…';
    // sem documento, o botao Anexar ja diz que falta: a etiqueta fica so para o leitor de tela
    var etiqueta = docs.length ? tag(st) : '<span class="dc-so-leitor">' + tag(st) + '</span>';
    var corpo = ico(item.icone, 40) +
      '<span class="item-c"><span class="item-t">' + esc(item.titulo) + '</span><span class="item-d">' + esc(d) + '</span>' + etiqueta + '</span>';
    var quem = estado.compradores.length > 1 ? ' do comprador ' + (item.comprador + 1) : '';
    var rotuloBt = docs.length ? 'Anexar mais' : 'Anexar';
    return '<div class="dc-linha" data-linha="' + esc(item.id) + '"><div class="item">' +
      (docs.length ? '<button type="button" class="item-abre" data-a="abrir" data-d="' + esc(docs[0].id) + '">' + corpo + '</button>'
        : '<div class="item-abre">' + corpo + '</div>') +
      (st === 'conferido' ? '' : '<button type="button" class="sec dc-anexa" data-a="anexar-item" data-item="' + esc(item.id) +
        '" aria-label="' + rotuloBt + ' ' + esc(item.titulo) + quem + '">' + rotuloBt + '</button>') +
      '</div>' + perguntas + '</div>';
  }

  // arquivos soltos de uma vez: a ferramenta sugere o lugar e o corretor confirma
  function blocoSugestoes(estado, hojeISO) {
    var lista = Pasta.sugestoes(estado, hojeISO).filter(function (s) { return s.item; });
    if (!lista.length) return '';
    var dois = estado.compradores.length > 1;
    function linha(s) {
      var d = s.doc, dono = d.compradores.length;
      var quem = !dois ? '' : (!dono ? '. Falta dizer de quem é' : (dono > 1 ? ' dos dois compradores' : ' do comprador ' + (d.compradores[0] + 1)));
      var corpo = ico(s.item.icone, 40) + '<span class="item-c"><span class="item-t">' + esc(nomeComMes(d) + (dois && d.leitura.nomeLido ? ' de ' + d.leitura.nomeLido : '')) + '</span>' +
        '<span class="item-d">' + esc('Vai para: ' + s.item.titulo + quem) + '</span><span class="item-d dc-arq-nome">' + esc(d.nome) + '</span></span>';
      return '<div class="item"><button type="button" class="item-abre" data-a="abrir" data-d="' + esc(d.id) + '">' + corpo +
        (s.segura || dono ? '' : '<span class="tag t-duv">Escolher</span>') + '</button>' +
        (!s.segura && dono ? '<button type="button" class="sec dc-anexa" data-a="aceitar" data-d="' + esc(d.id) + '" aria-label="Confirmar ' + esc(nomeComMes(d)) + '">Confirmar</button>' : '') + '</div>';
    }
    var seguras = lista.filter(function (s) { return s.segura; }), outras = lista.filter(function (s) { return !s.segura; });
    return '<section class="dc-sug" aria-labelledby="dc-sug-t"><h2 class="h3" id="dc-sug-t">Confira onde cada arquivo entra</h2>' +
      '<p class="mini">Toque em um arquivo para ver ou mudar o lugar dele.</p>' +
      seguras.map(linha).join('') +
      (seguras.length ? '<button type="button" class="pri larga" data-a="aceitar-todas">Confirmar todas' + (outras.length ? ' as ' + seguras.length + ' acima' : '') + '</button>' : '') +
      (outras.length ? '<p class="mini">Não tenho certeza destas. Confira uma a uma.</p>' + outras.map(linha).join('') : '') + '</section>';
  }

  function secaoGrupo(estado, g, o) {
    var conta = g.itens.filter(function (i) { return i.status.estado === 'conferido'; }).length;
    var nome = g.grupo === 'pessoais' ? 'Documentos pessoais' : 'Documentos financeiros';
    return '<div>' +
      '<div class="grupo-t"><h3 class="h3">' + nome + '</h3><span class="mini num">' + conta + ' de ' + g.itens.length + '</span></div>' +
      g.itens.map(function (i) { return linhaItem(estado, i, o); }).join('') +
    '</div>';
  }

  function blocosChecklist(estado, o) {
    var grupos = Pasta.checklist(estado, o.hojeISO);
    var dois = estado.compradores.length > 1;
    var out = '';
    estado.compradores.forEach(function (c, i) {
      var meus = grupos.filter(function (g) { return g.comprador === i; });
      var nome = nomeComprador(estado, i);
      out += '<section class="dc-comp"><h2 class="h2 dc-comp-t">' + (dois ? 'Comprador ' + (i + 1) : 'Documentos do cliente') +
        (nome ? ' <span>· ' + esc(nome) + '</span>' : '') + '</h2>' +
        '<div class="grade g2 dc-grupos">' + meus.map(function (g) { return secaoGrupo(estado, g, o); }).join('') + '</div></section>';
    });
    return out;
  }

  function lista(ns) { return ns.length > 1 ? ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1] : String(ns[0]); }

  // o que a leitura nao resolveu sozinha: paginas nao lidas e paginas giradas
  function avisosDaLeitura(r, nome) {
    var out = [], n = r.paginas.length, nao = r.paginasNaoLidas || 0;
    if (r.mistura && r.mistura.length) {
      var umPdf = r.paginas.every(function (p) { return p.formato === 'pdf' && p.arquivo === r.paginas[0].arquivo; });
      out.push({ nome: nome, titulo: 'Este PDF tem vários documentos juntos', separar: umPdf ? r.paginas[0].arquivo : null,
        texto: 'Achei pelo menos ' + lista(r.mistura.map(function (t) { return Leitura.rotuloOrigem(t); })) + '. Separe em partes, anexe cada uma aqui e remova o arquivo misturado.' });
    }
    if (nao && nao >= n) out.push({ nome: nome, titulo: 'Arquivo guardado sem leitura', texto: 'Ele está na pasta. Escolha o tipo do documento e preencha os dados que faltarem.' });
    else if (nao) out.push({ nome: nome, titulo: 'Li ' + (n - nao) + ' de ' + n + ' páginas. Confira o restante.', texto: 'As outras páginas estão na pasta, só não foram lidas.' });
    [[false, 'deitada'], [true, 'de cabeça para baixo']].forEach(function (g) {
      var meus = (r.giroSugerido || []).filter(function (x) { return (x.rotacao === 180) === g[0]; });
      if (!meus.length) return;
      var varias = meus.length > 1, nums = lista(meus.map(function (x) { return x.pagina + 1; }));
      out.push({
        nome: nome,
        titulo: (varias ? 'As páginas ' + nums + ' parecem ' : 'A página ' + nums + ' parece ') + g[1] + (varias && !g[0] ? 's' : ''),
        texto: 'Endireite para o correspondente ler sem girar.',
        giros: meus.map(function (x) { var p = r.paginas[x.pagina]; return { arquivo: p.arquivo, indice: p.indice, rotacao: x.rotacao }; })
      });
    });
    return out;
  }

  function avisoRepetido(nome, docId) {
    return { nome: nome, titulo: 'Este arquivo já está na pasta', texto: 'O conteúdo é igual ao de outro arquivo que você já anexou.', doc: docId, repetido: true };
  }

  function avisoQualidade(a, i) {
    var titulo = String(a.titulo || ''), nome = String(a.nome || '');
    var texto = titulo.indexOf(nome) >= 0 || !nome ? a.texto : nome + ': ' + a.texto;
    return '<div class="aviso' + (a.erro ? ' aviso-e' : '') + ' entra">' + ico('alerta', 40) +
      '<div style="flex:1 1 auto;min-width:0"><b>' + esc(titulo) + '</b><span>' + esc(texto) + '</span></div>' +
      (a.giros ? '<button type="button" class="gho" style="flex:none" data-a="girar-sugerido" data-i="' + i + '">Girar no PDF</button>' : '') +
      (a.separar ? '<button type="button" class="gho" style="flex:none" data-a="separar-misto" data-i="' + i + '">Separar agora</button>' : '') +
      (a.repetido ? '<button type="button" class="gho" style="flex:none" data-a="remover-repetido" data-i="' + i + '">Tirar o repetido</button>' : '') +
      '<button type="button" class="gho" style="flex:none" data-a="usar-assim" data-i="' + i + '">' + (a.erro ? 'Entendi' : a.repetido ? 'Manter os dois' : 'Usar assim') + '</button></div>';
  }

  function itemLendo(estado, lendo) {
    var nomes = estado.documentos.filter(function (d) { return d.processando; }).map(function (d) { return d.nome; });
    if (!nomes.length) return '';
    var total = (lendo && lendo.total) || nomes.length;
    var qtd = nomes.length;
    var d = nomes[0] + (qtd > 1 ? ' e mais ' + (qtd - 1) : '');
    var t = lendo && lendo.total ? '<span class="tag t-lendo num">' + (lendo.feitos || 0) + ' de ' + total + '</span>' : '<span class="tag t-lendo">Lendo</span>';
    return '<div class="item" role="status">' + ico('lupa', 40) +
      '<div class="item-c"><span class="item-t">Lendo ' + qtd + (qtd === 1 ? ' arquivo' : ' arquivos') + '</span>' +
      '<span class="item-d">' + esc(d) + '. Pode continuar usando a tela.</span><button type="button" class="gho" data-a="pular-leitura">Pular leitura</button></div>' + t + '</div>';
  }

  function itensAClassificar(estado) {
    return Pasta.aClassificar(estado).map(function (d) {
      return '<button type="button" class="item" data-a="abrir" data-d="' + esc(d.id) + '">' + ico('documento', 40) +
        '<div class="item-c"><span class="item-t">A classificar</span><span class="item-d">' + esc(d.nome) + ': toque para dizer o que é.</span></div>' +
        '<span class="tag t-duv">Escolher</span></button>';
    }).join('');
  }

  function blocoOutros(estado) {
    var outros = Pasta.outrosDocumentos(estado);
    if (!outros.length) return '';
    return '<section class="dc-comp"><div class="grupo-t"><h2 class="h3">Outros documentos</h2><span class="mini">No fim da pasta</span></div>' + outros.map(function (d) {
      return '<button type="button" class="item" data-a="abrir" data-d="' + esc(d.id) + '">' + ico('documento', 40) +
        '<div class="item-c"><span class="item-t">' + esc(rotulo(tipoLido(d))) + '</span><span class="item-d">' + esc(d.nome) + '</span></div></button>';
    }).join('') + '</section>';
  }

  function tipoLido(d) { return d.leitura ? d.leitura.tipo : null; }

  function cartaoTamanho(bytes) {
    var pct = Math.max(0, Math.min(100, Math.round(bytes / LIMITE_PDF_BYTES * 100)));
    var passa = bytes > LIMITE_PDF_BYTES;
    return '<div class="card"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:8px">' +
      '<span class="h3" style="font-size:15px">Tamanho do PDF</span><span class="num" style="font-weight:700">' + Pdf.formatarMB(bytes) + ' de 10 MB</span></div>' +
      '<div class="medidor"><span style="width:' + pct + '%"></span></div>' +
      (passa ? '<p class="mini" style="margin-top:8px">Passa do limite: ao gerar o PDF, as fotos serão comprimidas para caber.</p>' : '') + '</div>';
  }

  function contexto(estado) {
    var m = Regras.MODALIDADES.filter(function (x) { return x.id === estado.config.modalidade; })[0];
    var cs = estado.config.compradores;
    var p = Regras.PERFIS.filter(function (x) { return x.id === (cs[0] && cs[0].perfil); })[0];
    var partes = [m ? m.titulo : ''];
    partes.push(cs.length > 1 ? cs.length + ' compradores' : (p ? p.titulo : ''));
    return partes.filter(Boolean).join(' · ');
  }

  function telaDocumentos(estado, opcoes) {
    var o = opcoes || {};
    var hojeISO = o.hojeISO || hojeISOPadrao();
    var avisos = o.avisos || [];
    var pr = Pasta.progresso(estado, hojeISO);
    var temDoc = estado.documentos.some(function (d) { return !d.processando; });
    var faltam = pr.total - pr.prontos;
    var titulo = temDoc ? pr.prontos + ' de ' + pr.total + ' prontos' : pr.total + ' documentos para pedir';
    var ctx = contexto(estado);
    var provisorio = estado.config.modalidade === 'assoc' && Regras.ASSOCIATIVO_PROVISORIO;

    var anel = '<div class="anel-p" style="background:conic-gradient(#E4032B ' + pr.pct + '%,var(--dc-soft) 0)"><span>' + pr.pct + '%</span></div>';

    var fila = avisos.map(avisoQualidade).join('') + itemLendo(estado, o.lendo) + blocoSugestoes(estado, hojeISO) + itensAClassificar(estado);

    return '<section class="dc-tela dc-fundo-cel dc-docs">' +
      '<div class="dc-corpo dc-pag">' +
        '<div class="v-desk-b"><p class="olho">' + esc(ctx) + '</p>' +
        '<h1 class="h1" id="dc-titulo" tabindex="-1" style="margin-top:8px">Pasta do cliente</h1></div>' +
        '<div class="dc-docs-cab v-cel-b">' + anel +
          '<div style="min-width:0"><h1 class="h2" id="dc-titulo-cel" style="font-size:22px">' + esc(titulo) + '</h1>' +
          '<p class="mini" style="margin-top:2px">' + esc(ctx) + '</p></div></div>' +
        '<div class="colunas dc-docs-col">' +
          '<div class="col-pri">' +
            '<input type="file" id="dc-arquivo" multiple accept="' + ACEITA + '" hidden>' +
            (provisorio ? '<p class="mini dc-prov">Regra do Associativo em validação. Esta lista ainda é uma proposta.</p>' : '') +
            (fila ? '<div class="dc-fila" aria-live="polite">' + fila + '</div>' : '<div class="dc-fila" aria-live="polite"></div>') +
            blocosChecklist(estado, { hojeISO: hojeISO, respostas: o.respostas }) + blocoOutros(estado) +
            '<h2 class="h3 dc-varios">Recebeu tudo junto?</h2>' +
            '<button type="button" class="drop" data-a="anexar" id="dc-drop">' + ico('anexar', 48, ' class="dc-drop-ico"') +
              '<span><span class="tile-t dc-drop-t">Soltar vários arquivos</span>' +
              '<span class="tile-d">Foto, PDF, Word ou Excel. A ferramenta sugere o lugar de cada um e você confirma.</span></span></button>' +
            '<details class="dc-gerais"><summary>Avisos gerais da documentação</summary><ul>' +
              Regras.AVISOS_GERAIS.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></details>' +
          '</div>' +
          '<aside class="col-lat dc-docs-lat" aria-label="Andamento da pasta">' +
            '<div class="card v-desk-b"><div style="display:flex;align-items:center;gap:14px">' + anel +
              '<div><h2 class="h2" style="font-size:22px">' + esc(titulo) + '</h2><p class="mini">' + faltam + (faltam === 1 ? ' item pendente' : ' itens pendentes') + '</p></div></div>' +
              '<button type="button" class="pri larga" data-a="avancar" style="margin-top:16px">Revisar resumo</button>' +
              '<button type="button" class="gho larga" data-a="baixar" style="margin-top:4px">Baixar parcial para continuar depois</button>' +
              '<button type="button" class="gho larga" data-a="voltar" style="margin-top:4px">Trocar tabela ou compradores</button></div>' +
            cartaoTamanho(o.tamanhoBytes || 0) +
            '<div class="dc-priv">' + ico('cadeado', 32) + '<p class="mini">Tudo acontece no seu aparelho. Se fechar esta página sem baixar, a pasta se perde.</p></div>' +
          '</aside>' +
        '</div>' +
      '</div>' +
      '<div class="dc-pe v-cel-b"><button type="button" class="pri larga" data-a="avancar">Revisar resumo</button>' +
        '<p class="mini" style="text-align:center">' + (temDoc ? faltam + (faltam === 1 ? ' item ainda pendente' : ' itens ainda pendentes') : 'Você pode revisar e baixar a qualquer momento') + '</p></div>' +
    '</section>';
  }

  // ---------- conferir documento ----------

  var TIPOS_CONFERIR = ['cnh', 'rg', 'cpf', 'passaporte', 'rne', 'ctps', 'cert_nascimento', 'cert_casamento', 'cert_uniao', 'cert_obito',
    'resid', 'decl_resid', 'holerite', 'prolabore', 'extrato', 'fgts', 'ir', 'contrato_social', 'cartao_cnpj', 'simples'];
  var FEMININOS = { cnh: 1, ctps: 1, cert_nascimento: 1, cert_casamento: 1, cert_uniao: 0, cert_obito: 1, decl_resid: 1, simples: 1 };

  function previaSegura(url) { return /^blob:/.test(String(url || '')) ? String(url) : ''; }

  function itemDoDoc(estado, doc) {
    if (doc.itemId == null) return null;
    var lista = Regras.listarItens(estado.config);
    for (var i = 0; i < lista.length; i++) { if (lista[i].id === doc.itemId) return lista[i]; }
    return null;
  }

  function blocoPrevia(doc, pagina, ui) {
    var n = doc.paginas.length;
    var url = previaSegura(ui.previaUrl);
    var rot = n && doc.paginas[pagina] ? doc.paginas[pagina].rotacao || 0 : 0;
    var visual;
    if (url) {
      visual = '<img class="dc-prev-img" src="' + esc(url) + '" alt="Prévia da página ' + (pagina + 1) + ' de ' + esc(doc.nome) + '">';
    } else {
      visual = '<div class="folha dc-prev-vazia" aria-hidden="true"><i style="width:46%;height:10px;background:#C8D2D7"></i><i style="margin-top:14px"></i><i style="width:92%"></i><i style="width:80%"></i><i></i><i style="width:64%"></i></div>' +
        '<p class="mini dc-prev-msg" role="status">' + (!n ? 'Este documento não tem páginas.' : (ui.previaErro ? 'Não foi possível mostrar a prévia desta página.' : 'Carregando a prévia…')) + '</p>';
    }
    var pos = n ? 'Página ' + (pagina + 1) + ' de ' + n : 'Sem páginas';
    var rotTxt = rot ? ' <span class="mini">(girada ' + rot + '°)</span>' : '';
    return '<div class="dc-prev">' + visual + '</div>' +
      '<div class="dc-prev-barra">' +
        '<div class="dc-pag-nav"><button type="button" class="ico-btn" data-a="pag-ant" aria-label="Página anterior"' + (pagina <= 0 ? ' disabled' : '') + '>&lsaquo;</button>' +
        '<span class="mini num" aria-live="polite">' + pos + rotTxt + '</span>' +
        '<button type="button" class="ico-btn" data-a="pag-prox" aria-label="Próxima página"' + (pagina >= n - 1 ? ' disabled' : '') + '>&rsaquo;</button></div>' +
        '<div class="dc-ajustes">' +
          '<button type="button" class="sec" data-a="girar"' + (n ? '' : ' disabled') + '>Girar</button>' +
          '<button type="button" class="sec" data-a="tirar"' + (n ? '' : ' disabled') + '>Tirar página</button>' +
          '<button type="button" class="sec" data-a="dividir"' + (pagina < 1 ? ' disabled' : '') + '>Dividir em dois</button>' +
        '</div></div>';
  }

  function conferir(doc, estado, uiOpc) {
    var ui = uiOpc || {};
    var n = doc.paginas.length;
    var pagina = Math.max(0, Math.min(ui.pagina || 0, Math.max(0, n - 1)));
    var hojeISO = ui.hojeISO || hojeISOPadrao();
    var tipo = doc.leitura ? doc.leitura.tipo : null;
    var item = itemDoDoc(estado, doc);
    var st = item ? Pasta.estadoItem(estado, item, hojeISO) : { estado: 'duvida', motivo: '' };

    var titulo, sub;
    if (!tipo) {
      titulo = doc.confirmado ? 'Outro documento' : 'Não consegui identificar este documento';
      sub = item ? 'Escolha o tipo abaixo.'
        : 'Escolha o tipo abaixo' + (estado.compradores.length > 1 ? ' e de quem é' : '') + '. Se não estiver na lista, confirme como Outro documento: ele entra no fim da pasta.';
    } else {
      var art = FEMININOS[tipo] ? 'uma ' : 'um ';
      titulo = doc.confirmado || doc.tipoDefinido ? rotulo(tipo) : 'Parece ' + art + Leitura.rotuloOrigem(tipo);
      sub = st.motivo || (doc.confirmado ? 'Você conferiu este documento.' : 'Confira se está certo e confirme.');
    }

    var opcoesTipo = TIPOS_CONFERIR.map(function (t) {
      return '<option value="' + esc(t) + '"' + (t === tipo ? ' selected' : '') + '>' + esc(rotulo(t)) + '</option>';
    }).join('') + '<option value=""' + (!tipo ? ' selected' : '') + '>Outro documento</option>';

    var dono = '';
    if (estado.compradores.length > 1) {
      var cs = doc.compradores, chips = '';
      for (var i = 0; i < estado.compradores.length; i++) {
        var on = cs.length === 1 && cs[0] === i;
        chips += '<button type="button" class="chip' + (on ? ' on' : '') + '" data-a="dono" data-v="' + i + '" aria-pressed="' + (on ? 'true' : 'false') + '">Comprador ' + (i + 1) + '</button>';
      }
      var ambos = cs.length === estado.compradores.length;
      chips += '<button type="button" class="chip' + (ambos ? ' on' : '') + '" data-a="dono" data-v="todos" aria-pressed="' + (ambos ? 'true' : 'false') + '">Dos dois</button>';
      dono = '<div><p class="rot" style="margin-bottom:8px">De quem é?</p><div class="chips">' + chips + '</div></div>';
    }

    var pedeData = !item || item.validadeDias != null || item.confirmarAtualizada;
    var dataVal = ui.data != null ? ui.data : fmtDataBR(doc.leitura && doc.leitura.dataEmissao);
    var campoData = pedeData ?
      '<div class="campo"><label for="dc-data">Data de emissão</label><input id="dc-data" name="data" placeholder="dd/mm/aaaa" inputmode="numeric" autocomplete="off" value="' + esc(dataVal) + '"></div>' : '';

    // o mes lido decide se os extratos cobrem o periodo: precisa aparecer e poder ser corrigido
    var periodo = '';
    if (tipo === 'extrato') {
      var cs2 = (doc.leitura.competencias || []).slice().sort();
      var de = ui.de != null ? ui.de : cs2[0] || '', ate = ui.ate != null ? ui.ate : cs2[cs2.length - 1] || '';
      periodo = '<div class="dc-perg-dois">' +
        '<div class="campo"><label for="dc-de">Extrato de</label><select id="dc-de">' + opcoesMes(hojeISO, 36, de) + '</select></div>' +
        '<div class="campo"><label for="dc-ate">Até</label><select id="dc-ate">' + opcoesMes(hojeISO, 36, ate) + '</select></div></div>';
    }

    var irmaos = estado.documentos.filter(function (d) { return d.id !== doc.id && !d.processando && doc.itemId != null && d.itemId === doc.itemId; });
    var outros = irmaos.length ? '<div><p class="rot" style="margin-bottom:8px">Outros arquivos deste item</p><div class="chips">' +
      irmaos.map(function (d) { return '<button type="button" class="chip" data-a="abrir" data-d="' + esc(d.id) + '">' + esc(tipoLido(d) === 'extrato' && d.leitura.competencias.length ? nomeComMes(d) : d.nome) + '</button>'; }).join('') + '</div></div>' : '';

    return '<div class="dc-modal-fundo" data-a="fundo">' +
      '<div class="dc-modal" role="dialog" aria-modal="true" aria-labelledby="dc-conf-t">' +
        '<div class="dc-modal-esq">' + blocoPrevia(doc, pagina, ui) + '</div>' +
        '<div class="dc-modal-dir">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">' +
            '<div style="min-width:0">' + tag(st.estado) +
              '<h2 class="h2" id="dc-conf-t" style="margin-top:10px;font-size:22px" tabindex="-1">' + esc(titulo) + '</h2>' +
              '<p class="sub" style="margin-top:4px">' + esc(sub) + '</p>' +
              '<p class="mini dc-arq-nome">' + esc(doc.nome) + '</p></div>' +
            '<button type="button" class="ico-btn" data-a="fechar-conf" aria-label="Fechar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></div>' +
          '<div class="campo"><label for="dc-tipo">Tipo de documento</label><select id="dc-tipo" data-a="tipo">' + opcoesTipo + '</select></div>' +
          dono + campoData + periodo + outros +
          (ui.info ? '<p class="mini dc-info" role="status">' + esc(ui.info) + '</p>' : '') +
          (ui.erro ? '<p class="dc-erro" role="alert">' + esc(ui.erro) + '</p>' : '') +
          '<div class="dc-modal-pe">' +
            '<button type="button" class="pri" data-a="confirmar" style="flex:1 1 200px">Confirmar</button>' +
            '<button type="button" class="sec" data-a="remover-doc">Remover da pasta</button></div>' +
        '</div>' +
      '</div></div>';
  }


  // ---------- resumo ----------

  function rotulosPerfil(perfil) {
    if (perfil === 'aut') return { atividade: 'Atividade', inicio: 'Início da atividade' };
    if (perfil === 'emp' || perfil === 'pj') return { atividade: 'Empresa', inicio: 'Início' };
    return { atividade: 'Empregador', inicio: 'Data de admissão' };
  }

  // numero vira reais e data ISO vira dd/mm/aaaa; texto digitado segue como esta
  function textoDado(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? fmtDataBR(v) : String(v);
  }

  // linha pequena sob o campo: de onde veio o valor
  function origemCampo(estado, i, campo) {
    var c = estado.compradores[i] || {};
    var valor = c.dados ? c.dados[campo] : null;
    var o = c.origem ? c.origem[campo] : null;
    if (valor == null || valor === '') return 'Digite';
    if (o === 'manual') return 'Digitado por você';
    if (!o) return '';
    if (campo === 'rendaBruta') return '<i>' + esc(o) + '. Confira o valor.</i>';
    return '<b>' + esc(o) + '</b>';
  }

  function campoTexto(id, rotuloTxt, valor, ph, dados, extra) {
    return '<div class="campo"' + (extra && extra.cheio ? ' style="grid-column:1 / -1"' : '') + '><label for="' + id + '">' + esc(rotuloTxt) + '</label>' +
      '<input id="' + id + '" ' + dados + ' value="' + esc(valor) + '" placeholder="' + esc(ph || 'Digite') + '" autocomplete="off"' +
      (extra && extra.modo ? ' inputmode="' + extra.modo + '"' : '') + '>' + (extra && extra.origem != null ? '<span class="origem" data-origem>' + extra.origem + '</span>' : '') + '</div>';
  }

  function campoFixo(id, rotuloTxt, valor, nota, cheio) {
    return '<div class="campo"' + (cheio ? ' style="grid-column:1 / -1"' : '') + '><label for="' + id + '">' + esc(rotuloTxt) + '</label>' +
      '<input id="' + id + '" value="' + esc(valor) + '" readonly style="background:var(--dc-bg);font-weight:600">' +
      (nota ? '<span class="origem">' + esc(nota) + '</span>' : '') + '</div>';
  }

  function blocoCompradorResumo(estado, i) {
    var cfg = estado.config.compradores[i] || {}, d = estado.compradores[i].dados || {};
    var perfil = achar(Regras.PERFIS, cfg.perfil), civil = achar(Regras.CIVIS, cfg.civil);
    var rot = rotulosPerfil(cfg.perfil);
    function t(campo, nome, ph, extra) {
      var e = { origem: origemCampo(estado, i, campo) };
      if (extra) for (var k in extra) e[k] = extra[k];
      return campoTexto('r-' + campo + '-' + i, nome, textoDado(d[campo]), ph, 'data-r="comp" data-i="' + i + '" data-campo="' + campo + '"', e);
    }
    var nomeTit = d.nome ? ' <span>· ' + esc(d.nome) + '</span>' : '';
    return '<section class="card"><h2 class="h3" style="font-size:18px">Comprador ' + (i + 1) + '</h2>' +
      '<div class="dc-res-grade">' +
        t('nome', 'Nome completo', 'Digite o nome completo', { cheio: true }) +
        t('cpf', 'CPF', '000.000.000-00', { modo: 'numeric' }) +
        t('rg', 'RG', 'Digite') +
        t('nascimento', 'Nascimento', 'dd/mm/aaaa', { modo: 'numeric' }) +
        campoFixo('r-civil-' + i, 'Estado civil', civil ? civil.titulo : '', 'Informado por você') +
        t('telefone', 'Telefone', '(00) 00000-0000', { modo: 'tel' }) +
        t('email', 'E-mail', 'nome@email.com', { modo: 'email' }) +
        t('endereco', 'Endereço', 'Digite ou anexe o comprovante', { cheio: true }) +
        campoFixo('r-perfil-' + i, 'Perfil de renda', perfil ? perfil.titulo : '', '') +
        t('empregador', rot.atividade, 'Digite') +
        t('rendaBruta', 'Renda bruta', 'R$ 0,00', { modo: 'decimal' }) +
        t('admissao', rot.inicio, 'dd/mm/aaaa', { modo: 'numeric' }) +
      '</div></section>';
  }

  function campoVenda(id, rotuloTxt, campo, valor, ph) {
    return campoTexto(id, rotuloTxt, valor, ph, 'data-r="venda" data-campo="' + campo + '"', {});
  }

  function telaResumo(estado) {
    var m = achar(Regras.MODALIDADES, estado.config.modalidade);
    var v = estado.venda || {};
    var blocos = '';
    for (var i = 0; i < estado.compradores.length; i++) blocos += blocoCompradorResumo(estado, i);
    return '<section class="dc-tela dc-fundo-cel dc-resumo">' +
      '<div class="dc-corpo dc-pag">' +
        '<div><p class="olho">Resumo</p>' +
        '<h1 class="h1 dc-res-t" id="dc-titulo" tabindex="-1" style="margin-top:8px">Confira os dados para o CCA</h1>' +
        '<p class="sub" style="margin-top:8px;font-size:15px">Esta será a primeira página do PDF. O que veio dos documentos já está preenchido.</p></div>' +
        '<section class="card"><h2 class="h3" style="font-size:18px">Dados da venda</h2>' +
          '<div class="grade g4" style="margin-top:14px">' +
            '<div class="campo"><label for="r-tabela">Tabela</label><input id="r-tabela" value="' + esc(m ? m.titulo : '') + '" readonly style="background:var(--dc-bg);font-weight:700"></div>' +
            campoVenda('r-empreendimento', 'Empreendimento', 'empreendimento', v.empreendimento, 'Ex.: Village Gaia') +
            campoVenda('r-unidade', 'Unidade', 'unidade', v.unidade, 'Bloco e apartamento') +
            campoVenda('r-corretor', 'Corretor', 'corretor', v.corretor, 'Seu nome') +
          '</div></section>' +
        '<div class="dc-res-comps">' + blocos + '</div>' +
      '</div>' +
      '<div class="dc-pe dc-pe-linha">' +
        '<button type="button" class="pri" data-a="avancar">Gerar PDF da pasta</button>' +
        '<button type="button" class="sec" data-a="ir-docs">Voltar para a pasta</button>' +
      '</div>' +
    '</section>';
  }

  // ---------- baixar ----------

  var LIMITE_MB = 10;

  function iconeDoItem(estado, itemId) {
    var lista = Regras.listarItens(estado.config);
    for (var i = 0; i < lista.length; i++) { if (lista[i].id === itemId) return lista[i].icone || 'documento'; }
    return 'documento';
  }

  function chaveTag(tipo) { return tipo === 'vencido' ? 'vencido' : (tipo === 'duvida' ? 'duvida' : 'falta'); }

  function linhasPendenciasTela(estado, hojeISO) {
    var pend = Pasta.pendencias(estado, hojeISO);
    var dois = estado.compradores.length > 1;
    var faltas = pend.filter(function (p) { return p.tipo === 'falta'; });
    var outras = pend.filter(function (p) { return p.tipo !== 'falta'; });
    var html = outras.map(function (p) {
      var d = (dois && p.comprador != null ? 'Comprador ' + (p.comprador + 1) + ' · ' : '') + (p.motivo || '');
      return '<button type="button" class="item" data-a="ir-docs">' + ico(iconeDoItem(estado, p.itemId), 36) +
        '<div class="item-c"><span class="item-t">' + esc(p.titulo) + '</span><span class="item-d">' + esc(d) + '</span></div>' + tag(chaveTag(p.tipo)) + '</button>';
    }).join('');
    if (faltas.length) {
      var detalhe;
      if (dois) {
        var por = [];
        estado.compradores.forEach(function (c, i) {
          var n = faltas.filter(function (f) { return f.comprador === i; }).length;
          if (n) por.push('Comprador ' + (i + 1) + ' (' + n + ')');
        });
        detalhe = por.join(' e ');
      } else {
        detalhe = faltas.map(function (f) { return f.titulo; }).join(', ');
      }
      html += '<button type="button" class="item" data-a="ir-docs">' + ico('documento', 36) +
        '<div class="item-c"><span class="item-t">' + faltas.length + (faltas.length === 1 ? ' documento faltando' : ' documentos faltando') + '</span>' +
        '<span class="item-d">' + esc(detalhe) + '</span></div>' + tag('falta') + '</button>';
    }
    return { html: html, total: pend.length };
  }

  function cartaoTamanhoBaixar(bytes, excedeu) {
    var pct = Math.max(0, Math.min(100, Math.round(bytes / LIMITE_PDF_BYTES * 100)));
    var nota = excedeu
      ? 'O PDF não coube em ' + LIMITE_MB + ' MB, mesmo com as fotos comprimidas. Você ainda pode baixar, mas o CCA pode recusar o arquivo grande.'
      : (bytes > LIMITE_PDF_BYTES ? 'Passa do limite: ao gerar o PDF, as fotos serão comprimidas para caber.' : 'Cabe no limite sem perder a leitura dos documentos.');
    return '<div class="card dc-baixar-tam" style="padding:16px"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:8px">' +
      '<span class="h3" style="font-size:15px">Tamanho do PDF</span><span class="num" style="font-weight:700">' + Pdf.formatarMB(bytes) + ' de ' + LIMITE_MB + ' MB</span></div>' +
      '<div class="medidor"><span style="width:' + pct + '%' + (excedeu ? ';background:var(--dc-err)' : '') + '"></span></div>' +
      '<p class="mini' + (excedeu ? ' dc-erro' : '') + '" style="margin-top:8px"' + (excedeu ? ' role="alert"' : '') + '>' + esc(nota) + '</p></div>';
  }

  function textoLendo(n) {
    return 'Ainda lendo ' + n + (n === 1 ? ' arquivo' : ' arquivos') + '. Espere terminar para gerar o PDF.';
  }

  function telaBaixar(estado, opcoes) {
    var o = opcoes || {};
    var hojeISO = o.hojeISO || hojeISOPadrao();
    if (o.baixado) {
      return '<section class="dc-tela dc-fundo-cel dc-baixar"><div class="dc-corpo dc-pag">' +
        '<div class="dc-baixou">' + ico('pasta', 140, ' class="entra"') +
        '<h1 class="pergunta entra entra2" id="dc-titulo" tabindex="-1" style="margin-top:18px">Pasta baixada</h1>' +
        '<p class="sub entra entra3" style="margin-top:8px;font-size:16px">Envie o PDF ao CCA indicando a tabela do cliente. Ao fechar esta página, os documentos somem do aparelho.</p></div>' +
      '</div><div class="dc-pe dc-pe-linha"><button type="button" class="pri" data-a="nova">Montar outra pasta</button>' +
      '<button type="button" class="sec" data-a="rebaixar">Baixar de novo</button></div></section>';
    }
    var lista = linhasPendenciasTela(estado, hojeISO);
    var tem = lista.total > 0;
    var excedeu = !!o.excedeu;
    var rotuloBtn = o.gerando ? 'Gerando o PDF…' : (tem || excedeu ? 'Baixar mesmo assim' : 'Baixar PDF da pasta');
    var cabeca = tem
      ? '<div style="display:flex;align-items:center;gap:12px">' + ico('alerta', 56) +
          '<h1 class="pergunta dc-baixar-t" id="dc-titulo" tabindex="-1">Esta pasta ainda tem pendências</h1></div>' +
        '<p class="sub" style="margin-top:10px;font-size:15px">Você pode baixar assim mesmo. As pendências vão listadas na primeira página, para o CCA saber.</p>' +
        '<div style="margin-top:16px">' + lista.html + '</div>'
      : '<div style="display:flex;align-items:center;gap:12px">' + ico('pasta', 56) +
          '<h1 class="pergunta dc-baixar-t" id="dc-titulo" tabindex="-1">Pasta pronta para baixar</h1></div>' +
        '<p class="sub" style="margin-top:10px;font-size:15px">Todos os documentos foram conferidos. O PDF único leva o resumo na primeira página.</p>';
    return '<section class="dc-tela dc-fundo-cel dc-baixar"><div class="dc-corpo dc-pag"><div class="dc-baixar-in">' +
      '<div>' + cabeca + '</div>' +
      cartaoTamanhoBaixar(o.tamanhoBytes || 0, excedeu) +
      (o.erro ? '<p class="dc-erro" role="alert">' + esc(o.erro) + '</p>' : '') +
      (o.lendo ? '<p class="mini" role="status">' + esc(textoLendo(o.lendo)) + '</p>' : '') +
    '</div></div>' +
    '<div class="dc-pe dc-pe-linha dc-baixar-pe">' +
      '<button type="button" class="pri" data-a="gerar"' + (o.gerando ? ' disabled aria-busy="true"' : (o.lendo ? ' disabled' : '')) + '>' + rotuloBtn + '</button>' +
      (tem ? '<button type="button" class="sec" data-a="ir-docs"' + (o.gerando ? ' disabled' : '') + '>Voltar e resolver</button>'
           : '<button type="button" class="sec" data-a="voltar"' + (o.gerando ? ' disabled' : '') + '>Voltar ao resumo</button>') +
      (tem ? '<p class="mini" style="text-align:center;flex:1 1 100%">Para continuar outro dia, é só reanexar este PDF. A pasta volta como estava.</p>' : '') +
    '</div></section>';
  }

  // ---------- retomada de pasta baixada ----------

  // pasta em andamento: tem documento ou algum dado digitado/lido
  function pastaEmAndamento(estado) {
    if (!estado) return false;
    if ((estado.documentos || []).length) return true;
    var v = estado.venda || {};
    if (v.empreendimento || v.unidade || v.corretor) return true;
    return (estado.compradores || []).some(function (c) { return c && c.dados && Object.keys(c.dados).length > 0; });
  }

  function decidirRetomada(temPastaEmAndamento, pastaRestaurada) {
    if (!pastaRestaurada) return 'documento-comum';
    return temPastaEmAndamento ? 'confirmar' : 'restaurar';
  }


  // ---------- ferramentas avulsas ----------

  var FERRAMENTAS = [
    ['juntar', 'Juntar', 'Adicione os arquivos que vão virar um só', 'PDF ou fotos', 'Juntar e baixar'],
    ['dividir', 'Dividir', 'Escolha o PDF que vai dividir', 'Um arquivo por vez', 'Dividir e baixar'],
    ['comprimir', 'Comprimir', 'Escolha o PDF que vai comprimir', 'Um arquivo por vez', 'Comprimir e baixar'],
    ['converter', 'Converter', 'Escolha o arquivo para converter', 'Foto, Word, Excel ou PowerPoint', 'Converter e baixar']
  ];
  var NIVEIS_NOMES = ['Máxima', 'Equilibrada', 'Menor arquivo'];

  function textoGrupo(g) {
    var ini = g[0] + 1, fim = g[1];
    if (ini === fim) return 'página ' + ini;
    return 'páginas ' + ini + (fim - ini === 1 ? ' e ' : ' a ') + fim;
  }

  function ferrLista(ui) {
    var arqs = ui.arquivos || [];
    if (!arqs.length) return '';
    var juntar = ui.ferramenta === 'juntar';
    var itens = arqs.map(function (a, i) {
      var tagHtml = a.estado === 'lendo' ? '<span class="tag t-duv">Lendo</span>' : (a.estado === 'ok' && ui.ferramenta === 'converter' ? '<span class="tag t-ok">Pronto</span>' : '');
      var ordem = juntar && arqs.length > 1
        ? '<button type="button" class="ico-btn" data-a="ferr-sobe" data-i="' + i + '" aria-label="Subir ' + esc(a.nome) + '"' + (i === 0 ? ' disabled' : '') + '><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"></path></svg></button>' +
          '<button type="button" class="ico-btn" data-a="ferr-desce" data-i="' + i + '" aria-label="Descer ' + esc(a.nome) + '"' + (i === arqs.length - 1 ? ' disabled' : '') + '><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></button>'
        : '';
      return '<div class="item">' +
        (juntar ? '<span class="num dc-ferr-n">' + (i + 1) + '</span>' : '') +
        ico('documento', 36) +
        '<div class="item-c"><span class="item-t">' + esc(a.nome) + '</span><span class="item-d">' + esc(a.detalhe) + '</span></div>' +
        '<span class="item-a">' + tagHtml + ordem +
        '<button type="button" class="ico-btn" data-a="ferr-tira" data-i="' + i + '" aria-label="Remover ' + esc(a.nome) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></span>' +
      '</div>';
    }).join('');
    return '<div class="dc-ferr-sec"><p class="rot" style="margin-bottom:8px">' + (juntar && arqs.length > 1 ? 'Use as setas para mudar a ordem' : 'Arquivo') + '</p>' + itens + '</div>';
  }

  function ferrDividir(ui) {
    var total = ui.total || 0;
    if (!total) return '';
    var cortes = ui.cortes || [];
    var grupos = Ferr.gruposDeCorte(total, cortes);
    var set = {};
    grupos.forEach(function (g, i) { if (i > 0) set[g[0]] = 1; });
    var fios = '';
    for (var p = 1; p <= total; p++) {
      var previa = (ui.previas || [])[p - 1];
      fios += '<div class="dc-ferr-par"><div class="folha dc-ferr-folha" data-p="' + (p - 1) + '">' + (previa
        ? '<img src="' + esc(previa) + '" alt="Prévia da página ' + p + '" draggable="false">'
        : '<i style="width:70%"></i><i></i><i style="width:55%"></i>') + '<span class="num">' + p + '</span></div>';
      if (p < total) {
        fios += '<button type="button" class="dc-ferr-corte' + (set[p] ? ' on' : '') + '" data-a="ferr-corte" data-v="' + p + '" aria-pressed="' + (set[p] ? 'true' : 'false') + '" aria-label="Cortar depois da página ' + p + '"><span></span></button>';
      }
      fios += '</div>';
    }
    var resumo = grupos.length > 1
      ? 'Vai gerar ' + grupos.length + ' arquivos: ' + grupos.map(textoGrupo).join(', ') + '.'
      : 'Nenhum corte ainda: toque entre as páginas para dividir.';
    return '<div class="dc-ferr-sec"><p class="rot" style="margin-bottom:8px">Toque entre as páginas para cortar</p>' +
      '<div class="dc-ferr-paginas">' + fios + '</div>' +
      '<p class="sub" style="margin-top:10px" aria-live="polite">' + esc(resumo) + '</p></div>';
  }

  function ferrComprimir(ui) {
    if (!(ui.arquivos || []).length) return '';
    var antes = ui.antes ? Pdf.formatarMB(ui.antes) : '-';
    var depois = ui.calculando ? 'Calculando' : (ui.depois ? Pdf.formatarMB(ui.depois) : '-');
    var menor = !ui.calculando && ui.depois && ui.antes && ui.depois < ui.antes;
    var nivel = ui.nivel == null ? 1 : ui.nivel;
    var chips = NIVEIS_NOMES.map(function (n, i) {
      return '<button type="button" class="chip' + (i === nivel ? ' on' : '') + '" data-a="ferr-nivel" data-v="' + i + '" aria-pressed="' + (i === nivel ? 'true' : 'false') + '">' + n + '</button>';
    }).join('');
    var nota = '';
    if (!ui.calculando && ui.depois != null) {
      if (!ui.paginasImagem) nota = 'Este PDF só tem páginas com texto, que não são recomprimidas. Vamos baixar o original.';
      else if (ui.depois >= ui.antes) nota = 'Não deu para reduzir sem perder leitura. Vamos baixar o original.';
      else if (ui.paginasTexto) nota = 'Páginas com texto continuam como estão: só as páginas de imagem ficam menores.';
    }
    return '<div class="dc-ferr-sec dc-ferr-comp">' +
      '<div><p class="rot">Antes</p><p class="num dc-ferr-mb">' + antes + '</p></div>' +
      '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>' +
      '<div><p class="rot">Depois</p><p class="num dc-ferr-mb' + (menor ? ' ok' : '') + '" aria-live="polite">' + depois + '</p></div>' +
      '<div class="dc-ferr-niveis"><p class="rot" style="margin-bottom:8px">Qualidade</p><div class="chips">' + chips + '</div></div>' +
      (nota ? '<p class="sub dc-ferr-nota" style="flex-basis:100%">' + esc(nota) + '</p>' : '') +
    '</div>';
  }

  function ferrConverter() {
    return '<div class="dc-ferr-sec"><div class="aviso">' + ico('alerta', 36) +
      '<div><b>O layout pode ficar mais simples</b><span>O conteúdo é mantido, mas a formatação pode mudar. Se a aparência importar, salve como PDF no programa de origem.</span></div></div></div>';
  }

  function telaFerramentas(ui) {
    ui = ui || {};
    var atual = ui.ferramenta || 'juntar';
    var def = FERRAMENTAS.filter(function (f) { return f[0] === atual; })[0] || FERRAMENTAS[0];
    var tiles = FERRAMENTAS.map(function (f) {
      var on = f[0] === atual;
      return '<button type="button" class="tile' + (on ? ' on' : '') + '" data-a="ferr-pick" data-v="' + f[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        ico(f[0], 48) + '<span class="tile-t">' + f[1] + '</span></button>';
    }).join('');
    var multi = atual === 'juntar';
    var aceita = atual === 'dividir' || atual === 'comprimir' ? '.pdf,application/pdf' : '.pdf,image/*,.docx,.xlsx,.pptx,.doc,.xls,.ppt';
    var arqs = ui.arquivos || [];
    var pronto = arqs.length > 0 && arqs.every(function (a) { return a.estado === 'ok'; }) && !ui.ocupado;
    if (atual === 'dividir') pronto = pronto && (ui.cortes || []).length > 0 && Ferr.gruposDeCorte(ui.total || 0, ui.cortes).length > 1;
    if (atual === 'comprimir') pronto = pronto && !ui.calculando;
    var avisos = (ui.avisos || []).map(function (a, i) {
      return '<div class="aviso aviso-e" role="alert">' + ico('alerta', 36) + '<div><b>' + esc(a.titulo) + '</b><span>' + esc(a.texto) + '</span></div>' +
        '<button type="button" class="gho" data-a="ferr-aviso" data-i="' + i + '">Entendi</button></div>';
    }).join('');
    var ok = ui.sucesso ? '<div class="aviso dc-ferr-ok" role="status">' + ico('escudo', 36) + '<div><b>' + esc(ui.sucesso) + '</b><span>Os arquivos já foram descartados desta tela.</span></div></div>' : '';
    var corpo = atual === 'juntar' ? ferrLista(ui)
      : atual === 'dividir' ? ferrLista(ui) + ferrDividir(ui)
      : atual === 'comprimir' ? ferrLista(ui) + ferrComprimir(ui)
      : ferrLista(ui) + ferrConverter();

    return '<section class="dc-tela dc-fundo-cel dc-ferr"><div class="dc-corpo dc-pag">' +
      '<p class="olho">Ferramentas de PDF</p>' +
      '<h1 class="h1" id="dc-titulo" tabindex="-1" style="margin-top:8px">O que você precisa fazer?</h1>' +
      '<div class="grade g4 dc-ferr-tiles" style="margin-top:20px">' + tiles + '</div>' +
      '<section class="card" style="margin-top:16px" aria-label="' + esc(def[1]) + '">' +
        '<button type="button" class="drop" data-a="ferr-anexar" id="dc-drop" style="justify-content:center">' + ico('anexar', 48) +
          '<span><span class="tile-t">' + esc(def[2]) + '</span><span class="tile-d">' + esc(def[3]) + '</span></span></button>' +
        '<input type="file" id="dc-ferr-arquivo" ' + (multi ? 'multiple ' : '') + 'accept="' + aceita + '" hidden>' +
        '<div class="dc-ferr-msgs" aria-live="polite">' + avisos + ok + '</div>' +
        corpo +
        '<div class="dc-ferr-pe">' +
          '<div class="dc-ferr-priv">' + ico('cadeado', 28) + '<span class="mini">Os arquivos não saem do seu aparelho.</span></div>' +
          '<button type="button" class="pri" data-a="ferr-ir"' + (pronto ? '' : ' disabled') + '>' + (ui.ocupado ? 'Preparando...' : def[4]) + '</button>' +
        '</div>' +
      '</section>' +
    '</div></section>';
  }

  // ---------- telas ainda sem conteudo ----------

  function telaEmBreve(tela) {
    var titulo = TITULOS_EM_BREVE[tela] || 'Documentação do Cliente';
    return '<section class="dc-tela dc-fundo-cel"><div class="dc-corpo dc-pag">' +
      '<div class="dc-nota" style="text-align:center">' + ico('pasta', 96, ' class="dc-ph-img"') +
      '<h1 class="h2" id="dc-titulo" tabindex="-1" style="margin-top:12px">' + esc(titulo) + '</h1>' +
      '<p class="sub" style="margin-top:6px">Esta etapa chega nas próximas atualizações.</p></div>' +
    '</div>' +
    '<div class="dc-pe"><button type="button" class="sec larga" data-a="voltar">Voltar</button></div></section>';
  }

  // tela para onde o botao Voltar leva; no desktop tabela e compradores sao a mesma tela
  var SEQUENCIA = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar'];
  function telaAnterior(tela, desktop) {
    if (tela === 'ferramentas') return 'inicio';
    if (desktop && (tela === 'tabela' || tela === 'compradores')) return 'inicio';
    if (desktop && tela === 'documentos') return 'compradores';
    var i = SEQUENCIA.indexOf(tela);
    return i <= 0 ? 'inicio' : SEQUENCIA[i - 1];
  }

  var API = {
    PASSOS: PASSOS,
    telaAnterior: telaAnterior,
    esc: esc,
    telaInicio: telaInicio,
    telaTabela: telaTabela,
    telaCompradores: telaCompradores,
    telaConfigurar: telaConfigurar,
    cartaoPedido: cartaoPedido,
    telaDocumentos: telaDocumentos,
    conferir: conferir,
    telaResumo: telaResumo,
    telaBaixar: telaBaixar,
    origemCampo: origemCampo,
    pastaEmAndamento: pastaEmAndamento,
    decidirRetomada: decidirRetomada,
    avisosDaLeitura: avisosDaLeitura, avisoRepetido: avisoRepetido, mensagemErro: mensagemErro,
    textoLendo: textoLendo,
    telaFerramentas: telaFerramentas,
    telaEmBreve: telaEmBreve
  };

  if (noNode) module.exports = API;
  else raiz.DocUi = API;
})(this);
