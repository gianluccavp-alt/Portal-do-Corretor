/* ============================================================
   DOCUMENTACAO DO CLIENTE - conversao simplificada
   ------------------------------------------------------------
   Word (html do mammoth), Excel (linhas do SheetJS) e PowerPoint
   viram uma lista de blocos e depois um PDF simples em A4. E uma
   copia de leitura, nao fiel ao layout original.
   Bloco = { tipo: 'titulo'|'paragrafo'|'linha'|'imagem',
             texto?, celulas?, dados? (Uint8Array), formato? ('jpg'|'png') }
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var noNode = typeof module !== 'undefined' && module.exports;
  var DocPdf = noNode ? require('./documentacao-pdf.js') : raiz.DocPdf;
  var seguroWinAnsi = DocPdf.seguroWinAnsi;

  var AVISO_VAZIO = 'Documento sem conteúdo legível';
  var AVISO_IMAGEM = '[imagem não convertida]';
  var MAX_COLUNAS_RETRATO = 8;
  var FONTE_MIN = 7;

  // ---------- utilidades ----------

  function decodificarEntidades(t) {
    return String(t)
      .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCodePoint(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCodePoint(parseInt(d, 10)); })
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }

  function limparTexto(html) {
    var t = String(html).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '');
    return decodificarEntidades(t).replace(/\s+/g, ' ').trim();
  }

  function base64ParaBytes(b64) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // ---------- Word ----------

  function imagensDoHtml(trecho) {
    var achadas = [], re = /<img\b[^>]*>/gi, m;
    while ((m = re.exec(trecho))) {
      var d = /\bsrc="data:image\/(png|jpe?g);base64,([^"]*)"/i.exec(m[0]);
      if (d) achadas.push({ tipo: 'imagem', formato: d[1].toLowerCase() === 'png' ? 'png' : 'jpg', dados: base64ParaBytes(d[2]) });
      else achadas.push({ tipo: 'paragrafo', texto: AVISO_IMAGEM }); // gif, emf, svg: o corretor precisa saber que faltou
    }
    return achadas;
  }

  function htmlParaBlocos(html) {
    var blocos = [], re = /<(h[1-6]|p|li|tr)\b[^>]*>([\s\S]*?)<\/\1>/gi, m;
    html = String(html == null ? '' : html);
    while ((m = re.exec(html))) {
      var tag = m[1].toLowerCase(), miolo = m[2], imagens = imagensDoHtml(miolo);
      if (tag === 'tr') {
        var celulas = [], rc = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi, c;
        while ((c = rc.exec(miolo))) celulas.push(limparTexto(c[1]));
        if (celulas.some(function (x) { return x; })) blocos.push({ tipo: 'linha', celulas: celulas });
      } else {
        var texto = limparTexto(miolo.replace(/<img\b[^>]*>/gi, ''));
        if (texto) blocos.push({ tipo: /^h/.test(tag) ? 'titulo' : 'paragrafo', texto: texto });
      }
      imagens.forEach(function (b) { blocos.push(b); });
    }
    return blocos;
  }

  // ---------- Excel ----------

  function planilhaParaBlocos(linhas) {
    var blocos = [];
    (linhas || []).forEach(function (l) {
      var celulas = (l || []).map(function (c) { return c == null ? '' : String(c); });
      if (celulas.some(function (c) { return c.trim() !== ''; })) blocos.push({ tipo: 'linha', celulas: celulas });
    });
    return blocos;
  }

  // ---------- PowerPoint ----------

  function resolverAlvo(alvo) {
    var partes = ('ppt/slides/' + alvo).split('/'), saida = [];
    partes.forEach(function (p) {
      if (p === '..') saida.pop();
      else if (p !== '.' && p !== '') saida.push(p);
    });
    return saida.join('/');
  }

  function pptxParaBlocos(JSZip, bytes) {
    return JSZip.loadAsync(bytes).then(function (zip) {
      var slides = [];
      zip.forEach(function (caminho) {
        var m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(caminho);
        if (m) slides.push({ n: parseInt(m[1], 10), caminho: caminho });
      });
      slides.sort(function (a, b) { return a.n - b.n; });

      var blocos = [];
      return slides.reduce(function (cadeia, s) {
        return cadeia.then(function () {
          return zip.file(s.caminho).async('string').then(function (xml) {
            blocos.push({ tipo: 'titulo', texto: 'Slide ' + s.n });
            var rp = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g, p;
            while ((p = rp.exec(xml))) {
              var texto = '', rt = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g, t;
              while ((t = rt.exec(p[1]))) texto += decodificarEntidades(t[1]);
              texto = texto.replace(/\s+/g, ' ').trim();
              if (texto) blocos.push({ tipo: 'paragrafo', texto: texto });
            }
            var relCam = 'ppt/slides/_rels/slide' + s.n + '.xml.rels';
            var rel = zip.file(relCam);
            if (!rel) return;
            return rel.async('string').then(function (relXml) {
              var alvos = [], rr = /<Relationship\b[^>]*>/g, r;
              while ((r = rr.exec(relXml))) {
                if (!/relationships\/image"/.test(r[0])) continue;
                var alvo = /Target="([^"]+)"/.exec(r[0]);
                var ext = alvo && /\.(png|jpe?g)$/i.exec(alvo[1]);
                alvos.push(ext ? { caminho: resolverAlvo(alvo[1]), formato: ext[1].toLowerCase() === 'png' ? 'png' : 'jpg' } : { semFormato: true });
              }
              return alvos.reduce(function (c2, a) {
                return c2.then(function () {
                  if (a.semFormato) { blocos.push({ tipo: 'paragrafo', texto: AVISO_IMAGEM }); return; }
                  var arq = zip.file(a.caminho);
                  if (!arq) return;
                  return arq.async('uint8array').then(function (dados) {
                    blocos.push({ tipo: 'imagem', formato: a.formato, dados: dados });
                  });
                });
              }, Promise.resolve());
            });
          });
        });
      }, Promise.resolve()).then(function () { return blocos; });
    });
  }

  // ---------- PDF ----------

  var RETRATO = [595.28, 841.89];
  var PAISAGEM = [841.89, 595.28];
  var MARGEM = 36;

  function quebrarTexto(fonte, tam, texto, max) {
    var linhas = [], atual = '';
    seguroWinAnsi(texto).split(' ').forEach(function (p) {
      var teste = atual ? atual + ' ' + p : p;
      if (fonte.widthOfTextAtSize(teste, tam) <= max) { atual = teste; return; }
      if (atual) { linhas.push(atual); atual = ''; }
      // palavra maior que a linha: parte por caracteres
      while (p.length > 1 && fonte.widthOfTextAtSize(p, tam) > max) {
        // busca binaria do maior trecho que cabe (palavras gigantes)
        var lo = 1, hi = Math.min(p.length - 1, Math.ceil(max / (tam * 0.2)) + 1);
        while (lo < hi) {
          var meio = Math.ceil((lo + hi) / 2);
          if (fonte.widthOfTextAtSize(p.slice(0, meio), tam) <= max) lo = meio; else hi = meio - 1;
        }
        var n = lo;
        linhas.push(p.slice(0, n));
        p = p.slice(n);
      }
      atual = p;
    });
    linhas.push(atual);
    return linhas;
  }

  function blocosParaPdf(PDFLib, blocos) {
    blocos = blocos || [];
    return PDFLib.PDFDocument.create().then(function (doc) {
      return Promise.all([
        doc.embedFont(PDFLib.StandardFonts.Helvetica),
        doc.embedFont(PDFLib.StandardFonts.HelveticaBold)
      ]).then(function (fontes) {
        var normal = fontes[0], negrito = fontes[1];
        var pagina = null, y = 0, vazia = true;
        var preto = PDFLib.rgb(0.17, 0.19, 0.2), cinza = PDFLib.rgb(0.55, 0.57, 0.58);

        function largUtil() { return pagina.getWidth() - 2 * MARGEM; }
        function novaPagina(tam) {
          pagina = doc.addPage(tam);
          y = pagina.getHeight() - MARGEM;
          vazia = true;
        }
        function garantir(altura, tam) {
          if (!pagina) { novaPagina(tam || RETRATO); return; }
          if (y - altura < MARGEM && !vazia) novaPagina([pagina.getWidth(), pagina.getHeight()]);
        }
        function paisagem() { return pagina && pagina.getWidth() > pagina.getHeight(); }

        // colunas por tabela: maximo de celulas entre linhas consecutivas
        var colunas = [], i = 0;
        while (i < blocos.length) {
          if (blocos[i].tipo !== 'linha') { i++; continue; }
          var j = i, max = 0;
          while (j < blocos.length && blocos[j].tipo === 'linha') { max = Math.max(max, blocos[j].celulas.length); j++; }
          for (var k = i; k < j; k++) colunas[k] = max;
          i = j;
        }

        function desenharTextoLinhas(linhas, fonte, tam, cor) {
          var alt = tam * 1.35;
          linhas.forEach(function (l) {
            garantir(alt);
            y -= alt;
            pagina.drawText(l, { x: MARGEM, y: y + tam * 0.25, size: tam, font: fonte, color: cor });
            vazia = false;
          });
        }

        function desenharLinhaTabela(celulas, n) {
          if (!pagina || (n > MAX_COLUNAS_RETRATO && !paisagem())) {
            if (pagina && !vazia) novaPagina(PAISAGEM);
            else if (pagina) { pagina.setSize(PAISAGEM[0], PAISAGEM[1]); y = PAISAGEM[1] - MARGEM; }
            else novaPagina(PAISAGEM);
          }
          var larg = largUtil() / n;
          var tam = Math.max(FONTE_MIN, Math.min(9, larg / 6));
          var alt = tam * 1.25, maxLinhas = 1, quebras = [];
          for (var c = 0; c < n; c++) {
            var q = quebrarTexto(normal, tam, celulas[c] || '', larg - 4);
            quebras.push(q);
            maxLinhas = Math.max(maxLinhas, q.length);
          }
          // linha mais alta que a pagina: desenha o que cabe e continua adiante
          var deslocamento = 0;
          while (deslocamento < maxLinhas) {
            var cabem = Math.floor((y - MARGEM) / alt);
            var tamPag = [pagina.getWidth(), pagina.getHeight()];
            if (cabem < 1 && !vazia) { novaPagina(tamPag); continue; }
            // linha curta que cabe numa pagina inteira nao se parte: vai para a proxima
            if (deslocamento === 0 && cabem < maxLinhas && !vazia && maxLinhas * alt + 4 <= pagina.getHeight() - 2 * MARGEM) {
              novaPagina(tamPag);
              continue;
            }
            var levar = Math.min(maxLinhas - deslocamento, Math.max(1, cabem));
            var topo = y;
            for (var c2 = 0; c2 < n; c2++) {
              quebras[c2].slice(deslocamento, deslocamento + levar).forEach(function (l, idx) {
                pagina.drawText(l, { x: MARGEM + c2 * larg + 2, y: topo - (idx + 1) * alt + tam * 0.25, size: tam, font: normal, color: preto });
              });
            }
            y = topo - levar * alt - 2;
            pagina.drawLine({ start: { x: MARGEM, y: y + 1 }, end: { x: MARGEM + largUtil(), y: y + 1 }, thickness: 0.3, color: cinza });
            vazia = false;
            deslocamento += levar;
            if (deslocamento < maxLinhas) novaPagina(tamPag);
          }
        }

        function desenharImagem(b) {
          var img;
          return (b.formato === 'png' ? doc.embedPng(b.dados) : doc.embedJpg(b.dados)).then(function (i2) {
            img = i2;
          }).catch(function () { img = null; }).then(function () {
            if (!pagina) novaPagina(RETRATO);
            if (!img) { desenharTextoLinhas([seguroWinAnsi(AVISO_IMAGEM)], normal, 10, cinza); return; }
            var maxL = largUtil(), maxA = pagina.getHeight() - 2 * MARGEM;
            var esc = Math.min(1, maxL / img.width, maxA / img.height);
            var w = img.width * esc, h = img.height * esc;
            garantir(h + 6);
            y -= h;
            pagina.drawImage(img, { x: MARGEM, y: y, width: w, height: h });
            y -= 6;
            vazia = false;
          });
        }

        return blocos.reduce(function (cadeia, b, idx) {
          return cadeia.then(function () {
            if (b.tipo === 'imagem') return desenharImagem(b);
            if (b.tipo === 'linha') { desenharLinhaTabela(b.celulas || [], colunas[idx]); return; }
            if (!pagina) novaPagina(RETRATO);
            if (b.tipo === 'titulo') {
              y -= 6;
              desenharTextoLinhas(quebrarTexto(negrito, 14, b.texto, largUtil()), negrito, 14, preto);
              y -= 2;
            } else {
              desenharTextoLinhas(quebrarTexto(normal, 10, b.texto, largUtil()), normal, 10, preto);
              y -= 4;
            }
          });
        }, Promise.resolve()).then(function () {
          if (!pagina) {
            novaPagina(RETRATO);
            desenharTextoLinhas([AVISO_VAZIO], normal, 11, cinza);
          }
          return doc.save();
        });
      });
    });
  }

  var API = {
    htmlParaBlocos: htmlParaBlocos,
    planilhaParaBlocos: planilhaParaBlocos,
    pptxParaBlocos: pptxParaBlocos,
    blocosParaPdf: blocosParaPdf
  };

  if (noNode) module.exports = API;
  else raiz.DocConversao = API;
})(this);
