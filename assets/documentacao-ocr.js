/* ============================================================
   DOCUMENTACAO DO CLIENTE - contas do leitor PaddleOCR
   ------------------------------------------------------------
   Funcoes puras usadas pelo worker documentacao-leitor.js:
   do mapa do detector as caixas de texto, da saida do
   reconhecedor ao texto e das caixas as linhas da pagina.
   Spec: docs/superpowers/specs/2026-12-23-documentacao-cliente-leitura-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var LIM = 0.3, LIM_CAIXA = 0.6, EXPANDIR = 1.5; // valores da receita oficial do PP-OCRv5

  function metadeDoCasco(lista) {
    var h = [];
    lista.forEach(function (q) {
      while (h.length > 1) {
        var a = h[h.length - 2], b = h[h.length - 1];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(q);
    });
    h.pop();
    return h;
  }
  function casco(p) {
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return p.length < 3 ? p : metadeDoCasco(p).concat(metadeDoCasco(p.slice().reverse()));
  }

  // menor retangulo girado: {cx, cy, u, v, w, h}, u para a direita e v para baixo
  function retangulo(pontos) {
    var h = casco(pontos), melhor = null;
    for (var i = 0; i < h.length; i++) {
      var a = h[i], b = h[(i + 1) % h.length], t = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!t) continue;
      var ux = (b[0] - a[0]) / t, uy = (b[1] - a[1]) / t, p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
      for (var j = 0; j < h.length; j++) {
        var p = h[j][0] * ux + h[j][1] * uy, q = -h[j][0] * uy + h[j][1] * ux;
        p0 = Math.min(p0, p); p1 = Math.max(p1, p); q0 = Math.min(q0, q); q1 = Math.max(q1, q);
      }
      var area = (p1 - p0) * (q1 - q0);
      if (!melhor || area < melhor.area) melhor = { area: area, u: [ux, uy], p: (p0 + p1) / 2, q: (q0 + q1) / 2, w: p1 - p0, h: q1 - q0 };
    }
    if (!melhor) return null;
    var u = melhor.u, w = melhor.w, alt = melhor.h;
    var cx = melhor.p * u[0] - melhor.q * u[1], cy = melhor.p * u[1] + melhor.q * u[0];
    if (Math.abs(u[0]) < Math.abs(u[1])) { u = [-u[1], u[0]]; w = melhor.h; alt = melhor.w; }
    if (u[0] < 0) u = [-u[0], -u[1]];
    return { cx: cx, cy: cy, u: u, v: [-u[1], u[0]], w: w, h: alt };
  }

  // media do mapa dentro do retangulo
  function media(mapa, l, a, r) {
    var rx = Math.abs(r.u[0]) * r.w / 2 + Math.abs(r.v[0]) * r.h / 2, ry = Math.abs(r.u[1]) * r.w / 2 + Math.abs(r.v[1]) * r.h / 2;
    var soma = 0, n = 0;
    for (var y = Math.max(0, Math.floor(r.cy - ry)); y <= Math.min(a - 1, r.cy + ry); y++) {
      for (var x = Math.max(0, Math.floor(r.cx - rx)); x <= Math.min(l - 1, r.cx + rx); x++) {
        var dx = x - r.cx, dy = y - r.cy;
        if (Math.abs(dx * r.u[0] + dy * r.u[1]) <= r.w / 2 + 0.5 && Math.abs(dx * r.v[0] + dy * r.v[1]) <= r.h / 2 + 0.5) { soma += mapa[y * l + x]; n++; }
      }
    }
    return n ? soma / n : 0;
  }

  // mapa de probabilidade do detector -> retangulos com folga
  function caixas(mapa, l, a) {
    var visto = new Uint8Array(l * a), out = [], pilha = [];
    for (var s = 0; s < l * a; s++) {
      if (visto[s] || mapa[s] <= LIM) continue;
      var esq = {}, dir = {};
      visto[s] = 1; pilha.push(s);
      while (pilha.length) {
        var i = pilha.pop(), x = i % l, y = (i / l) | 0;
        if (esq[y] === undefined || x < esq[y]) esq[y] = x;
        if (dir[y] === undefined || x > dir[y]) dir[y] = x;
        for (var ny = Math.max(0, y - 1); ny <= Math.min(a - 1, y + 1); ny++) {
          for (var nx = Math.max(0, x - 1); nx <= Math.min(l - 1, x + 1); nx++) {
            var n = ny * l + nx;
            if (visto[n] || mapa[n] <= LIM) continue;
            visto[n] = 1; pilha.push(n);
          }
        }
      }
      var pts = [];
      Object.keys(esq).forEach(function (k) { pts.push([esq[k], +k]); if (dir[k] !== esq[k]) pts.push([dir[k], +k]); });
      var r = retangulo(pts);
      if (!r || Math.min(r.w, r.h) < 3 || media(mapa, l, a, r) < LIM_CAIXA) continue;
      var d = r.w * r.h * EXPANDIR / (2 * (r.w + r.h));
      r.w += 2 * d; r.h += 2 * d;
      out.push(r);
    }
    return out;
  }

  // saida do reconhecedor (passos x classes): repetidas seguidas viram uma, a classe 0 separa
  function decodificar(dados, passos, classes, dicionario) {
    var texto = '', soma = 0, k = 0, antes = -1;
    for (var i = 0; i < passos; i++) {
      var b = 0;
      for (var c = 1; c < classes; c++) if (dados[i * classes + c] > dados[i * classes + b]) b = c;
      if (b && b !== antes) { texto += dicionario[b - 1]; soma += dados[i * classes + b]; k++; }
      antes = b;
    }
    return { texto: texto.trim(), confianca: k ? soma / k : 0 };
  }

  function emPe(i) { return i.h / i.w >= 1.5; }
  function letras(itens) { return itens.reduce(function (n, i) { return n + i.texto.length; }, 0); }

  // inclinacao da pagina: mediana das caixas, cada uma pesando a sua largura
  function inclinacao(itens) {
    var v = itens.filter(function (i) { return i.u; }).map(function (i) { return { a: Math.atan2(i.u[1], i.u[0]), p: Math.max(i.w, i.h) }; });
    v.sort(function (x, y) { return x.a - y.a; });
    var meio = v.reduce(function (s, x) { return s + x.p; }, 0) / 2;
    for (var k = 0, s = 0; k < v.length; k++) { s += v[k].p; if (s >= meio) return v[k].a; }
    return 0;
  }

  // caixas da mesma altura viram uma linha, da esquerda para a direita, com a menor confianca do grupo.
  // itens: [{cx, cy, w, h, u, texto, confianca}] -> {linhas, giro}; giro = quanto girar a pagina para endireitar
  function linhasPaddle(itens) {
    var out = [], deitada = letras(itens.filter(emPe)) > letras(itens) / 2;
    // a altura de cada caixa e medida com a pagina reta: em tabela larga, 1 grau ja troca o valor de linha
    var t = inclinacao(itens), cos = Math.cos(t), sen = Math.sin(t);
    if (t) itens = itens.map(function (i) { return { cx: i.cx * cos + i.cy * sen, cy: i.cy * cos - i.cx * sen, w: i.w, h: i.h, texto: i.texto, confianca: i.confianca }; });
    // folha deitada: a leitura desce e as linhas andam para a esquerda
    if (deitada) itens = itens.map(function (i) { return { cx: i.cy, cy: -i.cx, w: i.h, h: i.w, texto: i.texto, confianca: i.confianca }; });
    itens.filter(function (i) { return i.texto; }).sort(function (a, b) { return a.cy - b.cy; }).forEach(function (i) {
      for (var k = 0; k < out.length; k++) {
        if (Math.abs(out[k][0].cy - i.cy) < Math.min(out[k][0].h, i.h) / 2) { out[k].push(i); return; }
      }
      out.push([i]);
    });
    return {
      linhas: out.map(function (g) {
        g.sort(function (a, b) { return (a.cx - a.w / 2) - (b.cx - b.w / 2); });
        return { texto: g.map(function (i) { return i.texto; }).join(' '), confianca: Math.min.apply(null, g.map(function (i) { return i.confianca; })) };
      }),
      giro: deitada ? 270 : 0
    };
  }

  var API = { caixas: caixas, decodificar: decodificar, linhasPaddle: linhasPaddle, emPe: emPe };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else raiz.DocOcr = API;
})(typeof self !== 'undefined' ? self : this); // no worker de modulo `this` nao existe
