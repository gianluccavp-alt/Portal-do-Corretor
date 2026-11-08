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

  var PASTA_ICONES = 'assets/img/icones-3d/';

  // ordem das telas e passo de cada uma no celular (5 passos)
  var PASSOS = { tabela: 1, compradores: 2, documentos: 3, resumo: 4, baixar: 5 };

  var TITULOS_EM_BREVE = {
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
      var base = maiuscula(Leitura.rotuloOrigem(l.tipo));
      return l.nomeLido ? base + ' de ' + l.nomeLido : base;
    }
    return d.nome;
  }

  function linhaItem(g, it) {
    var docs = it.documentos, st = it.status.estado;
    var d = st === 'falta' ? it.item.detalhe : (it.status.motivo || descricaoDocs(docs));
    var corpo = ico(it.item.icone, 40) +
      '<div class="item-c"><span class="item-t">' + esc(it.item.titulo) + '</span><span class="item-d">' + esc(d) + '</span></div>' + tag(st);
    if (!docs.length) return '<div class="item">' + corpo + '</div>';
    return '<button type="button" class="item" data-a="abrir" data-d="' + esc(docs[0].id) + '">' + corpo + '</button>';
  }

  function secaoGrupo(estado, g, doisCompradores) {
    var conta = g.itens.filter(function (i) { return i.status.estado === 'conferido'; }).length;
    var nome = g.grupo === 'pessoais' ? 'Documentos pessoais' : 'Documentos financeiros';
    return '<div>' +
      '<div class="grupo-t"><h3 class="h3">' + nome + '</h3><span class="mini num">' + conta + ' de ' + g.itens.length + '</span></div>' +
      g.itens.map(function (i) { return linhaItem(g, i); }).join('') +
    '</div>';
  }

  function blocosChecklist(estado, hojeISO) {
    var grupos = Pasta.checklist(estado, hojeISO);
    var dois = estado.compradores.length > 1;
    var out = '';
    estado.compradores.forEach(function (c, i) {
      var meus = grupos.filter(function (g) { return g.comprador === i; });
      var nome = nomeComprador(estado, i);
      out += '<section class="dc-comp"><h2 class="h2 dc-comp-t">' + (dois ? 'Comprador ' + (i + 1) : 'Documentos do cliente') +
        (nome ? ' <span>· ' + esc(nome) + '</span>' : '') + '</h2>' +
        '<div class="grade g2 dc-grupos">' + meus.map(function (g) { return secaoGrupo(estado, g, dois); }).join('') + '</div></section>';
    });
    return out;
  }

  function avisoQualidade(a, i) {
    var titulo = String(a.titulo || ''), nome = String(a.nome || '');
    var texto = titulo.indexOf(nome) >= 0 || !nome ? a.texto : nome + ': ' + a.texto;
    return '<div class="aviso' + (a.erro ? ' aviso-e' : '') + ' entra">' + ico('alerta', 40) +
      '<div style="flex:1 1 auto;min-width:0"><b>' + esc(titulo) + '</b><span>' + esc(texto) + '</span></div>' +
      '<button type="button" class="gho" style="flex:none" data-a="usar-assim" data-i="' + i + '">' + (a.erro ? 'Entendi' : 'Usar assim') + '</button></div>';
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
      '<span class="item-d">' + esc(d) + '. Pode continuar usando a tela.</span></div>' + t + '</div>';
  }

  function itensAClassificar(estado) {
    return Pasta.aClassificar(estado).map(function (d) {
      return '<button type="button" class="item" data-a="abrir" data-d="' + esc(d.id) + '">' + ico('documento', 40) +
        '<div class="item-c"><span class="item-t">A classificar</span><span class="item-d">' + esc(d.nome) + ': toque para dizer o que é.</span></div>' +
        '<span class="tag t-duv">Escolher</span></button>';
    }).join('');
  }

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

    var anel = '<div class="anel-p" style="background:conic-gradient(#E4032B ' + pr.pct + '%,#F0F2F3 0)"><span>' + pr.pct + '%</span></div>';

    var fila = avisos.map(avisoQualidade).join('') + itemLendo(estado, o.lendo) + itensAClassificar(estado);

    return '<section class="dc-tela dc-fundo-cel dc-docs">' +
      '<div class="dc-corpo dc-pag">' +
        '<div class="v-desk-b"><p class="olho">' + esc(ctx) + '</p>' +
        '<h1 class="h1" id="dc-titulo" tabindex="-1" style="margin-top:8px">Pasta do cliente</h1></div>' +
        '<div class="dc-docs-cab v-cel-b">' + anel +
          '<div style="min-width:0"><h1 class="h2" id="dc-titulo-cel" style="font-size:22px">' + esc(titulo) + '</h1>' +
          '<p class="mini" style="margin-top:2px">' + esc(ctx) + '</p></div></div>' +
        '<div class="colunas dc-docs-col">' +
          '<div class="col-pri">' +
            '<button type="button" class="drop" data-a="anexar" id="dc-drop">' + ico('anexar', 48, ' class="dc-drop-ico"') +
              '<span><span class="tile-t dc-drop-t">Anexar documentos</span>' +
              '<span class="tile-d">Foto, PDF, Word ou Excel. Pode mandar vários de uma vez: a ferramenta separa.</span></span></button>' +
            '<input type="file" id="dc-arquivo" multiple accept="' + ACEITA + '" hidden>' +
            (provisorio ? '<p class="mini dc-prov">Regra do Associativo em validação. Esta lista ainda é uma proposta.</p>' : '') +
            (fila ? '<div class="dc-fila" aria-live="polite">' + fila + '</div>' : '<div class="dc-fila" aria-live="polite"></div>') +
            blocosChecklist(estado, hojeISO) +
            '<details class="dc-gerais"><summary>Avisos gerais da documentação</summary><ul>' +
              Regras.AVISOS_GERAIS.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></details>' +
          '</div>' +
          '<aside class="col-lat dc-docs-lat" aria-label="Andamento da pasta">' +
            '<div class="card v-desk-b"><div style="display:flex;align-items:center;gap:14px">' + anel +
              '<div><h2 class="h2" style="font-size:22px">' + esc(titulo) + '</h2><p class="mini">' + faltam + (faltam === 1 ? ' item pendente' : ' itens pendentes') + '</p></div></div>' +
              '<button type="button" class="pri larga" data-a="avancar" style="margin-top:16px">Revisar resumo</button>' +
              '<button type="button" class="gho larga" data-a="baixar" style="margin-top:4px">Baixar parcial para continuar depois</button></div>' +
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
    'resid', 'decl_resid', 'holerite', 'prolabore', 'extrato', 'fgts', 'ir', 'contrato_social', 'simples'];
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
      titulo = 'Não consegui identificar este documento';
      sub = 'Escolha o tipo abaixo' + (estado.compradores.length > 1 ? ' e de quem é.' : '.');
    } else {
      var art = FEMININOS[tipo] ? 'uma ' : 'um ';
      titulo = doc.confirmado ? rotulo(tipo) : 'Parece ' + art + Leitura.rotuloOrigem(tipo);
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

    var irmaos = estado.documentos.filter(function (d) { return d.id !== doc.id && !d.processando && doc.itemId != null && d.itemId === doc.itemId; });
    var outros = irmaos.length ? '<div><p class="rot" style="margin-bottom:8px">Outros arquivos deste item</p><div class="chips">' +
      irmaos.map(function (d) { return '<button type="button" class="chip" data-a="abrir" data-d="' + esc(d.id) + '">' + esc(d.nome) + '</button>'; }).join('') + '</div></div>' : '';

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
          dono + campoData + outros +
          (ui.info ? '<p class="mini dc-info" role="status">' + esc(ui.info) + '</p>' : '') +
          (ui.erro ? '<p class="dc-erro" role="alert">' + esc(ui.erro) + '</p>' : '') +
          '<div class="dc-modal-pe">' +
            '<button type="button" class="pri" data-a="confirmar" style="flex:1 1 200px">Confirmar</button>' +
            '<button type="button" class="sec" data-a="remover-doc">Remover da pasta</button></div>' +
        '</div>' +
      '</div></div>';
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
    mensagemErro: mensagemErro,
    telaEmBreve: telaEmBreve
  };

  if (noNode) module.exports = API;
  else raiz.DocUi = API;
})(this);
