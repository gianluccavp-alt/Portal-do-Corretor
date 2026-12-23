/* ============================================================
   DOCUMENTACAO DO CLIENTE - aplicacao (so navegador)
   ------------------------------------------------------------
   Guarda o estado em memoria, escolhe a tela e encaixa o HTML do
   DocUi no <main> com FinanciamentoUI.morph. Nada e salvo: ao
   fechar a pagina, tudo se perde de proposito.
   ============================================================ */
(function (raiz) {
  'use strict';

  var Pasta = raiz.DocPasta;
  var Ui = raiz.DocUi;
  var Fin = raiz.FinanciamentoUI;
  var Morph = Fin.morph;
  var Arquivos = raiz.DocArquivos;
  var Regras = raiz.DocRegras;
  var Pdf = raiz.DocPdf;
  var Nav = raiz.DocNavegador;
  var Ferr = raiz.DocFerramentas;

  var TELAS = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar', 'ferramentas'];
  var SEQUENCIA = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar'];
  var MQ_DESK = '(min-width: 900px)';

  var COMPRADOR_PADRAO = { perfil: 'assal', civil: 'solt', fgts: false, informal: false };

  function configPadrao() {
    return { modalidade: 'direta', compradores: [clonar(COMPRADOR_PADRAO)] };
  }

  var App = {
    estado: { tela: 'inicio', pasta: Pasta.novaPasta(configPadrao()), baixado: false, assinatura: null },
    arquivos: {}, // id do arquivo -> bytes originais, so em memoria
    impressoes: {}, // resumo do conteudo de cada documento, so na memoria
    avisos: [],   // qualidade e erros por arquivo, ate o corretor dispensar
    lendo: null,  // {feitos, total} do lote em leitura
    conferindo: null, // {docId, pagina, previaUrl, previaErro, erro, data, info}
    gerando: false,   // PDF sendo montado
    gerado: null,     // {bytes, excedeu} pronto, a espera do toque que baixa
    erroBaixar: null,
    avisoInicio: null,
    respostas: {},    // respostas pela metade as perguntas da lista: docId -> {de, ate, data, erro}
    mostrouSucesso: false // so logo apos um download; nao e o mesmo que "sem trabalho a perder"
  };

  var fila = Arquivos.criarFila();
  var seqDoc = 0, seqArq = 0, emFila = 0, tokenPrevia = 0;
  var geracaoPasta = 0;      // muda quando a pasta inteira e trocada; leitura de geracao antiga e descartada
  var aguardandoLote = 0;    // arquivos de um lote que ainda nao entraram na pasta
  var cadeiaSenha = Promise.resolve();
  var cadeiaRetomada = Promise.resolve();
  var abridor = null;
  var destinoAnexo = null;   // item em que o proximo arquivo escolhido entra; null = varios soltos

  var elMain, elPasso, elBarra, elConf;

  function desktop() { return !!(raiz.matchMedia && raiz.matchMedia(MQ_DESK).matches); }

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }

  function telaValida(t) { return TELAS.indexOf(t) >= 0; }

  // no desktop, tabela e compradores viram uma unica tela de configuracao
  function conteudo(tela) {
    var p = App.estado.pasta;
    if (tela === 'inicio') return Ui.telaInicio({ aviso: App.avisoInicio });
    if (tela === 'tabela' || tela === 'compradores') {
      if (desktop()) return Ui.telaConfigurar(p);
      return tela === 'tabela' ? Ui.telaTabela(p) : Ui.telaCompradores(p);
    }
    if (tela === 'documentos') return Ui.telaDocumentos(p, opcoesDocumentos());
    if (tela === 'resumo') return Ui.telaResumo(p);
    if (tela === 'baixar') return Ui.telaBaixar(p, opcoesBaixar());
    if (tela === 'ferramentas') return Ui.telaFerramentas(uiFerr());
    return Ui.telaEmBreve(tela);
  }

  function hoje() {
    var d = new Date();
    var m = d.getMonth() + 1, dia = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dia < 10 ? '0' : '') + dia;
  }

  function opcoesDocumentos() {
    return {
      hojeISO: hoje(), avisos: App.avisos, lendo: App.lendo, respostas: App.respostas,
      tamanhoBytes: Pdf.estimarBytes(App.estado.pasta, App.arquivos)
    };
  }

  function assinar() { return JSON.stringify(App.estado.pasta); }

  // o PDF baixado ainda reflete a pasta atual
  function jaBaixado() { return !!App.estado.baixado && App.estado.assinatura === assinar(); }

  function opcoesBaixar() {
    return {
      hojeISO: hoje(),
      tamanhoBytes: App.gerado ? App.gerado.bytes.length : Pdf.estimarBytes(App.estado.pasta, App.arquivos),
      excedeu: !!(App.gerado && App.gerado.excedeu),
      gerando: App.gerando, erro: App.erroBaixar, baixado: !!App.mostrouSucesso && jaBaixado(), lendo: qtdLendo()
    };
  }

  function progresso(tela) {
    if (desktop()) {
      var d = { tabela: 25, compradores: 25, documentos: 50, resumo: 75, baixar: 100 };
      return { pct: d[tela] || 0, txt: '' };
    }
    var n = Ui.PASSOS[tela] || 0;
    return { pct: n * 20, txt: n ? 'Passo ' + n + ' de 5' : '' };
  }

  function atualizarTopo() {
    var tela = App.estado.tela;
    var pr = progresso(tela);
    document.body.setAttribute('data-tela', tela);
    if (elPasso) elPasso.textContent = pr.txt || 'Ferramentas de PDF';
    if (elBarra) elBarra.style.width = pr.pct + '%';
  }

  // a abertura tem um h1 para o celular e outro para o desktop; so o que esta visivel recebe o foco
  function tituloVisivel() {
    var lista = elMain.querySelectorAll('#dc-titulo, h1');
    for (var i = 0; i < lista.length; i++) { if (lista[i].getClientRects().length) return lista[i]; }
    return null;
  }

  function render(opcoes) {
    var tela = App.estado.tela;
    App.avisos = App.avisos.filter(function (a) { return !a.doc || existeDoc(a.doc); }); // o aviso sai junto com o documento
    Morph(elMain, conteudo(tela), { suave: !!(opcoes && opcoes.suave) });
    if (tela === 'documentos') acertarRespostas();
    renderConferir();
    atualizarTopo();
    if (opcoes && opcoes.foco) {
      raiz.scrollTo(0, 0);
      var h = tituloVisivel();
      if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
  }

  // o morph reaproveita os campos: sem isto, a escolha feita para um documento apareceria no seguinte
  function acertarRespostas() {
    Array.prototype.forEach.call(elMain.querySelectorAll('[data-a="informar"]'), function (el) {
      var r = App.respostas[el.getAttribute('data-d')] || {}, v = r[el.getAttribute('data-campo')] || '';
      if (el.value !== v && !(el.tagName === 'INPUT' && el === document.activeElement)) el.value = v;
    });
  }

  function focarItem(itemId) {
    var linhas = elMain.querySelectorAll('[data-linha]');
    for (var i = 0; i < linhas.length; i++) {
      if (linhas[i].getAttribute('data-linha') !== itemId) continue;
      var b = linhas[i].querySelector('button');
      if (b) b.focus({ preventScroll: true });
      return !!b;
    }
    return false;
  }

  function ir(tela) {
    if (!telaValida(tela)) return;
    if (App.conferindo) fecharConferir(true);
    if (App.gerando) return;
    if (App.estado.tela === 'ferramentas' && tela !== 'ferramentas') limparFerr();
    App.gerado = null; App.erroBaixar = null; App.avisoInicio = null; App.mostrouSucesso = false;
    App.estado.tela = tela;
    render({ foco: true, suave: true });
  }

  function anterior(tela) { return Ui.telaAnterior(tela, desktop()); }

  function proxima(tela) {
    var i = SEQUENCIA.indexOf(tela);
    if (desktop() && (tela === 'tabela' || tela === 'compradores')) return 'documentos';
    return i >= 0 && i < SEQUENCIA.length - 1 ? SEQUENCIA[i + 1] : tela;
  }

  // todo ajuste de configuracao passa por DocPasta.reconfigurar, que preserva documentos
  function mudarConfig(fn) {
    var cfg = clonar(App.estado.pasta.config);
    fn(cfg);
    App.estado.pasta = Pasta.redistribuir(Pasta.reconfigurar(App.estado.pasta, cfg), hoje());
    render();
  }

  function indice(el) { return parseInt(el.getAttribute('data-i'), 10) || 0; }


  // ---------- anexos: fila de leitura, erros e senha ----------

  var pulados = {}; // documentos que o corretor mandou guardar sem ler

  function deps(id) {
    return {
      pulado: function () { return !!pulados[id]; },
      normalizarImagem: Nav.normalizarImagem, abrirPdf: Nav.abrirPdf, converter: Nav.converter,
      ocr: Nav.ocr, prepararOcr: Nav.prepararOcr, cancelarOcr: Nav.cancelarOcr,
      registrarArquivo: function (bytes) { var id = 'a' + (++seqArq); App.arquivos[id] = bytes; return id; }
    };
  }

  function idsEmUso() {
    var uso = {};
    App.estado.pasta.documentos.forEach(function (d) { d.paginas.forEach(function (p) { uso[p.arquivo] = 1; }); });
    return uso;
  }

  // so quando nada esta sendo lido: arquivos registrados pela leitura em andamento ainda nao constam nas paginas
  function limparArquivos() {
    if (emFila > 0) return;
    var uso = idsEmUso();
    Object.keys(App.arquivos).forEach(function (id) { if (!uso[id]) delete App.arquivos[id]; });
  }

  function docPorId(id) {
    return App.estado.pasta.documentos.filter(function (d) { return d.id === id; })[0] || null;
  }

  function existeDoc(id) { return !!docPorId(id); }

  function documentosLendo() {
    return App.estado.pasta.documentos.filter(function (d) { return d.processando; });
  }

  function qtdLendo() { return aguardandoLote + documentosLendo().length; }

  // a pasta inteira vai ser trocada: o que ainda esta na fila nao pode cair na pasta nova
  function novaGeracao() {
    geracaoPasta++;
    documentosLendo().forEach(function (d) { fila.cancelar(d.id); pulados[d.id] = 1; });
    Nav.cancelarOcr(); // o leitor nao fica preso ao arquivo da pasta antiga
  }

  function erroDoArquivo(nome, codigo) {
    var m = Ui.mensagemErro(codigo, nome);
    App.avisos.push({ nome: nome, titulo: m.titulo, texto: m.texto, erro: true });
  }

  function pedirSenha(file, errou) {
    return new Promise(function (resolve) {
      var digitada = '';
      Fin.miniPopup({
        titulo: errou ? 'Senha incorreta' : 'Arquivo com senha',
        desc: Ui.esc(file.name) + (errou ? ': essa senha não abriu o arquivo. Tente de novo.' : ' está protegido. Digite a senha para abrir.'),
        corpo: '<label class="fz-lab" for="dc-senha">Senha do arquivo</label><div class="fz-input"><input id="dc-senha" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></div>',
        confirmar: 'Abrir',
        aoConfirmar: function (raizPopup) {
          digitada = raizPopup.querySelector('#dc-senha').value;
          if (!digitada) return 'Digite a senha para abrir o arquivo.';
        }
      });
      var veu = document.body.lastElementChild;
      var obs = new MutationObserver(function () {
        if (document.body.contains(veu)) return;
        obs.disconnect();
        resolve(digitada);
      });
      obs.observe(document.body, { childList: true });
    });
  }

  function aposSenha(file, errou, geracao, itemId, tiposDoItem) {
    cadeiaSenha = cadeiaSenha.then(function () { return pedirSenha(file, errou); }).then(function (senha) {
      if (geracao !== geracaoPasta) return;
      if (senha) entrar(file, senha, itemId, tiposDoItem);
      else { erroDoArquivo(file.name, 'senha'); render(); }
    });
  }

  function concluir(id, file, r, comSenha, geracao) {
    emFila = Math.max(0, emFila - 1);
    // a pasta foi trocada enquanto este arquivo era lido: o resultado nao pertence a pasta atual
    if (geracao !== geracaoPasta) { limparArquivos(); return; }
    if (App.lendo) App.lendo.feitos++;
    if (!documentosLendo().some(function (d) { return d.id !== id; })) App.lendo = null;
    var nome = file.name;
    if (!existeDoc(id)) { limparArquivos(); render(); return; }
    var lendoDoc = docPorId(id), itemId = lendoDoc.lugar === 'item' ? lendoDoc.itemId : null;
    var pasta = Pasta.remover(App.estado.pasta, id);

    if (r.erro) {
      App.estado.pasta = pasta;
      if (r.erro === 'senha') aposSenha(file, comSenha, geracao, itemId, Pasta.tiposDoItem(App.estado.pasta, itemId));
      else erroDoArquivo(nome, r.erro);
      limparArquivos(); render(); return;
    }
    if (Pasta.totalPaginas(pasta) + r.paginas.length > Arquivos.LIMITES.paginasPorPasta) {
      App.estado.pasta = pasta;
      erroDoArquivo(nome, 'paginas');
      limparArquivos(); render(); return;
    }
    App.estado.pasta = Pasta.concluirLeitura(App.estado.pasta, id, { paginas: r.paginas, qualidade: r.qualidade.problemas, leitura: r.leitura }, hoje());
    if (r.qualidade.mensagem) {
      App.avisos.push({ nome: nome, titulo: r.qualidade.mensagem.titulo, texto: r.qualidade.mensagem.texto, doc: id });
    }
    App.avisos = App.avisos.concat(Ui.avisosDaLeitura(r, nome).map(function (a) { a.doc = id; return a; }));
    if (r.impressao) {
      if (App.estado.pasta.documentos.some(function (d) { return d.id !== id && App.impressoes[d.id] === r.impressao; })) App.avisos.push(Ui.avisoRepetido(nome, id));
      App.impressoes[id] = r.impressao;
    }
    limparArquivos(); render();
  }

  // cada arquivo entra na fila na hora; a tela segue utilizavel enquanto o OCR roda
  function entrar(file, senha, itemId, tiposDoItem) {
    var id = 'd' + (++seqDoc), geracao = geracaoPasta;
    App.estado.pasta = Pasta.adicionarDocumento(App.estado.pasta, { id: id, nome: file.name, paginas: [], qualidade: [], itemId: itemId, tiposDoItem: tiposDoItem });
    App.estado.baixado = false;
    emFila++;
    App.lendo = App.lendo || { feitos: 0, total: 0 };
    App.lendo.total++;
    render();
    fila.adicionar(id, function () {
      return file.arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf), marca = Arquivos.impressao(bytes); // antes de processar: o leitor de PDF pode ficar com os bytes
        return Arquivos.processar({ nome: file.name, bytes: bytes, senha: senha }, deps(id), hoje()).then(function (r) { r.impressao = marca; return r; });
      });
    }).then(function (r) { concluir(id, file, r, !!senha, geracao); }, function () {
      concluir(id, file, { paginas: [], leitura: { tipo: null, confianca: 0, campos: {} }, qualidade: { problemas: [], mensagem: null }, erro: 'corrompido' }, !!senha, geracao);
    });
  }

  // ---------- retomada: PDF baixado por esta ferramenta ----------

  // so aceita o que parece uma pasta; o conteudo vem de um arquivo, entao nada e confiado
  function estadoValido(e) {
    return !!e && !!e.config && Array.isArray(e.config.compradores) && Array.isArray(e.compradores) &&
      e.compradores.length === e.config.compradores.length && e.config.compradores.length > 0 &&
      Array.isArray(e.documentos) && !!e.venda && typeof e.venda === 'object';
  }

  function tentarRestaurar(file) {
    if (!Arquivos.ehPdf(file)) return Promise.resolve(null);
    return file.arrayBuffer().then(function (buf) {
      return Pdf.restaurar(raiz.PDFLib, new Uint8Array(buf));
    }).then(function (r) { return r && estadoValido(r.estado) ? r : null; }, function () { return null; });
  }

  function aplicarRestauro(r) {
    novaGeracao();
    App.estado.pasta = r.estado;
    Object.keys(r.arquivos || {}).forEach(function (k) { App.arquivos[k] = r.arquivos[k]; });
    // ids novos nunca colidem com os da pasta restaurada
    r.estado.documentos.forEach(function (d) {
      var m = /^d(\d+)$/.exec(String(d.id));
      if (m && +m[1] > seqDoc) seqDoc = +m[1];
    });
    App.avisos = []; App.impressoes = {}; App.lendo = null; App.respostas = {};
    App.estado.baixado = true;
    App.estado.assinatura = assinar();
    App.mostrouSucesso = false;
    limparArquivos();
  }

  // devolve 'substituir' ou 'manter'; fechar o aviso, por qualquer caminho, mantem a pasta atual
  function perguntarSubstituir() {
    return new Promise(function (resolve) {
      var escolha = 'manter';
      Fin.miniPopup({
        titulo: 'Substituir a pasta atual?',
        desc: 'Este PDF é uma pasta salva. Se substituir, os documentos e dados que estão na tela agora serão trocados pelos dele.',
        corpo: '',
        confirmar: 'Substituir',
        extra: 'Manter a atual',
        aoExtra: function () { escolha = 'manter'; },
        aoConfirmar: function () { escolha = 'substituir'; }
      });
      var veu = document.body.lastElementChild;
      var obs = new MutationObserver(function () {
        if (document.body.contains(veu)) return;
        obs.disconnect();
        resolve(escolha);
      });
      obs.observe(document.body, { childList: true });
    });
  }

  // origem: 'documentos' (anexo) ou 'continuar' (botao do inicio)
  function tratarPdf(file, origem, itemId) {
    return tentarRestaurar(file).then(function (r) {
      var decisao = Ui.decidirRetomada(Ui.pastaEmAndamento(App.estado.pasta), !!r);
      if (decisao === 'documento-comum') {
        if (origem === 'continuar') {
          App.avisoInicio = 'Este PDF não tem os dados de uma pasta salva. Anexe-o dentro de uma pasta.';
          render();
        } else entrar(file, null, itemId);
        return;
      }
      var depois = decisao === 'restaurar' ? Promise.resolve('substituir') : perguntarSubstituir();
      return depois.then(function (c) {
        if (c === 'substituir') {
          aplicarRestauro(r);
          App.avisoInicio = null;
          if (App.estado.tela === 'documentos') render({ foco: true }); else ir('documentos');
        } else {
          // manter: o PDF entra como documento comum
          if (App.estado.tela !== 'documentos') ir('documentos');
          entrar(file, null, itemId);
        }
      });
    });
  }

  // o aviso de leitura e as sugestoes ficam no alto; quem soltou os arquivos embaixo precisa ve-los
  function mostrarFila() {
    var f = App.estado.tela === 'documentos' && elMain.querySelector('.dc-fila');
    if (f && f.firstChild && f.getBoundingClientRect().top < 0) f.scrollIntoView({ block: 'start' });
  }

  // com itemId, os arquivos entram direto naquele item; sem ele, a ferramenta sugere o lugar
  function anexar(lista, itemId) {
    var lote = Arquivos.separarLote(Array.prototype.slice.call(lista || []));
    var geracao = geracaoPasta;
    aguardandoLote += lote.pdfs.length + lote.outros.length;
    function saiu(n) {
      aguardandoLote = Math.max(0, aguardandoLote - n);
      if (App.estado.tela === 'baixar') render();
    }
    lote.pdfs.forEach(function (f) {
      cadeiaRetomada = cadeiaRetomada.then(function () {
        if (geracao !== geracaoPasta) return; // "Montar outra pasta" no meio do lote
        return tratarPdf(f, 'documentos', itemId).catch(function () { entrar(f, null, itemId); }).then(function () {
          geracao = geracaoPasta; // este PDF pode ter restaurado a pasta: o resto do lote segue nela
        });
      }).then(function () { saiu(1); });
    });
    cadeiaRetomada = cadeiaRetomada.then(function () {
      if (geracao === geracaoPasta) lote.outros.forEach(function (f) { entrar(f, null, itemId); });
      if (!itemId) mostrarFila();
      saiu(lote.outros.length);
    });
  }

  // no iOS o change so dispara em input que esta no documento; um unico input serve a todas as vezes
  var inpContinuar = null;

  function escolherPastaBaixada() {
    if (!inpContinuar) {
      inpContinuar = document.createElement('input');
      inpContinuar.type = 'file';
      inpContinuar.accept = '.pdf,application/pdf';
      inpContinuar.hidden = true;
      inpContinuar.id = 'dc-continuar';
      document.body.appendChild(inpContinuar);
      inpContinuar.addEventListener('change', function () {
        var f = inpContinuar.files && inpContinuar.files[0];
        inpContinuar.value = '';
        if (!f) return;
        cadeiaRetomada = cadeiaRetomada.then(function () { return tratarPdf(f, 'continuar'); }).catch(function () {
          App.avisoInicio = 'Este PDF não tem os dados de uma pasta salva. Anexe-o dentro de uma pasta.';
          render();
        });
      });
    }
    inpContinuar.click();
  }

  // ---------- baixar ----------

  // r.assinatura foi tirada antes de montar: edicoes feitas durante a montagem nao contam como baixadas
  function terminarDownload(r) {
    try {
      Nav.baixar(r.bytes, Pdf.nomeArquivo(App.estado.pasta));
    } catch (e) {
      App.erroBaixar = 'Não foi possível baixar o arquivo. Sua pasta continua aqui; tente de novo.';
      render(); return;
    }
    App.gerado = null; App.erroBaixar = null;
    App.estado.baixado = true;
    App.estado.assinatura = r.assinatura;
    App.mostrouSucesso = true;
    render({ foco: true });
  }

  function gerar() {
    if (App.gerando || qtdLendo() > 0) return;
    if (App.gerado) { terminarDownload(App.gerado); return; }
    var pasta = App.estado.pasta, assinatura = assinar();
    var entrada = { estado: pasta, arquivos: App.arquivos, hojeISO: hoje(), incluirMapa: Pasta.pendencias(pasta, hoje()).length > 0 };
    App.gerando = true; App.erroBaixar = null;
    render();
    Pdf.comprimirAteCaber(raiz.PDFLib, entrada, function (pagina, nivel) {
      return Nav.recomprimir(pagina, nivel, App.arquivos);
    }).then(function (r) {
      App.gerando = false;
      r.assinatura = assinatura;
      if (r.excedeu) { App.gerado = r; render(); return; }
      terminarDownload(r);
    }, function () {
      App.gerando = false;
      App.erroBaixar = 'Não foi possível gerar o PDF. Sua pasta continua aqui; tente de novo.';
      render();
    });
  }

  function novaPasta() {
    novaGeracao();
    App.estado = { tela: 'inicio', pasta: Pasta.novaPasta(configPadrao()), baixado: false, assinatura: null };
    App.arquivos = {}; App.avisos = []; App.impressoes = {}; App.lendo = null; App.respostas = {}; App.gerado = null; App.erroBaixar = null; App.avisoInicio = null; App.mostrouSucesso = false;
    render({ foco: true });
  }

  // digitar no resumo atualiza o estado sem redesenhar a tela
  function aoDigitarResumo(ev) {
    var el = ev.target, r = el && el.getAttribute && el.getAttribute('data-r');
    if (!r) return;
    var campo = el.getAttribute('data-campo');
    if (r === 'venda') App.estado.pasta = Pasta.editarVenda(App.estado.pasta, campo, el.value);
    else {
      var i = indice(el);
      App.estado.pasta = Pasta.editarCampo(App.estado.pasta, i, campo, el.value);
      var o = el.parentNode.querySelector('[data-origem]');
      if (o) o.innerHTML = Ui.origemCampo(App.estado.pasta, i, campo);
    }
  }

  // ---------- conferir documento ----------

  function docAtual() {
    return App.conferindo ? docPorId(App.conferindo.docId) : null;
  }

  function renderConferir() {
    if (!elConf) return;
    var doc = docAtual();
    if (!App.conferindo || !doc) {
      if (App.conferindo && !doc) { fecharConferir(false); return; }
      if (elConf.firstChild) Morph(elConf, '');
      return;
    }
    var c = App.conferindo;
    Morph(elConf, Ui.conferir(doc, App.estado.pasta, {
      pagina: c.pagina, previaUrl: c.previaUrl, previaErro: c.previaErro, erro: c.erro, data: c.data, info: c.info, de: c.de, ate: c.ate, hojeISO: hoje()
    }));
  }

  function soltarPrevia() {
    var c = App.conferindo;
    tokenPrevia++;
    if (c && c.previaUrl) { URL.revokeObjectURL(c.previaUrl); c.previaUrl = null; }
  }

  function carregarPrevia() {
    var c = App.conferindo, doc = docAtual();
    if (!c || !doc) return;
    soltarPrevia();
    c.previaErro = false;
    var pagina = doc.paginas[c.pagina];
    renderConferir();
    if (!pagina || !App.arquivos[pagina.arquivo]) return;
    var meu = tokenPrevia;
    Nav.previaPagina(pagina, App.arquivos[pagina.arquivo]).then(function (u) {
      if (meu !== tokenPrevia || !App.conferindo) { URL.revokeObjectURL(u); return; }
      App.conferindo.previaUrl = u;
      renderConferir();
    }, function () {
      if (meu !== tokenPrevia || !App.conferindo) return;
      App.conferindo.previaErro = true;
      renderConferir();
    });
  }

  function abrirConferir(docId, origem) {
    if (!App.conferindo) abridor = origem ? origem.getAttribute('data-d') : null;
    soltarPrevia();
    App.conferindo = { docId: docId, pagina: 0, previaUrl: null, previaErro: false, erro: null, data: null, info: null, de: null, ate: null };
    elMain.inert = true;
    document.getElementById('dc-top').inert = true;
    document.body.style.overflow = 'hidden';
    renderConferir();
    var t = elConf.querySelector('#dc-conf-t');
    if (t) t.focus({ preventScroll: true });
    carregarPrevia();
  }

  function fecharConferir(semFoco) {
    if (!App.conferindo) return;
    var visto = docAtual();
    soltarPrevia();
    Nav.liberarPrevia();
    App.conferindo = null;
    elMain.inert = false;
    document.getElementById('dc-top').inert = false;
    document.body.style.overflow = '';
    Morph(elConf, '');
    limparArquivos();
    if (semFoco) return;
    render();
    var volta = abridor ? elMain.querySelector('[data-a="abrir"][data-d="' + abridor + '"]') : null;
    if (!volta && visto && focarItem(visto.itemId)) return;
    var alvo = volta || tituloVisivel();
    if (alvo) alvo.focus({ preventScroll: true });
  }

  function itemAlvo(doc, compradores) {
    var tipo = doc.leitura ? doc.leitura.tipo : null;
    if (!compradores.length) return null;
    var chaveAtual = doc.itemId ? String(doc.itemId).split(':').slice(1).join(':') : '';
    var itens = Regras.listarItens(App.estado.pasta.config).filter(function (it) { return it.comprador === compradores[0]; });
    var alvo = null;
    // tipo ainda nao dito: troca so o comprador e continua no mesmo item
    if (!tipo) itens.forEach(function (it) { if (chaveAtual && it.chave === chaveAtual) alvo = it; });
    itens.forEach(function (it) { if (!alvo && chaveAtual && it.chave === chaveAtual && it.tipos.indexOf(tipo) >= 0) alvo = it; });
    itens.forEach(function (it) { if (!alvo && it.tipos.indexOf(tipo) >= 0) alvo = it; });
    return alvo ? alvo.id : null;
  }

  function dataParaISO(txt) {
    var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(String(txt || '').trim());
    if (!m) return null;
    var d = +m[1], mes = +m[2], a = +m[3];
    var dt = new Date(a, mes - 1, d);
    if (dt.getFullYear() !== a || dt.getMonth() !== mes - 1 || dt.getDate() !== d) return null;
    var iso = a + '-' + (mes < 10 ? '0' : '') + mes + '-' + (d < 10 ? '0' : '') + d;
    return iso > hoje() ? null : iso;
  }

  function alterar(fn) {
    fn();
    if (App.conferindo) { App.conferindo.erro = null; App.conferindo.info = null; }
    render();
  }

  function confirmarDoc() {
    var doc = docAtual(), c = App.conferindo;
    if (!doc) return;
    var tipo = doc.leitura ? doc.leitura.tipo : null;
    var campo = elConf.querySelector('#dc-data');
    var texto = campo ? campo.value.trim() : '';
    var extra = null;
    if (!tipo && doc.itemId != null) { c.erro = 'Escolha o tipo do documento antes de confirmar.'; renderConferir(); return; }
    if (doc.itemId != null && tipo === 'extrato' && !doc.leitura.competencias.length) { c.erro = 'Diga de que mês até que mês vai o extrato.'; renderConferir(); return; }
    if (tipo && App.estado.pasta.compradores.length > 1 && !doc.compradores.length) { c.erro = 'Escolha de quem é o documento.'; renderConferir(); return; }
    if (texto) {
      var iso = dataParaISO(texto);
      if (!iso) { c.data = texto; c.erro = 'Digite uma data que já passou, como 25/10/2026.'; renderConferir(); return; }
      extra = { dataEmissao: iso };
    } else if (Pasta.faltaData(App.estado.pasta, doc.id)) {
      c.erro = 'Digite a data de emissão do documento, como 25/10/2026.'; renderConferir(); return;
    }
    // confirmar com o tipo que esta na tela responde tambem ao aviso "isto parece outro documento"
    App.estado.pasta = Pasta.confirmar(Pasta.resolverDivergencia(App.estado.pasta, doc.id, 'manter', hoje()), doc.id, extra || {});
    fecharConferir(false);
  }

  function aoMudarConferir(ev) {
    var el = ev.target, doc = docAtual(), c = App.conferindo;
    if (!doc || !el) return;
    if (el.id === 'dc-de' || el.id === 'dc-ate') {
      c.de = elConf.querySelector('#dc-de').value; c.ate = elConf.querySelector('#dc-ate').value;
      if (el.id === 'dc-de' && c.de && !c.ate) c.ate = c.de; // o comum e um extrato por mes
      c.erro = c.de && c.ate && c.de > c.ate ? 'O mês final vem antes do inicial.' : null;
      if (c.de && c.ate && !c.erro) App.estado.pasta = Pasta.informar(App.estado.pasta, doc.id, { competencias: mesesEntre(c.de, c.ate) });
      render();
      return;
    }
    if (el.id !== 'dc-tipo') return;
    alterar(function () {
      App.estado.pasta = Pasta.definirTipo(App.estado.pasta, doc.id, el.value || null, hoje());
    });
  }

  function aoDigitarConferir(ev) {
    if (App.conferindo && ev.target && ev.target.id === 'dc-data') App.conferindo.data = ev.target.value;
  }

  var ACOES_CONF = {
    'fechar-conf': function () { fecharConferir(false); },
    'confirmar': confirmarDoc,
    'remover-doc': function () {
      var doc = docAtual();
      if (!doc) return;
      App.estado.pasta = Pasta.remover(App.estado.pasta, doc.id);
      fecharConferir(false);
    },
    'pag-ant': function () { if (App.conferindo.pagina > 0) { App.conferindo.pagina--; App.conferindo.info = null; carregarPrevia(); } },
    'pag-prox': function () {
      var doc = docAtual();
      if (doc && App.conferindo.pagina < doc.paginas.length - 1) { App.conferindo.pagina++; App.conferindo.info = null; carregarPrevia(); }
    },
    'girar': function () {
      var doc = docAtual();
      if (!doc) return;
      App.estado.pasta = Pasta.girarPagina(App.estado.pasta, doc.id, App.conferindo.pagina);
      App.conferindo.info = null;
      carregarPrevia();
    },
    'tirar': function () {
      var doc = docAtual();
      if (!doc) return;
      App.estado.pasta = Pasta.tirarPagina(App.estado.pasta, doc.id, App.conferindo.pagina);
      var depois = docAtual();
      if (!depois) { fecharConferir(false); return; }
      App.conferindo.pagina = Math.min(App.conferindo.pagina, depois.paginas.length - 1);
      App.conferindo.info = 'Página tirada da pasta.';
      render();
      carregarPrevia();
    },
    'dividir': function () {
      var doc = docAtual(), c = App.conferindo;
      if (!doc || c.pagina < 1) return;
      App.estado.pasta = Pasta.dividirDocumento(App.estado.pasta, doc.id, c.pagina, 'd' + (++seqDoc));
      c.pagina = Math.min(c.pagina, docAtual().paginas.length - 1);
      c.info = 'Dividido: as páginas seguintes foram para "A classificar".';
      render();
      carregarPrevia();
    },
    'dono': function (el) {
      var doc = docAtual();
      if (!doc) return;
      var v = el.getAttribute('data-v'), n = App.estado.pasta.compradores.length, cs = [];
      if (v === 'todos') { for (var i = 0; i < n; i++) cs.push(i); } else cs = [parseInt(v, 10) || 0];
      alterar(function () {
        App.estado.pasta = Pasta.redistribuir(Pasta.mover(App.estado.pasta, doc.id, { itemId: itemAlvo(doc, cs), compradores: cs }), hoje());
      });
    }
  };

  function aoClicarConferir(ev) {
    if (ev.target === ev.target.closest('.dc-modal-fundo') && ev.target.getAttribute('data-a') === 'fundo') { fecharConferir(false); return; }
    var el = ev.target.closest && ev.target.closest('[data-a]');
    if (!el || el.disabled || el.tagName === 'SELECT') return;
    var a = el.getAttribute('data-a');
    if (a === 'abrir') { abrirConferir(el.getAttribute('data-d'), null); return; }
    var f = ACOES_CONF[a];
    if (f) f(el);
  }

  function aoTeclar(ev) {
    if (!App.conferindo) return;
    if (ev.key === 'Escape') { ev.preventDefault(); fecharConferir(false); }
    else if (ev.key === 'Enter' && ev.target && ev.target.id === 'dc-data') { ev.preventDefault(); confirmarDoc(); }
  }

  // arrastar e soltar: fora da area o navegador abriria o arquivo no lugar da pagina
  function temArquivos(ev) {
    var t = ev.dataTransfer && ev.dataTransfer.types;
    return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0;
  }
  function aoArrastar(ev) {
    if (!temArquivos(ev)) return;
    ev.preventDefault();
    var drop = elMain.querySelector('#dc-drop');
    var linha = linhaSob(ev), sobre = ev.type === 'dragover';
    Array.prototype.forEach.call(elMain.querySelectorAll('.dc-linha.arrastando'), function (l) { if (l !== linha || !sobre) l.classList.remove('arrastando'); });
    if (linha && sobre) linha.classList.add('arrastando');
    if (drop && (App.estado.tela === 'documentos' || App.estado.tela === 'ferramentas')) drop.classList.toggle('arrastando', sobre && !linha);
  }
  function linhaSob(ev) {
    return App.estado.tela === 'documentos' && ev.target && ev.target.closest ? ev.target.closest('[data-linha]') : null;
  }
  function aoSoltar(ev) {
    if (!temArquivos(ev)) return;
    ev.preventDefault();
    var drop = elMain.querySelector('#dc-drop');
    if (drop) drop.classList.remove('arrastando');
    var linha = linhaSob(ev);
    if (linha) linha.classList.remove('arrastando');
    if (App.estado.tela === 'documentos' && !App.conferindo) anexar(ev.dataTransfer.files, linha ? linha.getAttribute('data-linha') : null);
    else if (App.estado.tela === 'ferramentas') ferrAnexar(ev.dataTransfer.files);
  }

  // ---------- ferramentas avulsas ----------
  // os arquivos vivem so em `ferr`, em memoria; saem dali ao baixar, ao trocar de ferramenta e ao sair da tela

  var cadeiaFerr = Promise.resolve();
  var ferr = novaFerr('juntar');

  function novaFerr(ferramenta) {
    return { ferramenta: ferramenta, itens: [], cortes: [], nivel: 1, resultado: null, calculando: false, ocupado: false, avisos: [], sucesso: null, tk: 0 };
  }

  function soltarPrevias() {
    ferr.itens.forEach(function (i) { (i.previas || []).forEach(function (u) { if (u) URL.revokeObjectURL(u); }); i.previas = []; });
  }

  // troca o desenho da folha pela previa sem redesenhar a tela: os cortes e o foco ficam como estao
  function carregarPrevias(meu, item) {
    item.previas = [];
    Nav.miniaturas(item.bytes, 400, function () { return meu === ferr && meu.itens[0] === item; }, function (i, u) {
      item.previas[i] = u;
      var folha = elMain.querySelector('.dc-ferr-folha[data-p="' + i + '"]');
      if (!folha) return;
      var img = document.createElement('img');
      img.src = u; img.alt = 'Prévia da página ' + (i + 1); img.draggable = false;
      Array.prototype.slice.call(folha.querySelectorAll('i')).forEach(function (x) { x.remove(); });
      folha.insertBefore(img, folha.firstChild);
    }).catch(function () { /* sem previa a ferramenta continua funcionando */ });
  }

  function limparFerr(ferramenta) {
    soltarPrevias();
    ferr = novaFerr(ferramenta || ferr.ferramenta);
    cadeiaFerr = Promise.resolve();
  }

  function uiFerr() {
    var item = ferr.itens[0];
    var r = ferr.resultado;
    return {
      ferramenta: ferr.ferramenta,
      arquivos: ferr.itens.map(function (i) { return { nome: i.nome, detalhe: i.detalhe, estado: i.estado }; }),
      total: item && ferr.ferramenta === 'dividir' ? item.paginas : 0,
      cortes: ferr.cortes, previas: item ? item.previas : [], nivel: ferr.nivel,
      antes: item && item.bytes && ferr.ferramenta === 'comprimir' ? item.bytes.length : 0,
      depois: r ? r.depois : null, paginasImagem: r ? r.paginasImagem : 0, paginasTexto: r ? r.paginasTexto : 0,
      calculando: ferr.calculando, ocupado: ferr.ocupado, avisos: ferr.avisos, sucesso: ferr.sucesso
    };
  }

  function erroFerr(codigo) { var e = new Error(codigo); e.codigo = codigo; return e; }

  // PDF protegido: o pdf-lib nao abre; pedimos a senha e viramos as paginas em imagem (como na pasta)
  function abrirProtegido(file, bytes, senha) {
    return Nav.abrirPdf(bytes, senha).then(function (pdf) {
      function liberar() { try { pdf.fechar(); } catch (e) { /* so libera memoria */ } }
      if (pdf.paginas > Arquivos.LIMITES.paginasPorPasta) { liberar(); throw erroFerr('paginas'); }
      var jpgs = [], seq = Promise.resolve();
      for (var i = 0; i < pdf.paginas; i++) (function (k) {
        seq = seq.then(function () { return pdf.renderizar(k, 2000, 0.85); }).then(function (j) { jpgs.push({ bytes: j, formato: 'jpg' }); });
      })(i);
      return seq.then(function () { return Ferr.juntar(raiz.PDFLib, jpgs); }).then(function (b) {
        liberar();
        return { bytes: b, formato: 'pdf', paginas: jpgs.length };
      }, function (e) { liberar(); throw e; });
    }, function (e) {
      if (e && e.codigo === 'senha') {
        if (!Fin.miniPopup) throw erroFerr('senha');
        return pedirSenha(file, !!senha).then(function (nova) {
          if (!nova) throw erroFerr('senha');
          return abrirProtegido(file, bytes, nova);
        });
      }
      throw e && e.codigo ? e : erroFerr('corrompido');
    });
  }

  function abrirPdfFerr(file, bytes) {
    return raiz.PDFLib.PDFDocument.load(bytes).then(function (d) {
      return { bytes: bytes, formato: 'pdf', paginas: d.getPageCount() };
    }, function () { return abrirProtegido(file, bytes, undefined); });
  }

  var NOME_OFFICE = { docx: 'Word para PDF', xlsx: 'Excel para PDF', pptx: 'PowerPoint para PDF' };

  // arquivo -> {bytes, formato:'pdf'|'jpg', paginas, detalhe}; erros saem com `codigo`
  function lerFerr(file, ferramenta) {
    return file.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf);
      var tipo = Arquivos.detectarTipo(file.name, bytes);
      var soPdf = ferramenta === 'dividir' || ferramenta === 'comprimir';
      if (tipo === 'vazio' || tipo === 'antigo' || tipo === 'desconhecido' || tipo === 'corrompido') throw erroFerr(tipo);
      if (bytes.length > Arquivos.LIMITES.arquivoBytes) throw erroFerr('grande');
      if (tipo === 'pdf') {
        if (ferramenta === 'converter') throw erroFerr('jaepdf');
        return abrirPdfFerr(file, bytes).then(function (r) { r.detalhe = r.paginas + (r.paginas === 1 ? ' página' : ' páginas'); return r; });
      }
      if (soPdf) throw erroFerr('sopdf');
      if (tipo === 'docx' || tipo === 'xlsx' || tipo === 'pptx') {
        return Nav.converter(tipo, bytes).then(function (pdf) {
          return raiz.PDFLib.PDFDocument.load(pdf).then(function (d) { return { bytes: pdf, formato: 'pdf', paginas: d.getPageCount(), detalhe: NOME_OFFICE[tipo] }; });
        }, function () { throw erroFerr('corrompido'); });
      }
      // jpg, png, webp, heic: sempre passa por normalizarImagem (orientacao do EXIF e tamanho)
      return Nav.normalizarImagem(bytes).then(function (img) {
        return { bytes: img.bytes, formato: 'jpg', paginas: 1, detalhe: 'Foto, 1 página' };
      }, function () { throw erroFerr(tipo === 'heic' ? 'heic' : 'corrompido'); });
    });
  }

  function avisoFerr(nome, codigo) {
    var m = Ui.mensagemErro(codigo, nome);
    ferr.avisos.push({ titulo: m.titulo + ': ' + nome, texto: m.texto });
  }

  function ferrAnexar(files) {
    var lista = Array.prototype.slice.call(files || []);
    if (!lista.length) return;
    var meu = ferr;
    if (meu.ocupado) { // ao terminar a ferramenta descarta tudo: nao aceita arquivo que sumiria
      meu.avisos.push({ titulo: 'Espere terminar', texto: 'Ainda estamos preparando o download. Adicione este arquivo depois.' });
      render();
      return;
    }
    meu.sucesso = null;
    if (meu.ferramenta !== 'juntar') {
      if (lista.length > 1) meu.avisos = [{ titulo: 'Esta ferramenta usa um arquivo por vez', texto: 'Fiquei com ' + lista[0].name + '. ' + (lista.length > 2 ? 'Os outros ' + (lista.length - 1) + ' ficaram de fora.' : 'O outro ficou de fora.') }];
      lista = lista.slice(0, 1);
      soltarPrevias();
      meu.itens = []; meu.cortes = []; meu.resultado = null; meu.tk++; meu.calculando = false;
    }
    lista.forEach(function (file) {
      var item = { id: 'f' + (++seqArq), nome: file.name, bytes: null, formato: null, paginas: 0, detalhe: 'Lendo...', estado: 'lendo' };
      meu.itens.push(item);
      cadeiaFerr = cadeiaFerr.then(function () {
        if (meu !== ferr) return;
        return lerFerr(file, meu.ferramenta).then(function (r) {
          if (meu !== ferr) return;
          item.bytes = r.bytes; item.formato = r.formato; item.paginas = r.paginas; item.detalhe = r.detalhe; item.estado = 'ok';
        }, function (e) {
          if (meu !== ferr) return;
          var pos = meu.itens.indexOf(item);
          if (pos >= 0) meu.itens.splice(pos, 1);
          avisoFerr(file.name, e && e.codigo ? e.codigo : 'corrompido');
        }).then(function () {
          if (meu !== ferr) return;
          render();
          if (meu.ferramenta === 'comprimir' && item.estado === 'ok') calcularCompressao();
          if (meu.ferramenta === 'dividir' && item.estado === 'ok') carregarPrevias(meu, item);
        });
      });
    });
    render();
  }

  function calcularCompressao() {
    var meu = ferr, item = meu.itens[0];
    if (!item || item.estado !== 'ok') return;
    var tk = ++meu.tk;
    meu.calculando = true; meu.resultado = null;
    render();
    var bytes = item.bytes;
    Ferr.comprimir(raiz.PDFLib, bytes, meu.nivel, function (i, n) {
      return Nav.recomprimir({ arquivo: 'o', formato: 'pdf', indice: i }, n, { o: bytes });
    }).then(function (r) {
      if (meu !== ferr || tk !== meu.tk) return;
      meu.resultado = r; meu.calculando = false; render();
    }, function () {
      if (meu !== ferr || tk !== meu.tk) return;
      meu.calculando = false;
      avisoFerr(item.nome, 'corrompido');
      meu.itens = [];
      render();
    });
  }

  function gerarFerr() {
    var meu = ferr;
    if (meu.ocupado || !meu.itens.length) return;
    var itens = meu.itens, f = meu.ferramenta;
    meu.ocupado = true; meu.avisos = []; meu.sucesso = null;
    render();
    var feito;
    if (f === 'juntar') {
      feito = Ferr.juntar(raiz.PDFLib, itens.map(function (i) { return { bytes: i.bytes, formato: i.formato }; })).then(function (b) {
        Nav.baixar(b, 'documentos-juntados.pdf');
      });
    } else if (f === 'dividir') {
      feito = Ferr.dividir(raiz.PDFLib, itens[0].bytes, meu.cortes).then(function (partes) {
        var seq = Promise.resolve();
        partes.forEach(function (b, i) {
          seq = seq.then(function () { Nav.baixar(b, 'pdf-dividido-parte-' + (i + 1) + '.pdf'); }).then(function () {
            return new Promise(function (ok) { setTimeout(ok, 300); });
          });
        });
        return seq;
      });
    } else if (f === 'comprimir') {
      feito = Promise.resolve().then(function () {
        Nav.baixar(meu.resultado ? meu.resultado.bytes : itens[0].bytes, 'pdf-comprimido.pdf');
      });
    } else {
      feito = (itens[0].formato === 'pdf' ? Promise.resolve(itens[0].bytes) : Ferr.juntar(raiz.PDFLib, [{ bytes: itens[0].bytes, formato: 'jpg' }])).then(function (b) {
        Nav.baixar(b, 'documento-convertido.pdf');
      });
    }
    feito.then(function () {
      if (meu !== ferr) return;
      limparFerr(f);
      ferr.sucesso = 'Download feito.';
      render();
    }, function () {
      if (meu !== ferr) return;
      meu.ocupado = false;
      meu.avisos.push({ titulo: 'Não foi possível concluir', texto: 'O arquivo não pôde ser processado. Confira se ele abre normalmente e tente de novo.' });
      render();
    });
  }

  function moverFerr(i, delta) {
    var j = i + delta;
    if (j < 0 || j >= ferr.itens.length) return;
    var t = ferr.itens[i]; ferr.itens[i] = ferr.itens[j]; ferr.itens[j] = t;
    render();
  }

  var ACOES_FERR = {
    'ferr-pick': function (el) {
      var v = el.getAttribute('data-v');
      if (v === ferr.ferramenta) return;
      limparFerr(v);
      render();
    },
    'ferr-anexar': function () { var i = elMain.querySelector('#dc-ferr-arquivo'); if (i) i.click(); },
    'ferr-tira': function (el) {
      var i = indice(el);
      if (ferr.ferramenta === 'dividir') soltarPrevias();
      ferr.itens.splice(i, 1);
      ferr.cortes = []; ferr.resultado = null; ferr.calculando = false; ferr.tk++;
      render();
    },
    'ferr-sobe': function (el) { moverFerr(indice(el), -1); },
    'ferr-desce': function (el) { moverFerr(indice(el), 1); },
    'ferr-corte': function (el) {
      var n = parseInt(el.getAttribute('data-v'), 10), p = ferr.cortes.indexOf(n);
      if (p >= 0) ferr.cortes.splice(p, 1); else ferr.cortes.push(n);
      render();
    },
    'ferr-nivel': function (el) {
      var n = parseInt(el.getAttribute('data-v'), 10);
      if (n === ferr.nivel) return;
      ferr.nivel = n;
      calcularCompressao();
    },
    'ferr-aviso': function (el) { ferr.avisos.splice(indice(el), 1); render(); },
    'ferr-ir': gerarFerr
  };

  // um so campo de arquivo; o destino e gravado a cada clique, para um cancelamento nao deixar o antigo
  function escolherArquivos(itemId) {
    var i = elMain.querySelector('#dc-arquivo');
    destinoAnexo = itemId;
    if (i) i.click();
  }

  // responde a uma pergunta da lista e devolve o foco a linha do item
  function responder(el, fn) {
    var id = el.getAttribute('data-d');
    if (!existeDoc(id)) return;
    App.estado.pasta = fn(App.estado.pasta, id);
    delete App.respostas[id];
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
    focarItem(docPorId(id).itemId);
  }

  function mesesEntre(de, ate) {
    var a = de.split('-'), b = ate.split('-'), out = [];
    for (var t = +a[0] * 12 + +a[1] - 1, fim = +b[0] * 12 + +b[1] - 1; t <= fim; t++) {
      out.push(Math.floor(t / 12) + '-' + (t % 12 < 9 ? '0' : '') + (t % 12 + 1));
    }
    return out;
  }

  // mes do holerite, periodo do extrato ou data de emissao, digitados na propria lista
  function informar(el) {
    var id = el.getAttribute('data-d'), campo = el.getAttribute('data-campo'), v = el.value.trim();
    var r = App.respostas[id] = App.respostas[id] || {}, dados = null;
    r[campo] = v; r.erro = null;
    if (campo === 'mes' && v) dados = { competencias: [v] };
    else if (campo === 'data' && v) {
      var iso = dataParaISO(v);
      if (iso) dados = { dataEmissao: iso };
      else r.erro = 'Digite uma data que já passou, como 25/10/2026.';
    } else if (r.de && r.ate) {
      if (r.de <= r.ate) dados = { competencias: mesesEntre(r.de, r.ate) };
      else r.erro = 'O mês final vem antes do inicial.';
    }
    if (!dados) { render(); return; }
    responder(el, function (p, docId) { return Pasta.informar(p, docId, dados); });
  }

  var ACOES = {
    comecar: function () { ir('tabela'); },
    continuar: escolherPastaBaixada,
    'ir-docs': function () { ir('documentos'); },
    gerar: gerar,
    nova: novaPasta,
    rebaixar: function () { App.mostrouSucesso = false; gerar(); },
    anexar: function () { escolherArquivos(null); },
    'anexar-item': function (el) { escolherArquivos(el.getAttribute('data-item')); },
    'div-manter': function (el) { responder(el, function (p, id) { return Pasta.resolverDivergencia(p, id, 'manter', hoje()); }); },
    'div-mover': function (el) { responder(el, function (p, id) { return Pasta.resolverDivergencia(p, id, 'mover', hoje()); }); },
    'escolher-tipo': function (el) {
      var v = el.getAttribute('data-v');
      responder(el, function (p, id) { return Pasta.definirTipo(p, id, v, hoje()); });
    },
    aceitar: function (el) {
      responder(el, Pasta.aceitarSugestao);
      var prox = elMain.querySelector('[data-a="aceitar"]');
      if (prox) prox.focus({ preventScroll: true });
    },
    'aceitar-todas': function () {
      App.estado.pasta = Pasta.aceitarSeguras(App.estado.pasta, hoje());
      render();
      var alvo = elMain.querySelector('[data-a="aceitar"]') || tituloVisivel();
      if (alvo) alvo.focus({ preventScroll: true });
    },
    informar: informar,
    'confirmar-lista': function (el) { responder(el, function (p, id) { return Pasta.confirmar(p, id, {}); }); },
    'separar-misto': function (el) {
      var a = App.avisos[parseInt(el.getAttribute('data-i'), 10)], bytes = a && App.arquivos[a.separar];
      if (!bytes) return;
      limparFerr('dividir');
      ir('ferramentas');
      ferrAnexar([new File([bytes], a.nome, { type: 'application/pdf' })]);
    },
    abrir: function (el) { abrirConferir(el.getAttribute('data-d'), el); },
    'usar-assim': function (el) {
      var i = parseInt(el.getAttribute('data-i'), 10);
      if (i >= 0 && i < App.avisos.length) App.avisos.splice(i, 1);
      render();
    },
    'remover-repetido': function (el) {
      var a = App.avisos[parseInt(el.getAttribute('data-i'), 10)];
      if (!a || !a.doc) return;
      App.estado.pasta = Pasta.remover(App.estado.pasta, a.doc);
      limparArquivos(); render();
    },
    'pular-leitura': function () {
      documentosLendo().forEach(function (d) { pulados[d.id] = 1; });
      Nav.cancelarOcr();
    },
    'girar-sugerido': function (el) {
      var a = App.avisos.splice(parseInt(el.getAttribute('data-i'), 10), 1)[0];
      if (a && a.giros) App.estado.pasta = Pasta.girarSugerido(App.estado.pasta, a.giros);
      render();
    },
    baixar: function () { ir('baixar'); },
    ferramentas: function (el) {
      var v = el && el.getAttribute && el.getAttribute('data-v');
      if (v) limparFerr(v);
      ir('ferramentas');
    },
    voltar: function () { ir(anterior(App.estado.tela)); },
    sair: function () { ir('inicio'); },
    avancar: function () { ir(proxima(App.estado.tela)); },
    tabela: function (el) {
      var v = el.getAttribute('data-v');
      mudarConfig(function (c) { c.modalidade = v; });
    },
    qtd: function (el) {
      var n = parseInt(el.getAttribute('data-v'), 10);
      mudarConfig(function (c) {
        while (c.compradores.length < n) c.compradores.push(clonar(COMPRADOR_PADRAO));
        c.compradores.length = n;
      });
    },
    perfil: function (el) {
      var i = indice(el), v = el.getAttribute('data-v');
      mudarConfig(function (c) { if (c.compradores[i]) c.compradores[i].perfil = v; });
    },
    civil: function (el) {
      var i = indice(el), v = el.value || el.getAttribute('data-v');
      mudarConfig(function (c) { if (c.compradores[i]) c.compradores[i].civil = v; });
    },
    informal: function (el) {
      var i = indice(el), v = el.getAttribute('data-v') === '1';
      mudarConfig(function (c) { if (c.compradores[i]) c.compradores[i].informal = v; });
    },
    fgts: function (el) {
      var i = indice(el), v = el.getAttribute('data-v') === '1';
      mudarConfig(function (c) { if (c.compradores[i]) c.compradores[i].fgts = v; });
    }
  };

  function aoClicar(ev) {
    var el = ev.target.closest && ev.target.closest('[data-a]');
    if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var nome = el.getAttribute('data-a');
    var f = ACOES[nome] || ACOES_FERR[nome];
    if (!f) return;
    if (el.tagName === 'A') ev.preventDefault();
    f(el);
  }

  function aoMudar(ev) {
    var el = ev.target;
    if (el && el.id === 'dc-ferr-arquivo') { var lf = el.files; ferrAnexar(lf); el.value = ''; return; }
    if (el && el.id === 'dc-arquivo') { var item = destinoAnexo; destinoAnexo = null; anexar(el.files, item); el.value = ''; return; }
    if (el && el.getAttribute('data-a') === 'informar') { informar(el); return; }
    if (!el || el.tagName !== 'SELECT' || !el.getAttribute('data-a')) return;
    var f = ACOES[el.getAttribute('data-a')];
    if (f) f(el);
  }

  // ha trabalho a perder quando existe documento e ele ainda nao foi baixado
  function haTrabalho() {
    return Ui.pastaEmAndamento(App.estado.pasta) && !jaBaixado();
  }

  function iniciar() {
    elMain = document.getElementById('dc-main');
    elPasso = document.getElementById('dc-passo');
    elBarra = document.getElementById('dc-barra-p');
    elConf = document.getElementById('dc-conferir');
    if (!elMain) return;

    elMain.addEventListener('click', aoClicar);
    elMain.addEventListener('change', aoMudar);
    elMain.addEventListener('input', aoDigitarResumo);
    document.getElementById('dc-top').addEventListener('click', aoClicar);
    if (elConf) {
      elConf.addEventListener('click', aoClicarConferir);
      elConf.addEventListener('change', aoMudarConferir);
      elConf.addEventListener('input', aoDigitarConferir);
    }
    document.addEventListener('keydown', aoTeclar);
    raiz.addEventListener('dragover', aoArrastar);
    raiz.addEventListener('dragleave', aoArrastar);
    raiz.addEventListener('drop', aoSoltar);

    if (raiz.matchMedia) {
      var mq = raiz.matchMedia(MQ_DESK);
      var recompor = function () { render(); };
      if (mq.addEventListener) mq.addEventListener('change', recompor);
      else if (mq.addListener) mq.addListener(recompor);
    }

    raiz.addEventListener('beforeunload', function (ev) {
      if (!haTrabalho()) return;
      ev.preventDefault();
      ev.returnValue = '';
    });

    if (/^#ferramentas/.test(raiz.location.hash || '')) App.estado.tela = 'ferramentas';
    raiz.addEventListener('hashchange', function () {
      if (/^#ferramentas/.test(raiz.location.hash || '') && App.estado.tela !== 'ferramentas') ir('ferramentas');
    });

    render();
  }

  App.ferr = function () { return ferr; };
  App.decidirRetomada = Ui.decidirRetomada;
  App.ir = ir;
  App.render = render;
  App.haTrabalho = haTrabalho;
  raiz.DocApp = App;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(this);
