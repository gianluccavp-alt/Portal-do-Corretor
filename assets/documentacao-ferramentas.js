/* ============================================================
   DOCUMENTACAO DO CLIENTE - ferramentas avulsas de PDF
   ------------------------------------------------------------
   Juntar, dividir e comprimir PDF. Funcoes puras: o pdf-lib e a
   recompressao de imagem chegam por parametro, entao nada aqui
   toca no DOM, na rede ou em armazenamento.
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md (secao 7)
   ============================================================ */
(function (raiz) {
  'use strict';

  var noNode = typeof module !== 'undefined' && module.exports;

  var A4 = [595.28, 841.89];
  var MARGEM_IMAGEM = 18;

  // ---------- cortes ----------

  // cortes = numero de paginas antes do corte (2 = corta depois da pagina 2); descarta repetidos e fora do intervalo
  function gruposDeCorte(total, cortes) {
    var vistos = {}, pontos = [];
    (cortes || []).forEach(function (c) {
      c = Math.floor(Number(c));
      if (c >= 1 && c <= total - 1 && !vistos[c]) { vistos[c] = 1; pontos.push(c); }
    });
    pontos.sort(function (a, b) { return a - b; });
    var limites = [0].concat(pontos, [total]), grupos = [];
    for (var i = 0; i < limites.length - 1; i++) grupos.push([limites[i], limites[i + 1]]);
    return grupos;
  }

  // ---------- juntar ----------

  function paginaDeImagem(doc, img) {
    var paisagem = img.width > img.height;
    var pag = paisagem ? [A4[1], A4[0]] : A4.slice();
    var livre = [pag[0] - 2 * MARGEM_IMAGEM, pag[1] - 2 * MARGEM_IMAGEM];
    var esc = Math.min(livre[0] / img.width, livre[1] / img.height);
    var w = img.width * esc, h = img.height * esc;
    doc.addPage(pag).drawImage(img, { x: (pag[0] - w) / 2, y: (pag[1] - h) / 2, width: w, height: h });
  }

  function juntar(PDFLib, itens) {
    if (!itens || !itens.length) return Promise.reject(new Error('sem arquivos'));
    return PDFLib.PDFDocument.create().then(function (saida) {
      var seq = Promise.resolve();
      itens.forEach(function (it) {
        seq = seq.then(function () {
          if (it.formato === 'pdf') {
            return PDFLib.PDFDocument.load(it.bytes).then(function (src) {
              return saida.copyPages(src, src.getPageIndices());
            }).then(function (paginas) { paginas.forEach(function (p) { saida.addPage(p); }); });
          }
          if (it.formato === 'jpg') return saida.embedJpg(it.bytes).then(function (img) { paginaDeImagem(saida, img); });
          if (it.formato === 'png') return saida.embedPng(it.bytes).then(function (img) { paginaDeImagem(saida, img); });
          throw new Error('formato nao aceito: ' + it.formato);
        });
      });
      return seq.then(function () { return saida.save(); });
    });
  }

  // ---------- dividir ----------

  function dividir(PDFLib, bytes, cortes) {
    return PDFLib.PDFDocument.load(bytes).then(function (src) {
      var grupos = gruposDeCorte(src.getPageCount(), cortes), saidas = [], seq = Promise.resolve();
      grupos.forEach(function (g) {
        seq = seq.then(function () {
          var indices = [];
          for (var i = g[0]; i < g[1]; i++) indices.push(i);
          return PDFLib.PDFDocument.create().then(function (doc) {
            return doc.copyPages(src, indices).then(function (paginas) {
              paginas.forEach(function (p) { doc.addPage(p); });
              return doc.save();
            });
          }).then(function (b) { saidas.push(b); });
        });
      });
      return seq.then(function () { return saidas; });
    });
  }

  // ---------- comprimir ----------

  function conteudoDaPagina(PDFLib, pagina) {
    var ctx = pagina.doc.context;
    var cru = pagina.node.Contents();
    if (!cru) return '';
    var lista = cru instanceof PDFLib.PDFArray ? cru.asArray() : [cru];
    var texto = '';
    lista.forEach(function (r) {
      var s = ctx.lookup(r);
      texto += bytesParaTexto(PDFLib.decodePDFRawStream(s).decode()) + '\n';
    });
    return texto;
  }

  function bytesParaTexto(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    return s;
  }

  // true so se ha XObjects e TODOS sao /Subtype /Image; qualquer Form XObject pode guardar texto
  function soObjetosDeImagem(PDFLib, pagina) {
    var res = pagina.node.Resources();
    if (!res) return false;
    var x = res.lookup(PDFLib.PDFName.of('XObject'));
    if (!x || !x.entries) return false;
    var entradas = x.entries();
    if (!entradas.length) return false;
    var ctx = pagina.doc.context;
    return entradas.every(function (par) {
      var obj = ctx.lookup(par[1]);
      var dic = obj && (obj.dict || obj);
      var sub = dic && dic.lookup ? dic.lookup(PDFLib.PDFName.of('Subtype')) : null;
      return !!sub && String(sub) === '/Image';
    });
  }

  // pagina "de imagem": sem camada de texto (BT) e so com XObjects de imagem (nenhum Form). Na duvida, nao mexe.
  function paginaSoImagem(PDFLib, pagina) {
    try {
      if (/\bBT\b/.test(conteudoDaPagina(PDFLib, pagina))) return false;
      return soObjetosDeImagem(PDFLib, pagina);
    } catch (e) {
      return false;
    }
  }

  function tamanhoVisivel(pagina) {
    var t = pagina.getSize(), ang = ((pagina.getRotation().angle % 360) + 360) % 360;
    return ang === 90 || ang === 270 ? [t.height, t.width] : [t.width, t.height];
  }

  // recomprimir(indicePagina, nivelIndice) -> Promise<Uint8Array JPEG>; nunca devolve arquivo maior que o original
  function comprimir(PDFLib, bytes, nivel, recomprimir) {
    var antes = bytes.length;
    function original(extra) {
      var r = { bytes: bytes, antes: antes, depois: antes, paginasImagem: 0, paginasTexto: 0 };
      if (extra) { r.paginasImagem = extra.imagem; r.paginasTexto = extra.texto; }
      return r;
    }
    return PDFLib.PDFDocument.load(bytes).then(function (src) {
      var n = src.getPageCount(), paginas = src.getPages();
      var ehImagem = paginas.map(function (p) { return paginaSoImagem(PDFLib, p); });
      var qtdImagem = ehImagem.filter(Boolean).length;
      var contagem = { imagem: qtdImagem, texto: n - qtdImagem };
      if (!qtdImagem) return original(contagem);

      return PDFLib.PDFDocument.create().then(function (saida) {
        var seq = Promise.resolve();
        paginas.forEach(function (pag, i) {
          seq = seq.then(function () {
            function copiar() {
              return saida.copyPages(src, [i]).then(function (c) { saida.addPage(c[0]); });
            }
            if (!ehImagem[i]) return copiar();
            return Promise.resolve(recomprimir(i, nivel)).then(function (jpeg) {
              return saida.embedJpg(jpeg).then(function (img) {
                var t = tamanhoVisivel(pag);
                saida.addPage(t).drawImage(img, { x: 0, y: 0, width: t[0], height: t[1] });
              });
            }).then(null, copiar); // se a recompressao falhar nesta pagina, fica a original
          });
        });
        return seq.then(function () { return saida.save(); });
      }).then(function (novo) {
        if (novo.length >= antes) return original(contagem);
        return { bytes: novo, antes: antes, depois: novo.length, paginasImagem: contagem.imagem, paginasTexto: contagem.texto };
      });
    });
  }

  var API = { gruposDeCorte: gruposDeCorte, juntar: juntar, dividir: dividir, comprimir: comprimir };

  if (noNode) module.exports = API;
  else raiz.DocFerramentas = API;
})(this);
