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

  var PASTA_ICONES = 'assets/img/icones-3d/';

  // ordem das telas e passo de cada uma no celular (5 passos)
  var PASSOS = { tabela: 1, compradores: 2, documentos: 3, resumo: 4, baixar: 5 };

  var TITULOS_EM_BREVE = {
    documentos: 'Documentos do cliente',
    resumo: 'Resumo da pasta',
    baixar: 'Baixar a pasta',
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

  function telaInicio() {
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

  function tilesPerfil(c, i, pequeno) {
    return Regras.PERFIS.map(function (p) {
      var on = p.id === c.perfil;
      var cls = 'tile' + (pequeno ? '' : ' tile-v') + (on ? ' on' : '');
      return '<button type="button" class="' + cls + '" data-a="perfil" data-i="' + i + '" data-v="' + esc(p.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        ico(p.icone, 36) + '<span class="tile-t">' + esc(p.titulo) + '</span></button>';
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
    telaEmBreve: telaEmBreve
  };

  if (noNode) module.exports = API;
  else raiz.DocUi = API;
})(this);
