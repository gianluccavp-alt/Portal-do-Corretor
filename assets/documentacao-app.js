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
  var Morph = raiz.FinanciamentoUI.morph;

  var TELAS = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar', 'ferramentas'];
  var SEQUENCIA = ['inicio', 'tabela', 'compradores', 'documentos', 'resumo', 'baixar'];
  var MQ_DESK = '(min-width: 900px)';

  var COMPRADOR_PADRAO = { perfil: 'assal', civil: 'solt', fgts: false };

  function configPadrao() {
    return { modalidade: 'direta', compradores: [{ perfil: 'assal', civil: 'solt', fgts: false }] };
  }

  var App = {
    estado: { tela: 'inicio', pasta: Pasta.novaPasta(configPadrao()), baixado: false },
    arquivos: {} // id do documento -> arquivo original, so em memoria
  };

  var elMain, elPasso, elBarra;

  function desktop() { return !!(raiz.matchMedia && raiz.matchMedia(MQ_DESK).matches); }

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }

  function telaValida(t) { return TELAS.indexOf(t) >= 0; }

  // no desktop, tabela e compradores viram uma unica tela de configuracao
  function conteudo(tela) {
    var p = App.estado.pasta;
    if (tela === 'inicio') return Ui.telaInicio();
    if (tela === 'tabela' || tela === 'compradores') {
      if (desktop()) return Ui.telaConfigurar(p);
      return tela === 'tabela' ? Ui.telaTabela(p) : Ui.telaCompradores(p);
    }
    return Ui.telaEmBreve(tela);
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
    atualizarTopo();
    if (opcoes && opcoes.foco) {
      raiz.scrollTo(0, 0);
      var h = elMain.querySelector('#dc-titulo') || elMain.querySelector('h1');
      if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
  }

  function ir(tela) {
    if (!telaValida(tela)) return;
    App.estado.tela = tela;
    render({ foco: true, suave: true });
  }

  function anterior(tela) {
    if (tela === 'ferramentas') return 'inicio';
    var i = SEQUENCIA.indexOf(tela);
    if (i <= 0) return 'inicio';
    var ant = SEQUENCIA[i - 1];
    // no desktop a configuracao e uma tela so
    if (desktop() && tela === 'documentos') return 'compradores';
    return ant;
  }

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

  var ACOES = {
    comecar: function () { ir('tabela'); },
    continuar: function () { ir('documentos'); },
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
    if (!el || el.tagName !== 'SELECT' || !el.getAttribute('data-a')) return;
    var f = ACOES[el.getAttribute('data-a')];
    if (f) f(el);
  }

  // ha trabalho a perder quando existe documento e ele ainda nao foi baixado
  function haTrabalho() {
    return App.estado.pasta.documentos.length > 0 && !App.estado.baixado;
  }

  function iniciar() {
    elMain = document.getElementById('dc-main');
    elPasso = document.getElementById('dc-passo');
    elBarra = document.getElementById('dc-barra-p');
    if (!elMain) return;

    elMain.addEventListener('click', aoClicar);
    elMain.addEventListener('change', aoMudar);
    document.getElementById('dc-top').addEventListener('click', aoClicar);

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

  App.ir = ir;
  App.render = render;
  App.haTrabalho = haTrabalho;
  raiz.DocApp = App;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(this);
