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

  var LIMITES = { arquivoBytes: 41943040, paginasPorPasta: 150, paginasOcr: 6 };
  var TEXTO_CURTO = 1000; // a CNH digital traz ~440 letras genericas e os dados so na imagem
  var GIROS = [0, 90, 270, 180];
  var IDENTIDADES = { cnh: 1, rg: 1 };
  var LER_TUDO = { extrato: 1, holerite: 1, prolabore: 1 }; // o periodo pode estar em qualquer pagina
  var OCR_TIMEOUT_MS = 60000;
  var OCR_PARTIDA_MS = 180000; // baixar motor e idioma pode demorar no celular: conta a parte
  var CONFIANCA_BOA = 0.6;
  var TRATAR = true; // endireitar e tirar sombra na copia que vai ao leitor (medido em 2026-12-23)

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
    if (!/\.pdf$/i.test(String(nome || ''))) return 'desconhecido';
    for (var k = 1; k < Math.min(1024, bytes.length - 3); k++) if (comeca(bytes, ascii('%PDF'), k)) return 'pdf'; // sobra antes do cabecalho
    return 'corrompido';
  }

  // resumo do conteudo, so para reconhecer o mesmo arquivo na mesma sessao
  function impressao(bytes) {
    var a = 2166136261, b = 5381;
    for (var i = 0; i < bytes.length; i++) {
      a = Math.imul(a ^ bytes[i], 16777619);
      b = (Math.imul(b, 33) + bytes[i]) | 0;
    }
    return bytes.length + '-' + (a >>> 0) + '-' + (b >>> 0);
  }

  // ---------- texto do pdf.js ----------

  // o pdf.js marca o fim de cada linha em hasEOL; sem isso a leitura por rotulo nao acha inicio de linha
  function textoDosItens(itens) {
    return itens.map(function (it) { return it.str + (it.hasEOL ? '\n' : ' '); }).join('');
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
  // pagina de PDF e branca de proposito: "muito brilho" so vale para foto
  function avaliarQualidade(img, opcoes) {
    var l = img.largura, a = img.altura, c = img.cinza, out = [];
    if (Math.min(l, a) < 700) out.push('pequena');
    if (!c || !c.length || l < 3 || a < 3) return out;

    var soma = 0, n = Math.min(c.length, l * a);
    for (var i = 0; i < n; i++) soma += c[i];
    var media = soma / n;
    if (media < 70) out.push('escura');
    else if (media > 235 && !(opcoes && opcoes.paginaPdf)) out.push('estourada');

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

  // o texto do PDF dispensa ler a imagem? Identidade digital traz so frases gerais no texto e os dados na imagem
  function textoBasta(l) {
    if (!l.tipo) return false;
    return IDENTIDADES[l.tipo] ? !!(l.campos.nome && l.campos.cpf) : true;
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
    var r = { paginas: [], leitura: { tipo: null, confianca: 0, campos: {} }, qualidade: { problemas: [], corteProvavel: false, mensagem: null }, paginasNaoLidas: 0, giroSugerido: [], erro: erro };
    if (extra) for (var k in extra) r[k] = extra[k];
    return r;
  }

  // devolve {ok, valor}; nunca rejeita. Ao esgotar o tempo chama aoEsgotar e devolve ok=false
  function comTempo(trabalho, ms, aoEsgotar) {
    return new Promise(function (resolve) {
      var fim = false;
      var t = setTimeout(function () {
        if (fim) return;
        fim = true;
        try { aoEsgotar(); } catch (e) { /* cancelar e melhor esforco */ }
        resolve({ ok: false });
      }, ms);
      function acabar(ok, v) { if (fim) return; fim = true; clearTimeout(t); resolve({ ok: ok, valor: v }); }
      try {
        Promise.resolve(trabalho()).then(function (x) { acabar(true, x); }, function () { acabar(false); });
      } catch (e) { acabar(false); }
    });
  }

  function letras(linhas) { return linhas.reduce(function (n, l) { return n + l.texto.replace(/\s/g, '').length; }, 0); }
  function peso(linhas) { return linhas.reduce(function (n, l) { return n + l.texto.replace(/\s/g, '').length * l.confianca; }, 0); }
  function tipoSeguro(linhas) {
    return Leitura.classificar(linhas.map(function (l) { return l.texto; }).join('\n')).confianca >= Leitura.LIMIAR_SEGURO;
  }
  function linhasDoTexto(t) { return t.split('\n').map(function (x) { return { texto: x, confianca: 1 }; }); }

  // le a pagina e, se nada fez sentido, tenta girada; fica com a leitura de mais letras confiaveis.
  // {linhas, rotacao, segura}
  // deps.ocr devolve Linha[]; se o leitor ja se virou com a folha deitada, a lista traz `giro`, o que falta para endireitar
  function lerGirando(deps, jpeg, preferida, parou, anotar) {
    var ordem = [preferida].concat(GIROS.filter(function (g) { return g !== preferida; }));
    var melhor = { linhas: [], rotacao: preferida, segura: false };
    function tentar(k) {
      if (k === ordem.length || parou()) return melhor;
      return Promise.resolve(deps.ocr(jpeg, { rotacao: ordem[k], tratar: TRATAR })).then(function (ls) {
        ls = ls || [];
        var n = letras(ls), segura = tipoSeguro(ls);
        if (!k || peso(ls) > peso(melhor.linhas)) {
          melhor = { linhas: ls, rotacao: (ordem[k] + (ls.giro || 0)) % 360, segura: segura };
          anotar(melhor);
        }
        return segura || (n && peso(ls) / n >= Leitura.LIMIAR_LINHA) ? melhor : tentar(k + 1);
      });
    }
    return tentar(0);
  }

  // falha ou tempo esgotado viram leitura vazia; no tempo esgotado o trabalho e cancelado (deps.cancelarOcr)
  // (vale a melhor rotacao ja lida) para nao deixar o reconhecimento preso no mesmo worker e travar as paginas seguintes.
  // A partida do worker tem tempo proprio: o limite de reconhecimento so comeca com ele pronto
  // e vale para a pagina inteira, com todas as rotacoes
  function ocrSeguro(deps, jpeg, preferida) {
    var acabou = false, vazia = { linhas: [], rotacao: preferida, segura: false, naoLida: true }, parcial = vazia;
    if (deps.pulado && deps.pulado()) return Promise.resolve(Object.assign(vazia, { parar: true }));
    function cancelar() { acabou = true; if (deps.cancelarOcr) deps.cancelarOcr(); }
    var partida = deps.prepararOcr
      ? comTempo(function () { return deps.prepararOcr(); }, deps.tempoPartidaMs || OCR_PARTIDA_MS, cancelar)
      : Promise.resolve({ ok: true });
    return partida.then(function (p) {
      if (!p.ok) return Object.assign(vazia, { parar: true }); // nao tenta abrir o leitor de novo a cada pagina
      return comTempo(function () {
        return lerGirando(deps, jpeg, preferida, function () { return acabou; }, function (m) { if (!acabou) parcial = m; });
      }, deps.tempoOcrMs || OCR_TIMEOUT_MS, cancelar).then(function (r) { return r.ok ? r.valor : parcial; });
    });
  }

  function girosDe(leituras) {
    return leituras.filter(function (x) { return x.rotacao && x.segura; }).map(function (x) { return { pagina: x.pagina, rotacao: x.rotacao }; });
  }

  function fechar(entrada, paginas, linhas, imagemParaQualidade, hojeISO, extra) {
    var leitura = Leitura.lerLinhas(linhas, hojeISO);
    var problemas = imagemParaQualidade ? avaliarQualidade(imagemParaQualidade, extra) : [];
    var corte = !!(imagemParaQualidade && leitura.tipo && leitura.confianca >= CONFIANCA_BOA && !camposEsperados(leitura.tipo, leitura.campos));
    return resultado(null, {
      paginas: paginas,
      leitura: leitura,
      qualidade: { problemas: problemas, corteProvavel: corte, mensagem: mensagemQualidade(problemas, entrada.nome, corte) },
      paginasNaoLidas: extra.naoLidas || 0,
      giroSugerido: girosDe(extra.leituras)
    });
  }

  function processarImagem(entrada, deps, hojeISO, tipo) {
    return Promise.resolve().then(function () { return deps.normalizarImagem(entrada.bytes); }).then(function (img) {
      var id = deps.registrarArquivo(img.bytes);
      var paginas = [paginaBase(id, 'jpg', 0, true)];
      return ocrSeguro(deps, img.bytes, 0).then(function (l) {
        l.pagina = 0;
        return fechar(entrada, paginas, l.linhas, img, hojeISO, { leituras: [l], naoLidas: l.naoLida ? 1 : 0 });
      });
    }, function () {
      return resultado(tipo === 'heic' ? 'heic' : 'corrompido');
    });
  }

  function processarPdf(entrada, bytes, deps, hojeISO) {
    var aberto = null;
    function liberar() {
      try { if (aberto && aberto.fechar) aberto.fechar(); } catch (e) { /* so libera memoria */ }
      aberto = null;
    }
    return Promise.resolve().then(function () { return deps.abrirPdf(bytes, entrada.senha); }).then(function (pdf) {
      aberto = pdf;
      if (pdf.paginas > LIMITES.paginasPorPasta) return resultado('paginas');
      var n = pdf.paginas;
      var raster = !!pdf.criptografado;
      var idPdf = raster ? null : deps.registrarArquivo(bytes);
      var paginas = [], porPagina = [], aLer = [], leituras = [], naoLidas = 0, seq = Promise.resolve();

      function anotar(i, t, temTexto, jpeg) {
        porPagina[i] = temTexto ? linhasDoTexto(t) : [];
        aLer.push({ pagina: i, jpeg: jpeg, temTexto: temTexto, curta: t.length < TEXTO_CURTO });
      }
      function linhasAteAqui() { return [].concat.apply([], porPagina); }
      function tiposMisturados() {
        return Leitura.mistura(porPagina.map(function (p) { return p.map(function (l) { return l.texto; }).join('\n'); }));
      }
      function completo() {
        var l = Leitura.lerLinhas(linhasAteAqui(), hojeISO);
        return l.confianca >= Leitura.LIMIAR_SEGURO && !LER_TUDO[l.tipo] && camposEsperados(l.tipo, l.campos);
      }

      function paginaI(i) {
        return Promise.resolve(pdf.texto(i)).catch(function () { return ''; }).then(function (t) {
          t = String(t || '');
          var temTexto = t.replace(/\s+/g, '').length >= 20;
          if (raster) {
            return Promise.resolve(pdf.renderizar(i, 2000, 0.85)).then(function (jpeg) {
              paginas.push(paginaBase(deps.registrarArquivo(jpeg), 'jpg', 0, true));
              anotar(i, t, temTexto, jpeg);
            });
          }
          paginas.push(paginaBase(idPdf, 'pdf', i, !temTexto));
          anotar(i, t, temTexto, null);
        });
      }
      for (var i = 0; i < n; i++) (function (k) { seq = seq.then(function () { return paginaI(k); }); })(i);

      return seq.then(function () {
        var basta = textoBasta(Leitura.lerLinhas(linhasAteAqui(), hojeISO));
        // varios documentos juntos: o corretor vai separar, e cada parte e lida depois
        var fila = tiposMisturados().length ? [] : aLer.filter(function (x) { return !x.temTexto || (!basta && x.curta); });
        var preferida = 0;
        function proxima(k) {
          if (k === fila.length) return;
          if (k > 0 && completo()) return;
          if (k === LIMITES.paginasOcr) { naoLidas += fila.length - k; return; }
          var x = fila[k];
          return Promise.resolve(x.jpeg || pdf.renderizar(x.pagina, 2000, 0.85)).then(function (j) { return ocrSeguro(deps, j, preferida); }, function () { return null; }).then(function (l) {
            if (l && l.parar) { naoLidas += fila.length - k; return; }
            if (!l || l.naoLida) naoLidas++;
            else {
              if (l.segura) preferida = l.rotacao;
              l.pagina = x.pagina;
              leituras.push(l);
              porPagina[x.pagina] = porPagina[x.pagina].concat(l.linhas);
            }
            return proxima(k + 1);
          });
        }
        return proxima(0);
      }).then(function () {
        var primeiraImagem = -1;
        for (var k = 0; k < paginas.length; k++) if (paginas[k].somenteImagem) { primeiraImagem = k; break; }
        if (primeiraImagem < 0) return null;
        return Promise.resolve(pdf.cinza(primeiraImagem)).catch(function () { return null; });
      }).then(function (cinza) {
        var r = fechar(entrada, paginas, linhasAteAqui(), cinza, hojeISO, { paginaPdf: true, leituras: leituras, naoLidas: naoLidas });
        r.mistura = tiposMisturados();
        if (r.mistura.length) { // dados de um documento nao podem valer para a pasta inteira
          r.leitura = { tipo: null, confianca: 0, campos: {} };
          r.qualidade.corteProvavel = false;
        }
        return r;
      });
    }).catch(function (e) {
      return resultado(e && (e.codigo === 'senha' || e.name === 'PasswordException') ? 'senha' : 'corrompido');
    }).then(function (r) { liberar(); return r; });
  }

  function processar(entrada, deps, hojeISO) {
    var bytes = entrada.bytes;
    var tipo = detectarTipo(entrada.nome, bytes);
    if (tipo === 'vazio') return Promise.resolve(resultado(tipo));
    if (bytes.length > LIMITES.arquivoBytes) return Promise.resolve(resultado('grande'));
    if (tipo === 'antigo' || tipo === 'desconhecido' || tipo === 'corrompido') return Promise.resolve(resultado(tipo));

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
    impressao: impressao,
    textoDosItens: textoDosItens,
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
