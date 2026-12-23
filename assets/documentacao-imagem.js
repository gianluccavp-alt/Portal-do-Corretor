/* ============================================================
   DOCUMENTACAO DO CLIENTE - tratamento da imagem para leitura
   ------------------------------------------------------------
   Funcoes puras sobre tons de cinza (sem DOM, sem rede). Servem so
   para a copia que vai ao leitor: a pagina do PDF nunca passa aqui.
   Img = {cinza: Uint8Array, largura, altura}
   Spec: docs/superpowers/specs/2026-12-23-documentacao-cliente-leitura-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var FUNDO = 235;            // tom para onde o papel e levado
  var FUNDO_MINIMO = 40;      // abaixo disso e area preta: nao amplifica o ruido
  var LADO_ANALISE = 600;     // a inclinacao e medida numa copia pequena
  var MAX_GRAUS = 8, PASSO = 0.5, MIN_GRAUS = 1, GANHO_MINIMO = 1.05;

  // divide cada ponto pela media da vizinhanca: tira sombra e luz desigual
  function equilibrar(img) {
    var l = img.largura, a = img.altura, c = img.cinza;
    var out = new Uint8Array(l * a);
    var raio = Math.max(1, Math.round(Math.min(l, a) / 32));
    var w = l + 1, soma = new Float64Array(w * (a + 1));
    var x, y;
    for (y = 0; y < a; y++) {
      var linha = 0;
      for (x = 0; x < l; x++) {
        linha += c[y * l + x];
        soma[(y + 1) * w + x + 1] = soma[y * w + x + 1] + linha;
      }
    }
    for (y = 0; y < a; y++) {
      var y0 = Math.max(0, y - raio), y1 = Math.min(a, y + raio + 1);
      for (x = 0; x < l; x++) {
        var x0 = Math.max(0, x - raio), x1 = Math.min(l, x + raio + 1);
        var media = (soma[y1 * w + x1] - soma[y0 * w + x1] - soma[y1 * w + x0] + soma[y0 * w + x0]) / ((x1 - x0) * (y1 - y0));
        out[y * l + x] = Math.min(255, Math.round(c[y * l + x] / Math.max(FUNDO_MINIMO, media) * FUNDO));
      }
    }
    return { cinza: out, largura: l, altura: a };
  }

  // copia menor, cada ponto e a media do bloco que ele cobre
  function reduzir(img, maxLado) {
    var esc = Math.min(1, maxLado / Math.max(img.largura, img.altura));
    if (esc === 1) return img;
    var l = Math.max(1, Math.floor(img.largura * esc)), a = Math.max(1, Math.floor(img.altura * esc));
    var out = new Uint8Array(l * a);
    for (var y = 0; y < a; y++) {
      var y0 = Math.floor(y / esc), y1 = Math.min(img.altura, Math.max(y0 + 1, Math.floor((y + 1) / esc)));
      for (var x = 0; x < l; x++) {
        var x0 = Math.floor(x / esc), x1 = Math.min(img.largura, Math.max(x0 + 1, Math.floor((x + 1) / esc)));
        var s = 0;
        for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) s += img.cinza[yy * img.largura + xx];
        out[y * l + x] = s / ((y1 - y0) * (x1 - x0));
      }
    }
    return { cinza: out, largura: l, altura: a };
  }

  // quanto as linhas de texto se separam ao girar `graus`: alto quando a folha fica reta
  function separacao(escuros, l, a, graus) {
    var r = graus * Math.PI / 180, cos = Math.cos(r), sen = Math.sin(r);
    var base = Math.ceil(l * Math.abs(sen)) + 1;
    var perfil = new Float64Array(Math.ceil(a * cos + l * Math.abs(sen)) + base + 2);
    for (var i = 0; i < escuros.length; i += 3) {
      perfil[Math.round(escuros[i] * sen + escuros[i + 1] * cos) + base] += escuros[i + 2];
    }
    var s = 0;
    for (var k = 1; k < perfil.length; k++) { var d = perfil[k] - perfil[k - 1]; s += d * d; }
    return s;
  }

  // graus (sentido horario) a aplicar para endireitar; 0 quando nao ha certeza
  function estimarInclinacao(img) {
    var p = equilibrar(reduzir(img, LADO_ANALISE));
    var escuros = [];
    for (var y = 0; y < p.altura; y++) {
      for (var x = 0; x < p.largura; x++) {
        var e = FUNDO - p.cinza[y * p.largura + x];
        if (e > 60) escuros.push(x, y, e);
      }
    }
    // sem tinta, ou tinta em quase tudo, nao ha linha de texto para medir
    var parte = escuros.length / 3 / (p.largura * p.altura);
    if (parte < 0.002 || parte > 0.45) return 0;
    var reta = separacao(escuros, p.largura, p.altura, 0), melhor = 0, valor = reta;
    for (var g = -MAX_GRAUS; g <= MAX_GRAUS; g += PASSO) {
      var v = separacao(escuros, p.largura, p.altura, g);
      if (v > valor) { valor = v; melhor = g; }
    }
    return Math.abs(melhor) < MIN_GRAUS || valor < reta * GANHO_MINIMO ? 0 : melhor;
  }

  function girarReto(img, voltas) {
    var l = img.largura, a = img.altura, c = img.cinza, out = new Uint8Array(l * a);
    var nl = voltas % 2 ? a : l;
    for (var y = 0; y < a; y++) {
      for (var x = 0; x < l; x++) {
        var nx = voltas === 1 ? a - 1 - y : voltas === 2 ? l - 1 - x : y;
        var ny = voltas === 1 ? x : voltas === 2 ? a - 1 - y : l - 1 - x;
        out[ny * nl + nx] = c[y * l + x];
      }
    }
    return { cinza: out, largura: nl, altura: voltas % 2 ? l : a };
  }

  // sentido horario; multiplo de 90 e exato, o resto interpola e completa com branco
  function girar(img, graus) {
    var g = ((graus % 360) + 360) % 360;
    if (g === 0) return { cinza: img.cinza.slice(), largura: img.largura, altura: img.altura };
    if (g % 90 === 0) return girarReto(img, g / 90);
    var l = img.largura, a = img.altura, c = img.cinza, out = new Uint8Array(l * a).fill(255);
    var r = g * Math.PI / 180, cos = Math.cos(r), sen = Math.sin(r), cx = (l - 1) / 2, cy = (a - 1) / 2;
    for (var y = 0; y < a; y++) {
      for (var x = 0; x < l; x++) {
        var dx = x - cx, dy = y - cy;
        var ox = dx * cos + dy * sen + cx, oy = dy * cos - dx * sen + cy;
        var x0 = Math.floor(ox), y0 = Math.floor(oy);
        if (x0 < 0 || y0 < 0 || x0 >= l - 1 || y0 >= a - 1) continue;
        var fx = ox - x0, fy = oy - y0, i = y0 * l + x0;
        out[y * l + x] = Math.round((c[i] * (1 - fx) + c[i + 1] * fx) * (1 - fy) + (c[i + l] * (1 - fx) + c[i + l + 1] * fx) * fy);
      }
    }
    return { cinza: out, largura: l, altura: a };
  }

  var API = { equilibrar: equilibrar, estimarInclinacao: estimarInclinacao, girar: girar };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else raiz.DocImagem = API;
})(this);
