/* Efeitos da pagina de empreendimento:
   - menuLiquido(barra): a bolinha da aba ativa vira vidro, estica e desliza ate a aba nova (clique ou arraste);
   - surgirSemSuporte(el): reserva do fade ligado ao scroll, que e feito no CSS (keyframes surge).
   A aba ativa continua sendo a que tem a classe "on": aqui so se desenha por cima. */
(function () {
  var reduz = window.matchMedia('(prefers-reduced-motion:reduce)');

  /* indice da aba que contem a posicao x; xs = inicio de cada aba, em ordem */
  function abaEm(xs, x) {
    var i = 0;
    for (var n = 0; n < xs.length; n++) if (x >= xs[n]) i = n;
    return i;
  }

  /* mola: passo de integracao de dt segundos rumo a "alvo" */
  function mola(s, alvo, rigidez, atrito, dt) {
    s.v += (rigidez * (alvo - s.x) - atrito * s.v) * dt;
    s.x += s.v * dt;
  }

  function menuLiquido(barra) {
    var base = document.createElement('div');
    base.className = 'ml-base';
    while (barra.firstChild) base.appendChild(barra.firstChild);
    var lente = document.createElement('div');
    lente.className = 'ml-lente';
    lente.setAttribute('aria-hidden', 'true');
    var copia = document.createElement('div');
    copia.className = 'ml-copia';
    var brilho = document.createElement('div');
    brilho.className = 'ml-brilho';
    lente.appendChild(copia);
    lente.appendChild(brilho);
    barra.appendChild(base);
    barra.appendChild(lente);
    barra.classList.add('ml');

    var abas = [].slice.call(base.children);
    var X = [], W = [], H = 0, ox = 0, oy = 0;
    var alvo = 0, arrasto = null, raf = 0, antes = 0, ignoraClique = false;
    var esq = { x: 0, v: 0 }, dir = { x: 0, v: 0 }, sobe = { x: 0, v: 0 };

    function medir() {
      ox = base.offsetLeft; oy = base.offsetTop; H = base.offsetHeight;
      var x0 = base.getBoundingClientRect().left;
      var rs = abas.map(function (b) { return b.getBoundingClientRect(); });
      X = rs.map(function (r) { return r.left - x0; });
      W = rs.map(function (r) { return r.width; });
      alvo = Math.max(0, abas.findIndex(function (b) { return b.classList.contains('on'); }));
    }
    /* a lente mostra uma copia dos rotulos, ampliada quando vira vidro */
    function copiar() {
      copia.textContent = '';
      copia.style.width = base.offsetWidth + 'px';
      copia.style.height = H + 'px';
      abas.forEach(function (b, i) {
        var s = document.createElement('span');
        s.className = (b.classList.contains('mtab') ? 'mtab' : 'seg') + '-copia';
        s.innerHTML = b.innerHTML;
        [].forEach.call(s.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
        s.style.left = X[i] + 'px';
        s.style.width = W[i] + 'px';
        copia.appendChild(s);
      });
    }
    function assentar() {
      cancelAnimationFrame(raf); raf = 0;
      esq = { x: X[alvo], v: 0 }; dir = { x: X[alvo] + W[alvo], v: 0 }; sobe = { x: 0, v: 0 };
      pintar();
    }
    function andar() {
      if (!H) return;                       // menu escondido nesta largura de tela
      if (reduz.matches) { assentar(); return; }
      if (!raf) { antes = performance.now(); raf = requestAnimationFrame(quadro); }
    }
    function quadro(t) {
      var falta = Math.min(0.034, (t - antes) / 1000); antes = t;
      var a = X[alvo], b = a + W[alvo], ult = X.length - 1, total = X[ult] + W[ult];
      if (arrasto && arrasto.ativo) {
        var w = W[abaEm(X, arrasto.x)];
        var c = Math.max(w / 2 - 4, Math.min(total - w / 2 + 4, arrasto.x));
        a = c - w / 2; b = c + w / 2;
      }
      var longe = Math.abs(a - esq.x) + Math.abs(b - dir.x);
      var alto = arrasto || longe > 10 ? 1 : 0, paraEsq = a < esq.x;
      while (falta > 0) {
        var dt = Math.min(0.004, falta); falta -= dt;
        // a borda da frente e mais rapida que a de tras: e isso que estica a gota
        mola(esq, a, paraEsq ? 330 : 150, paraEsq ? 27 : 20, dt);
        mola(dir, b, paraEsq ? 150 : 330, paraEsq ? 20 : 27, dt);
        mola(sobe, alto, alto ? 420 : 170, alto ? 34 : 17, dt);
      }
      if (!arrasto && longe < 0.3 && Math.abs(esq.v) + Math.abs(dir.v) < 2 && Math.abs(sobe.x) < 0.004 && Math.abs(sobe.v) < 0.05) { assentar(); return; }
      pintar();
      raf = requestAnimationFrame(quadro);
    }
    function pintar() {
      var n = Math.max(-0.12, Math.min(1.1, sobe.x)), k = Math.max(0, Math.min(1, n));
      var vel = Math.min(1, (Math.abs(esq.v) + Math.abs(dir.v)) / 2600);
      var gx = n * 7, gy = n * 8 - vel * 6;
      var x = esq.x - gx, w = Math.max(40, dir.x - esq.x + gx * 2);
      lente.style.left = (ox + x) + 'px';
      lente.style.top = (oy - gy) + 'px';
      lente.style.width = w + 'px';
      lente.style.height = (H + gy * 2) + 'px';
      lente.style.backgroundColor = 'rgba(255,255,255,' + (0.97 - 0.72 * k) + ')';
      brilho.style.opacity = k;
      copia.style.left = -x + 'px';
      copia.style.top = gy + 'px';
      copia.style.transformOrigin = (x + w / 2) + 'px 50%';
      copia.style.transform = 'scale(' + (1 + 0.13 * k) + ')';
      // os rotulos originais somem so embaixo da lente
      var m = 'linear-gradient(90deg,#000 ' + x + 'px,transparent ' + x + 'px,transparent ' + (x + w) + 'px,#000 ' + (x + w) + 'px)';
      base.style.webkitMaskImage = m;
      base.style.maskImage = m;
    }

    function local(e) { return e.clientX - base.getBoundingClientRect().left; }
    barra.addEventListener('pointerdown', function (e) {
      if (e.button || !e.isPrimary) return;
      var x = local(e);
      arrasto = { x0: x, x: x, ativo: false };
      andar();
    });
    function mover(e) {
      if (!arrasto || !e.isPrimary) return;
      arrasto.x = local(e);
      if (Math.abs(arrasto.x - arrasto.x0) > 5) arrasto.ativo = true;
      andar();
    }
    window.addEventListener('pointermove', mover);
    function soltar(e) {
      if (!arrasto || !e.isPrimary) return;
      var d = arrasto; arrasto = null;
      if (d.ativo && e.type === 'pointerup') {
        var i = abaEm(X, d.x);
        if (i !== alvo) abas[i].click();
        ignoraClique = true;                // o clique nativo que vem depois do arraste nao conta
        setTimeout(function () { ignoraClique = false; }, 0);
      }
      andar();
    }
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    barra.addEventListener('click', function (e) {
      if (ignoraClique) { e.preventDefault(); e.stopPropagation(); }
    }, true);

    /* largura mudou (contador de unidades, fonte, giro do aparelho): mede de novo e assenta */
    var medida = '';
    function refazer() {
      medir();
      var nova = [H].concat(W).join();
      if (nova === medida) return;
      medida = nova;
      if (H) { copiar(); assentar(); }
    }
    var tamanho = new ResizeObserver(refazer); tamanho.observe(base);
    /* aba trocada por qualquer caminho, ou rotulo novo */
    var trocas = new MutationObserver(function (ms) {
      medir();
      if (H && ms.some(function (m) { return m.type !== 'attributes'; })) copiar();
      andar();
    });
    trocas.observe(base, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    refazer();
    /* para barras que saem da pagina (popup): desliga tudo que ficou ligado fora delas */
    return function () {
      cancelAnimationFrame(raf); tamanho.disconnect(); trocas.disconnect();
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
  }

  /* So para navegador sem animation-timeline: esconde o que esta abaixo da tela e revela ao entrar. */
  function surgirSemSuporte(pai) {
    if (window.CSS && CSS.supports('animation-timeline:view()')) return;
    if (!window.IntersectionObserver || reduz.matches) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.toggleAttribute('data-abaixo', !e.isIntersecting); });
    }, { rootMargin: '1000000px 0px -70px 0px' });   // tudo que ja passou para cima conta como visto
    function observar() {
      [].forEach.call(pai.querySelectorAll('.urow,.ucard,.pl-card,.gal-i'), function (el) {
        if (el.classList.contains('surge-js')) return;
        el.classList.add('surge-js');
        io.observe(el);
      });
    }
    new MutationObserver(observar).observe(pai, { subtree: true, childList: true });
    observar();
  }

  window.EmpEfeitos = { menuLiquido: menuLiquido, surgirSemSuporte: surgirSemSuporte, abaEm: abaEm, mola: mola };
})();
