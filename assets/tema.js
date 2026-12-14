/* Tema claro/escuro do portal.
   Carregado no <head> sem defer, para aplicar o tema antes da primeira pintura.
   Guarda a escolha em localStorage; sem escolha salva, segue o tema do sistema.
   Qualquer botao com [data-tema-btn] alterna o tema. */
(function () {
  var CHAVE = 'portal-tema';
  var raiz = document.documentElement;

  function salvo() {
    try { return window.localStorage.getItem(CHAVE); } catch (e) { return null; }
  }
  function doSistema() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  }
  function atual() { return raiz.getAttribute('data-tema') === 'escuro' ? 'escuro' : 'claro'; }

  function sincronizar() {
    var escuro = atual() === 'escuro';
    var btns = document.querySelectorAll('[data-tema-btn]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-label', escuro ? 'Usar tema claro' : 'Usar tema escuro');
      btns[i].setAttribute('aria-pressed', escuro ? 'true' : 'false');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', escuro ? '#0C0F11' : '#ECEEF0');
    /* simulador de financiamento: o tema proprio dele (claro/black) segue o do portal */
    if (document.body && document.body.hasAttribute('data-fz-tema')) {
      document.body.setAttribute('data-fz-tema', escuro ? 'black' : 'claro');
    }
  }

  function aplicar(tema, guardar) {
    raiz.setAttribute('data-tema', tema === 'escuro' ? 'escuro' : 'claro');
    if (guardar) { try { window.localStorage.setItem(CHAVE, atual()); } catch (e) { /* modo privado */ } }
    sincronizar();
    var ev;
    try { ev = new CustomEvent('tema', { detail: atual() }); } catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('tema', false, false, atual()); }
    document.dispatchEvent(ev);
  }

  var inicial = salvo();
  raiz.setAttribute('data-tema', inicial === 'escuro' || inicial === 'claro' ? inicial : doSistema());

  document.addEventListener('click', function (e) {
    var alvo = e.target && e.target.closest ? e.target.closest('[data-tema-btn]') : null;
    if (!alvo) return;
    aplicar(atual() === 'escuro' ? 'claro' : 'escuro', true);
  });
  document.addEventListener('DOMContentLoaded', sincronizar);

  window.Tema = { atual: atual, aplicar: function (t) { aplicar(t, true); } };
})();
