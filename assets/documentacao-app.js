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

  var TELAS = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar', 'ferramentas'];
  var SEQUENCIA = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar'];
  var MQ_DESK = '(min-width: 900px)';

  var COMPRADOR_PADRAO = { perfil: 'assal', civil: 'solt', fgts: false };

  function configPadrao() {
    return { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: false }] };
  }

  var App = {
    estado: { tela: 'inicio', pasta: Pasta.novaPasta(configPadrao()), baixado: false, assinatura: null },
    arquivos: {}, // id do arquivo -> bytes originais, so em memoria
    avisos: [],   // qualidade e erros por arquivo, ate o corretor dispensar
    lendo: null,  // {feitos, total} do lote em leitura
    conferindo: null, // {docId, pagina, previaUrl, previaErro, erro, data, info}
    gerando: false,   // PDF sendo montado
    gerado: null,     // {bytes, excedeu} pronto, a espera do toque que baixa
    erroBaixar: null,
    avisoInicio: null,
    mostrouSucesso: false // so logo apos um download; nao e o mesmo que "sem trabalho a perder"
  };

  var fila = Arquivos.criarFila();
  var seqDoc = 0, seqArq = 0, emFila = 0, tokenPrevia = 0;
  var cadeiaSenha = Promise.resolve();
  var cadeiaRetomada = Promise.resolve();
  var abridor = null;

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
    return Ui.telaEmBreve(tela);
  }

  function hoje() {
    var d = new Date();
    var m = d.getMonth() + 1, dia = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dia < 10 ? '0' : '') + dia;
  }

  function opcoesDocumentos() {
    return {
      hojeISO: hoje(), avisos: App.avisos, lendo: App.lendo,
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
      gerando: App.gerando, erro: App.erroBaixar, baixado: !!App.mostrouSucesso && jaBaixado()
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

  function render(opcoes) {
    var tela = App.estado.tela;
    Morph(elMain, conteudo(tela), { suave: !!(opcoes && opcoes.suave) });
    renderConferir();
    atualizarTopo();
    if (opcoes && opcoes.foco) {
      raiz.scrollTo(0, 0);
      var h = elMain.querySelector('#dc-titulo') || elMain.querySelector('h1');
      if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
  }

  function ir(tela) {
    if (!telaValida(tela)) return;
    if (App.conferindo) fecharConferir(true);
    if (App.gerando) return;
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
    App.estado.pasta = Pasta.reconfigurar(App.estado.pasta, cfg);
    render();
  }

  function indice(el) { return parseInt(el.getAttribute('data-i'), 10) || 0; }


  // ---------- anexos: fila de leitura, erros e senha ----------

  function deps() {
    return {
      normalizarImagem: Nav.normalizarImagem, abrirPdf: Nav.abrirPdf, converter: Nav.converter,
      ocr: Nav.ocr, cancelarOcr: Nav.cancelarOcr,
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

  function existeDoc(id) {
    return App.estado.pasta.documentos.some(function (d) { return d.id === id; });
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

  function aposSenha(file, errou) {
    cadeiaSenha = cadeiaSenha.then(function () { return pedirSenha(file, errou); }).then(function (senha) {
      if (senha) entrar(file, senha);
      else { erroDoArquivo(file.name, 'senha'); render(); }
    });
  }

  function concluir(id, file, r, comSenha) {
    emFila--;
    if (App.lendo) App.lendo.feitos++;
    if (emFila <= 0) { emFila = 0; App.lendo = null; }
    var nome = file.name;
    if (!existeDoc(id)) { limparArquivos(); render(); return; }
    var pasta = Pasta.remover(App.estado.pasta, id);

    if (r.erro) {
      App.estado.pasta = pasta;
      if (r.erro === 'senha') aposSenha(file, comSenha);
      else erroDoArquivo(nome, r.erro);
      limparArquivos(); render(); return;
    }
    if (Pasta.totalPaginas(pasta) + r.paginas.length > Arquivos.LIMITES.paginasPorPasta) {
      App.estado.pasta = pasta;
      erroDoArquivo(nome, 'paginas');
      limparArquivos(); render(); return;
    }
    pasta = Pasta.adicionarDocumento(pasta, { id: id, nome: nome, paginas: r.paginas, qualidade: r.qualidade.problemas });
    App.estado.pasta = Pasta.aplicarLeitura(pasta, id, r.leitura, hoje());
    if (r.qualidade.mensagem) {
      App.avisos.push({ nome: nome, titulo: r.qualidade.mensagem.titulo, texto: r.qualidade.mensagem.texto });
    }
    limparArquivos(); render();
  }

  // cada arquivo entra na fila na hora; a tela segue utilizavel enquanto o OCR roda
  function entrar(file, senha) {
    var id = 'd' + (++seqDoc);
    App.estado.pasta = Pasta.adicionarDocumento(App.estado.pasta, { id: id, nome: file.name, paginas: [], qualidade: [] });
    App.estado.baixado = false;
    emFila++;
    App.lendo = App.lendo || { feitos: 0, total: 0 };
    App.lendo.total++;
    render();
    fila.adicionar(id, function () {
      return file.arrayBuffer().then(function (buf) {
        return Arquivos.processar({ nome: file.name, bytes: new Uint8Array(buf), senha: senha }, deps(), hoje());
      });
    }).then(function (r) { concluir(id, file, r, !!senha); }, function () {
      concluir(id, file, { paginas: [], leitura: { tipo: null, confianca: 0, campos: {} }, qualidade: { problemas: [], mensagem: null }, erro: 'corrompido' }, !!senha);
    });
  }

  // ---------- retomada: PDF baixado por esta ferramenta ----------

  function ehPdf(f) { return /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf'; }

  // so aceita o que parece uma pasta; o conteudo vem de um arquivo, entao nada e confiado
  function estadoValido(e) {
    return !!e && !!e.config && Array.isArray(e.config.compradores) && Array.isArray(e.compradores) &&
      e.compradores.length === e.config.compradores.length && e.config.compradores.length > 0 &&
      Array.isArray(e.documentos) && !!e.venda && typeof e.venda === 'object';
  }

  function tentarRestaurar(file) {
    if (!ehPdf(file)) return Promise.resolve(null);
    return file.arrayBuffer().then(function (buf) {
      return Pdf.restaurar(raiz.PDFLib, new Uint8Array(buf));
    }).then(function (r) { return r && estadoValido(r.estado) ? r : null; }, function () { return null; });
  }

  function aplicarRestauro(r) {
    App.estado.pasta = r.estado;
    Object.keys(r.arquivos || {}).forEach(function (k) { App.arquivos[k] = r.arquivos[k]; });
    // ids novos nunca colidem com os da pasta restaurada
    r.estado.documentos.forEach(function (d) {
      var m = /^d(\d+)$/.exec(String(d.id));
      if (m && +m[1] > seqDoc) seqDoc = +m[1];
    });
    App.avisos = []; App.lendo = null;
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
  function tratarPdf(file, origem) {
    return tentarRestaurar(file).then(function (r) {
      var decisao = Ui.decidirRetomada(Ui.pastaEmAndamento(App.estado.pasta), !!r);
      if (decisao === 'documento-comum') {
        if (origem === 'continuar') {
          App.avisoInicio = 'Este PDF não tem os dados de uma pasta salva. Anexe-o dentro de uma pasta.';
          render();
        } else entrar(file);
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
          entrar(file);
        }
      });
    });
  }

  function anexar(lista) {
    var arquivos = Array.prototype.slice.call(lista || []);
    arquivos.forEach(function (f) {
      if (!ehPdf(f)) { entrar(f); return; }
      cadeiaRetomada = cadeiaRetomada.then(function () { return tratarPdf(f, 'documentos'); }).catch(function () { entrar(f); });
    });
  }

  function escolherPastaBaixada() {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.pdf,application/pdf';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      cadeiaRetomada = cadeiaRetomada.then(function () { return tratarPdf(f, 'continuar'); }).catch(function () {
        App.avisoInicio = 'Este PDF não tem os dados de uma pasta salva. Anexe-o dentro de uma pasta.';
        render();
      });
    });
    inp.click();
  }

  // ---------- baixar ----------

  function terminarDownload(r) {
    try {
      Nav.baixar(r.bytes, Pdf.nomeArquivo(App.estado.pasta));
    } catch (e) {
      App.erroBaixar = 'Não foi possível baixar o arquivo. Sua pasta continua aqui; tente de novo.';
      render(); return;
    }
    App.gerado = null; App.erroBaixar = null;
    App.estado.baixado = true;
    App.estado.assinatura = assinar();
    App.mostrouSucesso = true;
    render({ foco: true });
  }

  function gerar() {
    if (App.gerando) return;
    if (App.gerado) { terminarDownload(App.gerado); return; }
    var pasta = App.estado.pasta;
    var entrada = { estado: pasta, arquivos: App.arquivos, hojeISO: hoje(), incluirMapa: Pasta.pendencias(pasta, hoje()).length > 0 };
    App.gerando = true; App.erroBaixar = null;
    render();
    Pdf.comprimirAteCaber(raiz.PDFLib, entrada, function (pagina, nivel) {
      return Nav.recomprimir(pagina, nivel, App.arquivos);
    }).then(function (r) {
      App.gerando = false;
      if (r.excedeu) { App.gerado = r; render(); return; }
      terminarDownload(r);
    }, function () {
      App.gerando = false;
      App.erroBaixar = 'Não foi possível gerar o PDF. Sua pasta continua aqui; tente de novo.';
      render();
    });
  }

  function novaPasta() {
    App.estado = { tela: 'inicio', pasta: Pasta.novaPasta(configPadrao()), baixado: false, assinatura: null };
    App.arquivos = {}; App.avisos = []; App.lendo = null; App.gerado = null; App.erroBaixar = null; App.avisoInicio = null; App.mostrouSucesso = false;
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
    var c = App.conferindo;
    if (!c) return null;
    var lista = App.estado.pasta.documentos;
    for (var i = 0; i < lista.length; i++) { if (lista[i].id === c.docId) return lista[i]; }
    return null;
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
      pagina: c.pagina, previaUrl: c.previaUrl, previaErro: c.previaErro, erro: c.erro, data: c.data, info: c.info, hojeISO: hoje()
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
    App.conferindo = { docId: docId, pagina: 0, previaUrl: null, previaErro: false, erro: null, data: null, info: null };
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
    var alvo = volta || elMain.querySelector('#dc-drop') || elMain.querySelector('h1');
    if (alvo) alvo.focus({ preventScroll: true });
  }

  function itemAlvo(doc, compradores) {
    var tipo = doc.leitura ? doc.leitura.tipo : null;
    if (!tipo || !compradores.length) return null;
    var chaveAtual = doc.itemId ? String(doc.itemId).split(':').slice(1).join(':') : '';
    var itens = Regras.listarItens(App.estado.pasta.config).filter(function (it) { return it.comprador === compradores[0]; });
    var alvo = null;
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
    if (!tipo) { c.erro = 'Escolha o tipo do documento antes de confirmar.'; renderConferir(); return; }
    if (App.estado.pasta.compradores.length > 1 && !doc.compradores.length) { c.erro = 'Escolha de quem é o documento.'; renderConferir(); return; }
    if (texto) {
      var iso = dataParaISO(texto);
      if (!iso) { c.data = texto; c.erro = 'Digite uma data que já passou, como 25/10/2026.'; renderConferir(); return; }
      extra = { dataEmissao: iso };
    }
    App.estado.pasta = Pasta.confirmar(App.estado.pasta, doc.id, extra || {});
    fecharConferir(false);
  }

  function aoMudarConferir(ev) {
    var el = ev.target, doc = docAtual();
    if (!doc || !el || el.id !== 'dc-tipo') return;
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
        App.estado.pasta = Pasta.mover(App.estado.pasta, doc.id, { itemId: itemAlvo(doc, cs), compradores: cs });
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
    if (drop && App.estado.tela === 'documentos') drop.classList.toggle('arrastando', ev.type === 'dragover');
  }
  function aoSoltar(ev) {
    if (!temArquivos(ev)) return;
    ev.preventDefault();
    var drop = elMain.querySelector('#dc-drop');
    if (drop) drop.classList.remove('arrastando');
    if (App.estado.tela === 'documentos' && !App.conferindo) anexar(ev.dataTransfer.files);
  }

  var ACOES = {
    comecar: function () { ir('tabela'); },
    continuar: escolherPastaBaixada,
    'ir-docs': function () { ir('documentos'); },
    gerar: gerar,
    nova: novaPasta,
    rebaixar: function () { App.mostrouSucesso = false; gerar(); },
    anexar: function () { var i = elMain.querySelector('#dc-arquivo'); if (i) i.click(); },
    abrir: function (el) { abrirConferir(el.getAttribute('data-d'), el); },
    'usar-assim': function (el) {
      var i = parseInt(el.getAttribute('data-i'), 10);
      if (i >= 0 && i < App.avisos.length) App.avisos.splice(i, 1);
      render();
    },
    baixar: function () { ir('baixar'); },
    ferramentas: function () { ir('ferramentas'); },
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
    fgts: function (el) {
      var i = indice(el), v = el.getAttribute('data-v') === '1';
      mudarConfig(function (c) { if (c.compradores[i]) c.compradores[i].fgts = v; });
    }
  };

  function aoClicar(ev) {
    var el = ev.target.closest && ev.target.closest('[data-a]');
    if (!el || el.tagName === 'SELECT') return;
    var f = ACOES[el.getAttribute('data-a')];
    if (!f) return;
    if (el.tagName === 'A') ev.preventDefault();
    f(el);
  }

  function aoMudar(ev) {
    var el = ev.target;
    if (el && el.id === 'dc-arquivo') { var lista = el.files; anexar(lista); el.value = ''; return; }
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

    render();
  }

  App.decidirRetomada = Ui.decidirRetomada;
  App.ir = ir;
  App.render = render;
  App.haTrabalho = haTrabalho;
  raiz.DocApp = App;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(this);
