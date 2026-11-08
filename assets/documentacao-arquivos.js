/* ============================================================
   DOCUMENTACAO DO CLIENTE - entrada de arquivos
   ------------------------------------------------------------
   Deteccao de tipo pelos bytes, fila de leitura (um trabalho por
   vez), avaliacao de qualidade da foto e o orquestrador `processar`,
   que recebe as dependencias de navegador por parametro para poder
   ser testado no Node. Nenhum texto lido (OCR) sai daqui.
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var noNode = typeof module !== 'undefined' && module.exports;
  var Leitura = noNode ? require('./documentacao-leitura.js') : raiz.DocLeitura;

  var LIMITES = { arquivoBytes: 41943040, paginasPorPasta: 150 };
  var OCR_PAGINAS = 2;
  var OCR_TIMEOUT_MS = 60000;
  var CONFIANCA_BOA = 0.6;

  // ---------- tipo pelos bytes ----------

  function comeca(bytes, assinatura, deslocamento) {
    var off = deslocamento || 0;
    if (bytes.length < off + assinatura.length) return false;
    for (var i = 0; i < assinatura.length; i++) if (bytes[off + i] !== assinatura[i]) return false;
    return true;
  }
  function ascii(s) {
    var o = [];
    for (var i = 0; i < s.length; i++) o.push(s.charCodeAt(i));
    return o;
  }
  var MARCAS_HEIC = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];

  function detectarTipo(nome, bytes) {
    if (!bytes || !bytes.length) return 'vazio';
    if (comeca(bytes, ascii('%PDF'))) return 'pdf';
    if (comeca(bytes, [0xFF, 0xD8, 0xFF])) return 'jpg';
    if (comeca(bytes, [0x89, 0x50, 0x4E, 0x47])) return 'png';
    if (comeca(bytes, ascii('RIFF')) && comeca(bytes, ascii('WEBP'), 8)) return 'webp';
    if (comeca(bytes, ascii('ftyp'), 4)) {
      for (var i = 0; i < MARCAS_HEIC.length; i++) if (comeca(bytes, ascii(MARCAS_HEIC[i]), 8)) return 'heic';
    }
    if (comeca(bytes, [0xD0, 0xCF, 0x11, 0xE0])) return 'antigo';
    if (comeca(bytes, [0x50, 0x4B, 0x03, 0x04])) {
      var m = /\.(docx|xlsx|pptx)$/i.exec(String(nome || ''));
      return m ? m[1].toLowerCase() : 'desconhecido';
    }
    return 'desconhecido';
  }

  // ---------- lote ----------

  function ehPdf(f) { return /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf'; }

  // PDF pode ser uma pasta salva: a decisao de retomar vem antes dos demais arquivos do lote
  function separarLote(lista) {
    return {
      pdfs: lista.filter(ehPdf),
      outros: lista.filter(function (f) { return !ehPdf(f); })
    };
  }

  // ---------- fila ----------

  function criarFila() {
    var pendentes = [], rodando = false;

    function proximo() {
      if (rodando || !pendentes.length) return;
      var t = pendentes.shift();
      rodando = true;
      var p;
      try { p = Promise.resolve(t.fn()); } catch (e) { p = Promise.reject(e); }
      p.then(t.resolve, t.reject).then(function () { rodando = false; proximo(); });
    }

    return {
      adicionar: function (id, fn) {
        var pr = new Promise(function (resolve, reject) {
          pendentes.push({ id: id, fn: fn, resolve: resolve, reject: reject });
          proximo();
        });
        pr.catch(function () {}); // cancelamento nao vira erro nao tratado
        return pr;
      },
      cancelar: function (id) {
        pendentes = pendentes.filter(function (t) {
          if (t.id !== id) return true;
          t.reject(new Error('cancelado'));
          return false;
        });
      },
      tamanho: function () { return pendentes.length + (rodando ? 1 : 0); }
    };
  }

  // ---------- qualidade ----------

  // media de cinza, variancia do Laplaciano (nitidez) e menor lado
  function avaliarQualidade(img) {
    var l = img.largura, a = img.altura, c = img.cinza, out = [];
    if (Math.min(l, a) < 700) out.push('pequena');
    if (!c || !c.length || l < 3 || a < 3) return out;

    var soma = 0, n = Math.min(c.length, l * a);
    for (var i = 0; i < n; i++) soma += c[i];
    var media = soma / n;
    if (media < 70) out.push('escura');
    else if (media > 235) out.push('estourada');

    var linhas = Math.min(a, Math.floor(c.length / l));
    var s = 0, s2 = 0, k = 0;
    for (var y = 1; y < linhas - 1; y++) {
      for (var x = 1; x < l - 1; x++) {
        var p = y * l + x;
        var lap = 4 * c[p] - c[p - 1] - c[p + 1] - c[p - l] - c[p + l];
        s += lap; s2 += lap * lap; k++;
      }
    }
    if (k) {
      var m = s / k, variancia = s2 / k - m * m;
      if (variancia < 60) out.push('borrada');
    }
    return out;
  }

  var TEXTOS = {
    escura: ['Foto escura', 'Tire de novo perto de uma janela ou com a luz do ambiente acesa, sem sombra sobre o papel.'],
    estourada: ['Foto com muito brilho', 'Tire de novo longe de luz direta e sem o flash, para o papel não refletir.'],
    borrada: ['Foto tremida ou fora de foco', 'Tire de novo com o celular apoiado, esperando o foco ajustar antes de fotografar.'],
    pequena: ['Foto pequena demais', 'Tire de novo mais perto do documento, ou envie a imagem original sem reduzir.']
  };

  function mensagemQualidade(problemas, nome, corteProvavel) {
    problemas = problemas || [];
    for (var i = 0; i < problemas.length; i++) {
      var t = TEXTOS[problemas[i]];
      if (t) return { titulo: t[0] + ' em ' + nome, texto: t[1] };
    }
    if (corteProvavel) {
      return {
        titulo: 'A foto de ' + nome + ' pode estar cortada',
        texto: 'Não achei campos que costumam aparecer nesse documento. Confira se a folha inteira está na foto.'
      };
    }
    return null;
  }

  // false sugere que a foto cortou parte do documento
  function camposEsperados(tipo, campos) {
    campos = campos || {};
    var comp = campos.competencias && campos.competencias.length;
    if (tipo === 'holerite' || tipo === 'prolabore') return !!(comp && campos.rendaBruta);
    if (tipo === 'extrato') return !!comp;
    if (tipo === 'cnh' || tipo === 'rg' || tipo === 'cpf') return !!(campos.cpf || campos.rg || campos.nome);
    if (tipo === 'resid') return !!(campos.endereco || campos.dataEmissao);
    return true;
  }

  // ---------- processar ----------

  function paginaBase(arquivo, formato, indice, somenteImagem) {
    return { arquivo: arquivo, formato: formato, indice: indice, rotacao: 0, envolvida: false, somenteImagem: somenteImagem };
  }
  function resultado(erro, extra) {
    var r = { paginas: [], leitura: { tipo: null, confianca: 0, campos: {} }, qualidade: { problemas: [], corteProvavel: false, mensagem: null }, erro: erro };
    if (extra) for (var k in extra) r[k] = extra[k];
    return r;
  }

  // falha ou tempo esgotado viram texto vazio; no tempo esgotado o trabalho e cancelado (deps.cancelarOcr)
  // para nao deixar o reconhecimento preso no mesmo worker e travar as paginas seguintes
  function ocrSeguro(deps, jpeg) {
    var ms = deps.tempoOcrMs || OCR_TIMEOUT_MS;
    return new Promise(function (resolve) {
      var fim = false;
      var t = setTimeout(function () {
        if (fim) return;
        fim = true;
        try { if (deps.cancelarOcr) deps.cancelarOcr(); } catch (e) { /* cancelar e melhor esforco */ }
        resolve('');
      }, ms);
      function acabar(v) { if (fim) return; fim = true; clearTimeout(t); resolve(v); }
      try {
        Promise.resolve(deps.ocr(jpeg)).then(function (x) { acabar(String(x || '')); }, function () { acabar(''); });
      } catch (e) { acabar(''); }
    });
  }

  function ler(texto, hojeISO) {
    var cl = Leitura.classificar(texto);
    var campos = cl.tipo ? Leitura.extrairCampos(texto, cl.tipo, hojeISO) : {};
    return { tipo: cl.tipo, confianca: cl.confianca, campos: campos };
  }

  function fechar(entrada, paginas, textos, imagemParaQualidade, hojeISO) {
    var leitura = ler(textos.join('\n'), hojeISO);
    var problemas = imagemParaQualidade ? avaliarQualidade(imagemParaQualidade) : [];
    var corte = !!(imagemParaQualidade && leitura.tipo && leitura.confianca >= CONFIANCA_BOA && !camposEsperados(leitura.tipo, leitura.campos));
    return resultado(null, {
      paginas: paginas,
      leitura: leitura,
      qualidade: { problemas: problemas, corteProvavel: corte, mensagem: mensagemQualidade(problemas, entrada.nome, corte) }
    });
  }

  function processarImagem(entrada, deps, hojeISO, tipo) {
    return Promise.resolve().then(function () { return deps.normalizarImagem(entrada.bytes); }).then(function (img) {
      var id = deps.registrarArquivo(img.bytes);
      var paginas = [paginaBase(id, 'jpg', 0, true)];
      return ocrSeguro(deps, img.bytes).then(function (texto) { return fechar(entrada, paginas, [texto], img, hojeISO); });
    }, function () {
      return resultado(tipo === 'heic' ? 'heic' : 'corrompido');
    });
  }

  function processarPdf(entrada, bytes, deps, hojeISO) {
    return Promise.resolve().then(function () { return deps.abrirPdf(bytes, entrada.senha); }).then(function (pdf) {
      var n = Math.min(pdf.paginas, LIMITES.paginasPorPasta);
      var raster = !!pdf.criptografado;
      var idPdf = raster ? null : deps.registrarArquivo(bytes);
      var paginas = [], textos = [], semTexto = [], seq = Promise.resolve();
      var imagemQualidade = null;

      function paginaI(i) {
        return Promise.resolve(pdf.texto(i)).catch(function () { return ''; }).then(function (t) {
          t = String(t || '');
          var temTexto = t.replace(/\s+/g, '').length >= 20;
          if (raster) {
            return Promise.resolve(pdf.renderizar(i, 2000, 0.85)).then(function (jpeg) {
              paginas.push(paginaBase(deps.registrarArquivo(jpeg), 'jpg', 0, true));
              if (temTexto) textos.push(t); else if (i < OCR_PAGINAS) semTexto.push(jpeg);
            });
          }
          paginas.push(paginaBase(idPdf, 'pdf', i, !temTexto));
          if (temTexto) textos.push(t);
          else if (i < OCR_PAGINAS) semTexto.push(i);
        });
      }
      for (var i = 0; i < n; i++) (function (k) { seq = seq.then(function () { return paginaI(k); }); })(i);

      return seq.then(function () {
        var ocrSeq = Promise.resolve();
        semTexto.forEach(function (item) {
          ocrSeq = ocrSeq.then(function () {
            var jpeg = typeof item === 'number' ? Promise.resolve(pdf.renderizar(item, 2000, 0.85)) : Promise.resolve(item);
            return jpeg.then(function (j) { return ocrSeguro(deps, j); }, function () { return ''; })
              .then(function (t) { if (t) textos.push(t); });
          });
        });
        return ocrSeq;
      }).then(function () {
        var primeiraImagem = -1;
        for (var k = 0; k < paginas.length; k++) if (paginas[k].somenteImagem) { primeiraImagem = k; break; }
        if (primeiraImagem < 0) return null;
        return Promise.resolve(pdf.cinza(primeiraImagem)).catch(function () { return null; });
      }).then(function (cinza) {
        imagemQualidade = cinza;
        return fechar(entrada, paginas, textos, imagemQualidade, hojeISO);
      });
    }).catch(function (e) {
      return resultado(e && (e.codigo === 'senha' || e.name === 'PasswordException') ? 'senha' : 'corrompido');
    });
  }

  function processar(entrada, deps, hojeISO) {
    var bytes = entrada.bytes;
    var tipo = detectarTipo(entrada.nome, bytes);
    if (tipo === 'vazio') return Promise.resolve(resultado(tipo));
    if (bytes.length > LIMITES.arquivoBytes) return Promise.resolve(resultado('grande'));
    if (tipo === 'antigo' || tipo === 'desconhecido') return Promise.resolve(resultado(tipo));

    if (tipo === 'pdf') return processarPdf(entrada, bytes, deps, hojeISO);
    if (tipo === 'docx' || tipo === 'xlsx' || tipo === 'pptx') {
      return Promise.resolve().then(function () { return deps.converter(tipo, bytes); }).then(function (pdfBytes) {
        return processarPdf(entrada, pdfBytes, deps, hojeISO);
      }, function () { return resultado('corrompido'); });
    }
    return processarImagem(entrada, deps, hojeISO, tipo);
  }

  var API = {
    LIMITES: LIMITES,
    detectarTipo: detectarTipo,
    ehPdf: ehPdf,
    separarLote: separarLote,
    criarFila: criarFila,
    avaliarQualidade: avaliarQualidade,
    mensagemQualidade: mensagemQualidade,
    camposEsperados: camposEsperados,
    processar: processar
  };

  if (noNode) module.exports = API;
  else raiz.DocArquivos = API;
})(this);
