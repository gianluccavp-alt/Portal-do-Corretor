/* ============================================================
   DOCUMENTACAO DO CLIENTE - ponte com o navegador
   ------------------------------------------------------------
   Imagem (createImageBitmap + canvas), PDF (pdf.js), OCR
   (PaddleOCR num worker), conversao de Office e download. Tudo local: nada
   sai do navegador, nenhum cache (Cache API/IndexedDB) e nenhum CDN.
   Bibliotecas pesadas so carregam quando usadas.
   So roda no navegador; a logica testavel esta em documentacao-arquivos.js.
   ============================================================ */
(function (raiz) {
  'use strict';

  var MAX_LADO = 2000;
  var QUALIDADE_JPEG = 0.85;
  var OCIOSO_MS = 30000;
  var carregados = {};

  function url(rel) { return new URL(rel, raiz.document.baseURI).href; }

  function carregarScript(src) {
    if (!carregados[src]) {
      carregados[src] = new Promise(function (resolve, reject) {
        var s = raiz.document.createElement('script');
        s.src = url(src);
        s.onload = function () { resolve(); };
        s.onerror = function () { delete carregados[src]; reject(new Error('falha ao carregar ' + src)); };
        raiz.document.head.appendChild(s);
      });
    }
    return carregados[src];
  }

  function lib(src, global) {
    if (raiz[global]) return Promise.resolve(raiz[global]);
    return carregarScript(src).then(function () { return raiz[global]; });
  }
  var pdfLib = function () { return lib('assets/vendor/pdf-lib/pdf-lib.min.js', 'PDFLib'); };

  // ---------- canvas ----------

  function novoCanvas(l, a) {
    var c = raiz.document.createElement('canvas');
    c.width = l; c.height = a;
    return c;
  }
  function canvasParaJpeg(canvas, q) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) return reject(new Error('jpeg'));
        blob.arrayBuffer().then(function (ab) { resolve(new Uint8Array(ab)); }, reject);
      }, 'image/jpeg', q);
    });
  }
  function cinzaDoCanvas(canvas) {
    var d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    var n = canvas.width * canvas.height, g = new Uint8Array(n);
    for (var i = 0; i < n; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
    return { cinza: g, largura: canvas.width, altura: canvas.height };
  }
  function bitmapParaCanvas(bmp, maxLado) {
    var esc = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
    var l = Math.max(1, Math.round(bmp.width * esc)), a = Math.max(1, Math.round(bmp.height * esc));
    var c = novoCanvas(l, a), ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, l, a);
    ctx.drawImage(bmp, 0, 0, l, a);
    return c;
  }

  // imagem -> JPEG de ate 2000 px, com a orientacao do EXIF aplicada
  function normalizarImagem(bytes) {
    var blob = new Blob([bytes]);
    return raiz.createImageBitmap(blob, { imageOrientation: 'from-image' }).then(function (bmp) {
      var canvas = bitmapParaCanvas(bmp, MAX_LADO);
      if (bmp.close) bmp.close();
      return canvasParaJpeg(canvas, QUALIDADE_JPEG).then(function (jpeg) {
        var c = cinzaDoCanvas(canvas);
        return { bytes: jpeg, cinza: c.cinza, largura: c.largura, altura: c.altura };
      });
    });
  }

  // ---------- pdf.js ----------

  var pdfjsPromessa = null;
  function pdfjs() {
    if (!pdfjsPromessa) {
      pdfjsPromessa = import(url('assets/vendor/pdfjs/pdf.min.mjs')).then(function (m) {
        m.GlobalWorkerOptions.workerSrc = url('assets/vendor/pdfjs/pdf.worker.min.mjs');
        return m;
      });
    }
    return pdfjsPromessa;
  }

  function renderizarPagina(doc, i, maxLado) {
    return doc.getPage(i + 1).then(function (pag) {
      var v1 = pag.getViewport({ scale: 1 });
      var esc = Math.min(4, maxLado / Math.max(v1.width, v1.height));
      var v = pag.getViewport({ scale: esc });
      var canvas = novoCanvas(Math.ceil(v.width), Math.ceil(v.height));
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return pag.render({ canvasContext: ctx, canvas: canvas, viewport: v }).promise.then(function () {
        pag.cleanup();
        return canvas;
      });
    });
  }

  // devolve {paginas, criptografado, texto(i), renderizar(i, maxLado, q), cinza(i), fechar()}
  function abrirPdf(bytes, senha) {
    return pdfjs().then(function (m) {
      var tarefa = m.getDocument({
        data: bytes.slice(),
        password: senha || undefined,
        wasmUrl: url('assets/vendor/pdfjs/wasm/'),
        isEvalSupported: false
      });
      function destruir() {
        try { var d = tarefa.destroy(); if (d && d.catch) d.catch(function () {}); } catch (e) { /* so libera memoria */ }
      }
      return tarefa.promise.then(function (doc) {
        // pdf-lib que nao abre o arquivo (protegido): as paginas viram JPEG
        return pdfLib().then(function (PDFLib) {
          return PDFLib.PDFDocument.load(bytes).then(function () { return false; }, function () { return true; });
        }).then(function (naoAbre) {
          return {
            paginas: doc.numPages,
            criptografado: !!senha || naoAbre,
            texto: function (i) {
              return doc.getPage(i + 1).then(function (p) { return p.getTextContent(); }).then(function (c) {
                return raiz.DocArquivos.textoDosItens(c.items);
              });
            },
            renderizar: function (i, maxLado, q) {
              return renderizarPagina(doc, i, maxLado || MAX_LADO).then(function (c) { return canvasParaJpeg(c, q || QUALIDADE_JPEG); });
            },
            cinza: function (i) {
              return renderizarPagina(doc, i, 1400).then(cinzaDoCanvas);
            },
            fechar: destruir
          };
        }, function (e) { destruir(); throw e; });
      }, function (e) { destruir(); throw e; }); // senha errada tambem libera o worker
    }).catch(function (e) {
      if (e && e.name === 'PasswordException') e.codigo = 'senha';
      throw e;
    });
  }

  // ---------- Office -> PDF ----------

  function converter(tipo, bytes) {
    return Promise.all([
      pdfLib(),
      lib('assets/documentacao-conversao.js', 'DocConversao')
    ]).then(function (r) {
      var PDFLib = r[0], Conv = r[1];
      var blocos;
      if (tipo === 'docx') {
        blocos = lib('assets/vendor/mammoth/mammoth.browser.min.js', 'mammoth').then(function (mammoth) {
          return mammoth.convertToHtml({ arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
        }).then(function (res) { return Conv.htmlParaBlocos(res.value); });
      } else if (tipo === 'xlsx') {
        blocos = lib('assets/vendor/sheetjs/xlsx.full.min.js', 'XLSX').then(function (XLSX) {
          var wb = XLSX.read(bytes, { type: 'array' }), todos = [];
          wb.SheetNames.forEach(function (nome) {
            XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: false, defval: '' }).forEach(function (l) { todos.push(l); });
          });
          return Conv.planilhaParaBlocos(todos);
        });
      } else {
        blocos = lib('assets/vendor/jszip/jszip.min.js', 'JSZip').then(function (JSZip) { return Conv.pptxParaBlocos(JSZip, bytes); });
      }
      return blocos.then(function (b) { return Conv.blocosParaPdf(PDFLib, b); });
    });
  }

  // ---------- OCR ----------

  // {w, espera, pronto}: um worker por vez; `espera` guarda quem aguarda resposta
  var leitor = null, seqLeitor = 0, timerOcioso = null;

  function pedir(l, img) {
    return new Promise(function (resolve, reject) {
      var id = ++seqLeitor;
      l.espera[id] = [resolve, reject];
      l.w.postMessage({ id: id, img: img }, img ? [img.cinza.buffer] : []);
    });
  }
  function encerrar(l, motivo) {
    if (leitor === l) leitor = null; // nao derruba um worker novo criado depois do cancelamento
    l.w.terminate();
    var e = l.espera;
    l.espera = {};
    Object.keys(e).forEach(function (id) { e[id][1](new Error(motivo)); });
  }
  function encerrarOcr() { clearTimeout(timerOcioso); if (leitor) encerrar(leitor, 'cancelado'); }

  function obterLeitor() {
    if (leitor) return leitor;
    var l = { w: new Worker(url('assets/documentacao-leitor.js'), { type: 'module' }), espera: {} };
    l.w.onmessage = function (ev) {
      var r = ev.data, p = l.espera[r.id];
      delete l.espera[r.id];
      if (p) { if (r.ok) p[0](r); else p[1](new Error(r.erro)); }
    };
    l.w.onerror = function () { encerrar(l, 'leitor'); };
    leitor = l;
    l.pronto = pedir(l, null);
    l.pronto.catch(function () { if (leitor === l) encerrar(l, 'leitor'); });
    return l;
  }

  // a copia que vai ao leitor e girada, endireitada e sem sombra; a pagina guardada nao muda
  function imagemParaLer(jpegBytes, opcoes) {
    return raiz.createImageBitmap(new Blob([jpegBytes], { type: 'image/jpeg' })).then(function (bmp) {
      var img = cinzaDoCanvas(bitmapParaCanvas(bmp, MAX_LADO)), I = raiz.DocImagem;
      if (bmp.close) bmp.close();
      if (opcoes.rotacao) img = I.girar(img, opcoes.rotacao);
      if (!opcoes.tratar) return img;
      var graus = I.estimarInclinacao(img);
      return I.equilibrar(graus ? I.girar(img, graus) : img);
    });
  }

  // -> Linha[] {texto, confianca}, com `giro` se a folha estava deitada
  function ocr(jpegBytes, opcoes) {
    clearTimeout(timerOcioso);
    var l = obterLeitor();
    return Promise.all([imagemParaLer(jpegBytes, opcoes || {}), l.pronto]).then(function (r) { return pedir(l, r[0]); }).then(function (r) {
      clearTimeout(timerOcioso);
      timerOcioso = setTimeout(encerrarOcr, OCIOSO_MS);
      r.linhas.giro = r.giro;
      return r.linhas;
    }, function (e) {
      if (leitor === l) encerrar(l, 'leitor');
      throw e;
    });
  }

  // ---------- download ----------

  function baixar(bytes, nome) {
    var a = raiz.document.createElement('a');
    var href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    a.href = href;
    a.download = nome;
    raiz.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(href); }, 10000);
  }

  // ---------- recompressao (limite de 10 MB) ----------

  // pagina de imagem (jpg, ou pdf sem texto) -> novo JPEG no nivel pedido; a rotacao e aplicada na montagem
  function recomprimir(pagina, nivel, arquivos) {
    var N = raiz.DocPdf.NIVEIS[nivel];
    var bytes = arquivos[pagina.arquivo];
    if (pagina.formato === 'pdf') {
      return pdfjs().then(function (m) {
        return m.getDocument({ data: bytes.slice(), wasmUrl: url('assets/vendor/pdfjs/wasm/'), isEvalSupported: false }).promise;
      }).then(function (doc) {
        return renderizarPagina(doc, pagina.indice, N.maxLado).then(function (c) {
          return canvasParaJpeg(c, N.q).then(function (j) {
          try { if (doc.loadingTask) doc.loadingTask.destroy(); } catch (e) { /* libera memoria, sem efeito no resultado */ }
          return j;
        });
        });
      });
    }
    return raiz.createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image' }).then(function (bmp) {
      var c = bitmapParaCanvas(bmp, N.maxLado);
      if (bmp.close) bmp.close();
      return canvasParaJpeg(c, N.q);
    });
  }

  // ---------- previa de pagina (conferencia) ----------

  var LADO_PREVIA = 1100;
  var previaPdf = null; // {chave, doc}: um unico PDF aberto por vez, para trocar de pagina sem reabrir

  function liberarPrevia() {
    var p = previaPdf;
    previaPdf = null;
    if (p) p.doc.then(function (d) { try { if (d.loadingTask) d.loadingTask.destroy(); } catch (e) { /* so libera memoria */ } }, function () {});
  }

  function docDaPrevia(chave, bytes) {
    if (!previaPdf || previaPdf.chave !== chave) {
      liberarPrevia();
      previaPdf = {
        chave: chave,
        doc: pdfjs().then(function (m) {
          return m.getDocument({ data: bytes.slice(), wasmUrl: url('assets/vendor/pdfjs/wasm/'), isEvalSupported: false }).promise;
        })
      };
      previaPdf.doc.catch(function () { previaPdf = null; });
    }
    return previaPdf.doc;
  }

  // miniaturas de um PDF, uma por vez; aoPronta(i, url) recebe uma URL blob: que quem chama revoga
  function miniaturas(bytes, lado, vivo, aoPronta) {
    return pdfjs().then(function (m) {
      return m.getDocument({ data: bytes.slice(), wasmUrl: url('assets/vendor/pdfjs/wasm/'), isEvalSupported: false }).promise;
    }).then(function (doc) {
      function fechar() { try { if (doc.loadingTask) doc.loadingTask.destroy(); } catch (e) { /* so libera memoria */ } }
      function proxima(i) {
        if (i === doc.numPages || !vivo()) return;
        return renderizarPagina(doc, i, lado).then(function (c) { return canvasParaJpeg(c, 0.8); }).then(function (j) {
          if (vivo()) aoPronta(i, URL.createObjectURL(new Blob([j], { type: 'image/jpeg' })));
        }).catch(function () { /* pagina com defeito fica com o desenho de folha */ }).then(function () { return proxima(i + 1); });
      }
      return Promise.resolve(proxima(0)).then(fechar, fechar);
    });
  }

  function girarCanvas(canvas, graus) {
    graus = ((graus % 360) + 360) % 360;
    if (!graus) return canvas;
    var troca = graus === 90 || graus === 270;
    var c = novoCanvas(troca ? canvas.height : canvas.width, troca ? canvas.width : canvas.height);
    var ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(graus * Math.PI / 180);
    ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    return c;
  }

  // pagina da pasta -> URL blob: de uma imagem JPEG com a rotacao ja aplicada; quem chama revoga a URL
  function previaPagina(pagina, bytes) {
    var origem;
    if (pagina.formato === 'pdf') {
      origem = docDaPrevia(pagina.arquivo, bytes).then(function (doc) { return renderizarPagina(doc, pagina.indice, LADO_PREVIA); });
    } else {
      origem = raiz.createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image' }).then(function (bmp) {
        var c = bitmapParaCanvas(bmp, LADO_PREVIA);
        if (bmp.close) bmp.close();
        return c;
      });
    }
    return origem.then(function (c) {
      var g = girarCanvas(c, pagina.rotacao || 0);
      return new Promise(function (resolve, reject) {
        g.toBlob(function (blob) {
          if (!blob) return reject(new Error('previa'));
          resolve(URL.createObjectURL(blob));
        }, 'image/jpeg', 0.85);
      });
    });
  }

  raiz.DocNavegador = {
    normalizarImagem: normalizarImagem,
    abrirPdf: abrirPdf,
    converter: converter,
    ocr: ocr,
    prepararOcr: function () { return obterLeitor().pronto; },
    cancelarOcr: encerrarOcr, miniaturas: miniaturas,
    carregarScript: carregarScript,
    baixar: baixar,
    recomprimir: recomprimir,
    previaPagina: previaPagina,
    liberarPrevia: liberarPrevia
  };
})(this);
