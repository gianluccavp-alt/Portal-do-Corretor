/* ============================================================
   DOCUMENTACAO DO CLIENTE - montagem do PDF
   ------------------------------------------------------------
   Pagina(s) de resumo para o CCA (dados, pendencias, indice) e
   depois cada pagina de documento em A4, com rodape. Usa pdf-lib
   (recebido por parametro) e Helvetica, como o PDF do simulador.
   Layout do resumo: docs/design/documentacao-cliente/fonte/PDF-Resumo.dc.html
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md (secao 6)
   ============================================================ */
(function (raiz) {
  'use strict';

  var noNode = typeof module !== 'undefined' && module.exports;
  var Regras = noNode ? require('./documentacao-regras.js') : raiz.DocRegras;
  var Pasta = noNode ? require('./documentacao-pasta.js') : raiz.DocPasta;
  var Leitura = noNode ? require('./documentacao-leitura.js') : raiz.DocLeitura;

  var A4 = [595.28, 841.89];
  var FAIXA_RODAPE = 24;
  var LIMITE_BYTES = 10 * 1024 * 1024;

  var MARGEM_X = 36;
  var MARGEM_TOPO = 33;
  var MARGEM_DOC = 12;       // folga lateral e superior nas paginas de documento
  var ALTURA_LINHA_INDICE = 15;

  // cores (0-1) conforme PDF-Resumo.dc.html
  var COR = {
    vermelho: [228 / 255, 3 / 255, 43 / 255],
    titulo: [43 / 255, 48 / 255, 51 / 255],
    cinza: [92 / 255, 100 / 255, 103 / 255],
    cinzaClaro: [140 / 255, 146 / 255, 149 / 255],
    linha: [231 / 255, 233 / 255, 234 / 255],
    aviso: [255 / 255, 247 / 255, 230 / 255],
    avisoBorda: [244 / 255, 223 / 255, 178 / 255]
  };

  // pontos de codigo fora do Latin-1 que o WinAnsi tambem codifica
  var WINANSI_EXTRA = {
    0x20AC: 1, 0x201A: 1, 0x0192: 1, 0x201E: 1, 0x2026: 1, 0x2020: 1, 0x2021: 1, 0x02C6: 1,
    0x2030: 1, 0x0160: 1, 0x2039: 1, 0x0152: 1, 0x017D: 1, 0x2018: 1, 0x2019: 1, 0x201C: 1,
    0x201D: 1, 0x2022: 1, 0x2013: 1, 0x2014: 1, 0x02DC: 1, 0x2122: 1, 0x0161: 1, 0x203A: 1,
    0x0153: 1, 0x017E: 1, 0x0178: 1
  };

  // ---------- texto e nomes ----------

  function seguroWinAnsi(texto) {
    var out = '';
    var chars = Array.from(String(texto == null ? '' : texto));
    for (var i = 0; i < chars.length; i++) {
      var cp = chars[i].codePointAt(0);
      if (cp === 9 || cp === 10 || cp === 13) out += ' ';
      else if (cp < 32) out += ' ';
      else if (cp < 127) out += chars[i];
      else if (cp >= 160 && cp <= 255) out += chars[i];
      else if (WINANSI_EXTRA[cp]) out += chars[i];
      else out += '?';
    }
    return out;
  }

  function semAcento(s) {
    var t = String(s == null ? '' : s);
    if (t.normalize) t = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return t;
  }

  // so letras: acentos saem e qualquer digito (CPF, por exemplo) nunca entra no nome do arquivo
  function fatiaNome(s) {
    return semAcento(s).replace(/[^A-Za-z]+/g, ' ').trim().split(/\s+/).filter(Boolean).join('-');
  }

  function achar(lista, fn) {
    for (var i = 0; i < lista.length; i++) { if (fn(lista[i])) return lista[i]; }
    return null;
  }

  function tituloModalidade(estado) {
    var m = achar(Regras.MODALIDADES, function (x) { return x.id === estado.config.modalidade; });
    return m ? m.titulo : '';
  }

  function nomeArquivo(estado) {
    var nome = fatiaNome(estado.compradores[0] && estado.compradores[0].dados.nome).slice(0, 60).replace(/-+$/, '');
    var tabela = fatiaNome(tituloModalidade(estado));
    return 'Pasta-' + (nome || 'do-cliente') + (tabela ? '-' + tabela : '') + '.pdf';
  }

  function dataBR(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }

  function valorDado(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? dataBR(v) : String(v);
  }

  // ---------- ordem dos documentos ----------

  function mesBR(c) { var m = /^(\d{4})-(\d{2})/.exec(c); return m ? m[2] + '/' + m[1] : c; }

  // holerite e extrato dizem o mes; os demais, o nome do item
  function rotuloNoItem(d, item) {
    var t = d.leitura && d.leitura.tipo, cs = ((d.leitura && d.leitura.competencias) || []).slice().sort();
    if (!cs.length || (t !== 'holerite' && t !== 'prolabore' && t !== 'extrato')) return item.titulo;
    var r = Leitura.rotuloOrigem(t);
    return r.charAt(0).toUpperCase() + r.slice(1) + ' de ' + mesBR(cs[0]) + (cs.length > 1 ? ' a ' + mesBR(cs[cs.length - 1]) : '');
  }

  // entradas {doc, rotulo} na ordem do PDF; compartilhado so uma vez, sem item por ultimo.
  // Nenhum documento com paginas fica de fora, mesmo que o item dele nao exista no checklist
  function entradasOrdenadas(estado, hojeISO) {
    var vistos = {}, lista = [], semItem = 0;
    function semClassificar(d) {
      if (vistos[d.id] || d.processando || !d.paginas || !d.paginas.length) return;
      vistos[d.id] = 1;
      semItem++;
      lista.push({ doc: d, rotulo: Pasta.rotuloNaoClassificado(semItem) });
    }
    Pasta.checklist(estado, hojeISO).forEach(function (g) {
      g.itens.forEach(function (it) {
        it.documentos.forEach(function (d) {
          if (vistos[d.id]) return;
          vistos[d.id] = 1;
          var quem = d.compradores.length > 1
            ? 'Comprador ' + d.compradores.map(function (i) { return i + 1; }).join(' e ')
            : 'Comprador ' + (g.comprador + 1);
          lista.push({ doc: d, rotulo: quem + ' · ' + rotuloNoItem(d, it.item) });
        });
      });
    });
    Pasta.outrosDocumentos(estado).forEach(function (d, n) {
      if (vistos[d.id] || !d.paginas || !d.paginas.length) return;
      vistos[d.id] = 1;
      var t = d.leitura && d.leitura.tipo ? Leitura.rotuloOrigem(d.leitura.tipo) : '';
      lista.push({ doc: d, rotulo: t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Outro documento ' + (n + 1) });
    });
    Pasta.aClassificar(estado).forEach(semClassificar);
    estado.documentos.forEach(semClassificar);
    return lista;
  }

  function ordemDocumentos(estado, hojeISO) {
    return entradasOrdenadas(estado, hojeISO).map(function (x) { return x.doc; });
  }

  // ---------- geometria ----------

  function norm(r) { return ((Math.round(r || 0) % 360) + 360) % 360; }

  // canto inferior esquerdo do retangulo efetivo (x, y), escala e; embedPage ignora /Rotate,
  // entao a rotacao e refeita aqui em volta do ponto de ancoragem
  function posicionar(srcL, srcA, rot, x, y, e) {
    var r = norm(rot);
    if (r === 90) return { x: x, y: y + e * srcL, rotate: -90 };
    if (r === 180) return { x: x + e * srcL, y: y + e * srcA, rotate: -180 };
    if (r === 270) return { x: x + e * srcA, y: y, rotate: -270 };
    return { x: x, y: y, rotate: 0 };
  }

  // ---------- resumo ----------

  function rotulosPerfil(perfil) {
    if (perfil === 'aut') return { atividade: 'Atividade', inicio: 'Início' };
    if (perfil === 'emp' || perfil === 'pj') return { atividade: 'Empresa', inicio: 'Início' };
    return { atividade: 'Empregador', inicio: 'Admissão' };
  }

  function linhasComprador(estado, i) {
    var c = estado.compradores[i], cfg = estado.config.compradores[i] || {}, d = c.dados || {};
    var perfil = achar(Regras.PERFIS, function (p) { return p.id === cfg.perfil; });
    var civil = achar(Regras.CIVIS, function (p) { return p.id === cfg.civil; });
    var rot = rotulosPerfil(cfg.perfil);
    return [
      ['Nome', valorDado(d.nome)],
      ['CPF', valorDado(d.cpf)],
      ['RG', valorDado(d.rg)],
      ['Nascimento', valorDado(d.nascimento)],
      ['Estado civil', civil ? civil.titulo : ''],
      ['Telefone', valorDado(d.telefone)],
      ['E-mail', valorDado(d.email)],
      ['Endereço', valorDado(d.endereco)],
      ['Perfil de renda', perfil ? perfil.titulo : ''],
      [rot.atividade, valorDado(d.empregador)],
      ['Renda bruta', valorDado(d.rendaBruta)],
      [rot.inicio, valorDado(d.admissao)]
    ];
  }

  function tituloResumo(estado) {
    var n = estado.compradores.map(function (c) { return String(c.dados.nome || '').trim(); });
    if (estado.compradores.length > 1) {
      return (n[0] || 'Comprador 1') + ' e ' + (n[1] || '2º comprador');
    }
    return n[0] || 'Cliente sem nome';
  }

  function textoPaginas(ini, fim) {
    if (ini === fim) return 'pág. ' + ini;
    if (fim === ini + 1) return 'pág. ' + ini + ' e ' + fim;
    return 'pág. ' + ini + ' a ' + fim;
  }

  function dataHoje(hojeISO) { return dataBR(hojeISO); }

  // quebra o valor em ate 2 linhas (palavra maior que a linha e partida); so corta com "..." se passar de 2.
  // max1 vale para a 1a linha (ao lado do rotulo); max2 para a 2a (largura toda), por padrao igual a max1
  function quebrarValor(fonte, tam, texto, max1, max2) {
    if (max2 == null) max2 = max1;
    var t = seguroWinAnsi(texto), larg = function (x) { return fonte.widthOfTextAtSize(x, tam); };
    var limite = function (n) { return n === 0 ? max1 : max2; };
    var linhas = [], atual = '';
    t.split(' ').forEach(function (p) {
      var teste = atual ? atual + ' ' + p : p;
      if (larg(teste) <= limite(linhas.length)) { atual = teste; return; }
      if (atual) { linhas.push(atual); atual = ''; }
      // palavra maior que a linha: parte por caracteres
      while (larg(p) > limite(linhas.length) && p.length > 1) {
        var n = p.length - 1;
        while (n > 1 && larg(p.slice(0, n)) > limite(linhas.length)) n--;
        linhas.push(p.slice(0, n));
        p = p.slice(n);
      }
      atual = p;
    });
    if (atual) linhas.push(atual);
    if (linhas.length > 2) {
      var resto = linhas.slice(1).join(' ');
      while (resto.length > 1 && larg(resto + '...') > max2) resto = resto.slice(0, -1);
      linhas = [linhas[0], resto + '...'];
    }
    return linhas;
  }

  // ---------- mapa da pasta (retomar pasta parcial) ----------

  var NOME_MAPA = 'PortalDocCliente';
  var NIVEIS = [{ maxLado: 2000, q: 0.82 }, { maxLado: 1600, q: 0.72 }, { maxLado: 1300, q: 0.6 }];

  function copiaJson(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  function soTexto(o) {
    var out = {};
    Object.keys(o || {}).forEach(function (k) { if (typeof o[k] === 'string') out[k] = o[k]; });
    return out;
  }

  // o nome do arquivo pode trazer CPF ou telefone: no mapa vai sem digitos
  function nomeSemDigitos(nome) {
    if (!/\d/.test(String(nome == null ? '' : nome))) return nome;
    var m = /^(.*?)(\.[A-Za-z]{2,5})?$/.exec(String(nome == null ? '' : nome));
    var base = m[1].replace(/\d+/g, ' ').replace(/[\s.\-_]+/g, ' ').trim();
    return (base || 'Documento') + (m[2] || '');
  }

  // lista branca: so o que o Estado define entra no mapa; qualquer outra propriedade (texto lido, por exemplo) fica de fora
  function estadoParaMapa(estado) {
    var cfg = estado.config || {}, v = estado.venda || {};
    return {
      config: {
        modalidade: cfg.modalidade,
        compradores: (cfg.compradores || []).map(function (c) { return { perfil: c.perfil, civil: c.civil, fgts: c.fgts, informal: c.informal }; })
      },
      venda: { empreendimento: v.empreendimento || '', unidade: v.unidade || '', corretor: v.corretor || '' },
      compradores: estado.compradores.map(function (c) {
        return { dados: copiaJson(c.dados || {}), origem: soTexto(c.origem), origemDoc: soTexto(c.origemDoc) };
      }),
      documentos: estado.documentos.filter(function (d) { return !d.processando; }).map(function (d) {
        var l = d.leitura;
        var m = {
          id: d.id, nome: nomeSemDigitos(d.nome),
          paginas: (d.paginas || []).map(function (p) {
            return { formato: p.formato, indice: p.indice, rotacao: p.rotacao || 0, envolvida: !!p.envolvida, somenteImagem: !!p.somenteImagem };
          }),
          itemId: d.itemId == null ? null : d.itemId,
          compradores: (d.compradores || []).slice(),
          leitura: l ? {
            tipo: l.tipo, confianca: l.confianca, dataEmissao: l.dataEmissao,
            competencias: (l.competencias || []).slice(), nomeLido: l.nomeLido, temCpf: !!l.temCpf,
            campos: copiaJson(l.campos || {})
          } : null,
          confirmado: !!d.confirmado,
          qualidade: copiaJson(d.qualidade || []),
          processando: !!d.processando
        };
        // ausentes em pasta de versao anterior: seguem ausentes
        if (d.lugar) {
          m.lugar = String(d.lugar);
          m.tipoDefinido = !!d.tipoDefinido;
          m.divergencia = d.divergencia == null ? null : String(d.divergencia);
        }
        return m;
      })
    };
  }

  // devolve {estado, arquivos} ou null se o PDF nao traz um mapa valido
  function restaurar(PDFLib, bytes) {
    return PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true }).then(function (doc) {
      try {
        var cru = doc.catalog.lookup(PDFLib.PDFName.of(NOME_MAPA));
        if (!cru || typeof cru.decodeText !== 'function') return null;
        var mapa = JSON.parse(cru.decodeText());
        if (!mapa || mapa.v !== 1 || !mapa.estado || !Array.isArray(mapa.paginas) || !Array.isArray(mapa.estado.documentos)) return null;
        var nResumo = doc.getPageCount() - mapa.paginas.length;
        if (nResumo < 0) return null;
        var porId = {};
        var estado = mapa.estado;
        estado.documentos.forEach(function (d) { porId[d.id] = d; d.paginas = []; });
        for (var k = 0; k < mapa.paginas.length; k++) {
          var alvo = porId[mapa.paginas[k].docId];
          if (!alvo) return null;
          // a pagina ja leva a rotacao e o ajuste embutidos: nao gira nem recomprime de novo
          alvo.paginas.push({ arquivo: 'restaurado', formato: 'pdf', indice: nResumo + k, rotacao: 0, envolvida: true, somenteImagem: false });
        }
        // documento sem paginas (leitura interrompida) nao volta; reconfigurar anula item que nao existe mais
        estado.documentos = estado.documentos.filter(function (d) { return !d.processando && d.paginas.length > 0; });
        return { estado: Pasta.reconfigurar(estado, estado.config), arquivos: { restaurado: bytes } };
      } catch (e) {
        return null;
      }
    });
  }

  // ---------- limite de tamanho ----------

  function estimarBytes(estado, arquivos) {
    var vistos = {}, total = 0;
    estado.documentos.forEach(function (d) {
      d.paginas.forEach(function (p) {
        total += 2048;
        if (!vistos[p.arquivo]) {
          vistos[p.arquivo] = 1;
          total += arquivos[p.arquivo] ? arquivos[p.arquivo].length : 0;
        }
      });
    });
    return total;
  }

  function formatarMB(bytes) {
    return (bytes / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }

  // monta; se passar do limite, recomprime so as paginas de imagem, nivel a nivel, sempre a partir do original
  function comprimirAteCaber(PDFLib, entrada, recomprimir) {
    var original = entrada.arquivos || {};
    return montar(PDFLib, entrada).then(function (bytes) {
      if (bytes.length <= LIMITE_BYTES) return { bytes: bytes, nivel: null, excedeu: false };
      // cada pagina de imagem (arquivo + indice) e recomprimida uma vez e vira um arquivo de trabalho proprio
      var imagens = [], vistas = {};
      entrada.estado.documentos.forEach(function (d) {
        d.paginas.forEach(function (p) {
          var chave = p.arquivo + '#' + p.indice;
          if (p.somenteImagem && !vistas[chave]) { vistas[chave] = 1; imagens.push({ pagina: p, chave: chave }); }
        });
      });
      if (!imagens.length) return { bytes: bytes, nivel: null, excedeu: true };

      function nivel(n) {
        var trabalho = {};
        Object.keys(original).forEach(function (k) { trabalho[k] = original[k]; });
        var estado = copiaJson(entrada.estado);
        var seq = Promise.resolve();
        imagens.forEach(function (im) {
          seq = seq.then(function () { return recomprimir(im.pagina, n); }).then(function (novo) { trabalho[im.chave] = novo; });
        });
        return seq.then(function () {
          estado.documentos.forEach(function (d) {
            d.paginas.forEach(function (p) {
              if (!p.somenteImagem) return;
              p.arquivo = p.arquivo + '#' + p.indice;
              p.formato = 'jpg';
              p.indice = 0;
            });
          });
          var opcoes = {};
          Object.keys(entrada).forEach(function (k) { opcoes[k] = entrada[k]; });
          opcoes.estado = estado;
          opcoes.arquivos = trabalho;
          return montar(PDFLib, opcoes);
        }).then(function (b) {
          if (b.length <= LIMITE_BYTES || n === NIVEIS.length - 1) return { bytes: b, nivel: n, excedeu: b.length > LIMITE_BYTES };
          return nivel(n + 1);
        });
      }
      return nivel(0);
    });
  }

  // ---------- montagem ----------

  function montar(PDFLib, opcoes) {
    var estado = opcoes.estado, arquivos = opcoes.arquivos || {}, hojeISO = opcoes.hojeISO;
    var StandardFonts = PDFLib.StandardFonts, rgb = PDFLib.rgb, degrees = PDFLib.degrees;

    return PDFLib.PDFDocument.create().then(function (pdf) {
      return Promise.all([pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold)])
        .then(function (fs) { return corpo(pdf, fs[0], fs[1]); });
    });

    function cor(c) { return rgb(c[0], c[1], c[2]); }

    function largura(fonte, tam, t) { return fonte.widthOfTextAtSize(seguroWinAnsi(t), tam); }

    function cortar(fonte, tam, t, max) {
      t = seguroWinAnsi(t);
      if (fonte.widthOfTextAtSize(t, tam) <= max) return t;
      while (t.length > 1 && fonte.widthOfTextAtSize(t + '...', tam) > max) t = t.slice(0, -1);
      return t + '...';
    }

    function quebrar(fonte, tam, t, max) {
      var palavras = seguroWinAnsi(t).split(' '), linhas = [], atual = '';
      palavras.forEach(function (p) {
        var teste = atual ? atual + ' ' + p : p;
        if (!atual || fonte.widthOfTextAtSize(teste, tam) <= max) atual = teste;
        else { linhas.push(atual); atual = p; }
      });
      if (atual) linhas.push(atual);
      return linhas;
    }

    function corpo(pdf, regular, negrito) {
      var W = A4[0], H = A4[1];
      var entradas = entradasOrdenadas(estado, hojeISO).filter(function (x) { return x.doc.paginas.length > 0; });

      function texto(pg, t, x, y, tam, fonte, c) {
        pg.drawText(seguroWinAnsi(t), { x: x, y: y, size: tam, font: fonte, color: cor(c) });
      }
      function textoDireita(pg, t, xDir, y, tam, fonte, c) {
        texto(pg, t, xDir - largura(fonte, tam, t), y, tam, fonte, c);
      }
      function rodape(pg, esq, n, total) {
        var y = 11;
        pg.drawLine({ start: { x: MARGEM_X, y: FAIXA_RODAPE - 3 }, end: { x: W - MARGEM_X, y: FAIXA_RODAPE - 3 }, thickness: 0.5, color: cor(COR.linha) });
        var dir = 'Página ' + n + ' de ' + total;
        texto(pg, cortar(regular, 7, esq, W - 2 * MARGEM_X - largura(regular, 7, dir) - 12), MARGEM_X, y, 7, regular, COR.cinzaClaro);
        textoDireita(pg, dir, W - MARGEM_X, y, 7, regular, COR.cinzaClaro);
      }

      // ----- plano do resumo: quantas paginas e quantas linhas de indice em cada -----
      var pend = Pasta.linhasPendencias(estado, hojeISO);
      var largUtil = W - 2 * MARGEM_X;
      var linhasPend = [];
      pend.forEach(function (l) { quebrar(regular, 8.5, l, largUtil - 28).forEach(function (q, k) { linhasPend.push({ t: q, ponto: k === 0 }); }); });
      var umComprador = estado.compradores.length < 2;

      // alturas fixas do topo da pagina 1 (de cima para baixo)
      var yTopo = H - MARGEM_TOPO;
      var yFimCab = yTopo - 54;
      var yVenda = yFimCab - 16;                         // linha de rotulos
      var yBoxTopo = yVenda - 34;
      var altLinhaDado = 14.5, altLinhaExtra = 9.5;
      var maxValorBox = function (rotulo, larguraBox) { return larguraBox - 20 - largura(regular, 7.5, rotulo) - 10; };
      var larguraBox = umComprador ? largUtil : (largUtil - 12) / 2;
      // linhas de cada valor; a linha da tabela tem a altura do maior valor entre os compradores
      var valoresBox = estado.compradores.map(function (c, i) {
        return linhasComprador(estado, i).map(function (par) {
          var vazio = !par[1];
          return { rotulo: par[0], vazio: vazio, linhas: quebrarValor(vazio ? regular : negrito, 8.5, vazio ? 'A preencher' : par[1], maxValorBox(par[0], larguraBox), larguraBox - 20) };
        });
      });
      var alturasLinha = [];
      for (var q = 0; q < 12; q++) {
        var nq = 1;
        valoresBox.forEach(function (v) { nq = Math.max(nq, v[q].linhas.length); });
        alturasLinha.push(altLinhaDado + (nq - 1) * altLinhaExtra);
      }
      var altBox = 30 + alturasLinha.reduce(function (a, b) { return a + b; }, 0);
      var yBoxBase = yBoxTopo - altBox;
      var altPend = 30 + (linhasPend.length ? linhasPend.length * 11 : 12);
      var yPendTopo = yBoxBase - 14;
      var yPendBase = yPendTopo - altPend;
      var yIndiceTitulo = yPendBase - 22;
      var limiteBase = FAIXA_RODAPE + 14;
      var linhas1 = Math.max(0, Math.floor((yIndiceTitulo - 12 - limiteBase) / ALTURA_LINHA_INDICE));
      if (entradas.length && linhas1 < 3) linhas1 = 0;
      var yContTitulo = H - MARGEM_TOPO - 8;
      var linhasCont = Math.floor((yContTitulo - 12 - limiteBase) / ALTURA_LINHA_INDICE);

      var restantes = Math.max(0, entradas.length - linhas1);
      var nResumo = 1 + (restantes ? Math.ceil(restantes / linhasCont) : 0);

      // ----- numeracao das paginas dos documentos -----
      var proxima = nResumo + 1, totalDocs = 0, intervalos = [];
      entradas.forEach(function (x) {
        var ini = proxima, n = x.doc.paginas.length;
        intervalos.push([ini, ini + n - 1]);
        proxima += n;
        totalDocs += n;
      });
      var total = nResumo + totalDocs;

      // ----- paginas do resumo -----
      var paginasResumo = [];
      for (var r = 0; r < nResumo; r++) paginasResumo.push(pdf.addPage(A4));

      function linhaIndice(pg, k, y) {
        var x = entradas[k], iv = intervalos[k];
        var pags = textoPaginas(iv[0], iv[1]);
        var larg = largUtil - largura(negrito, 8.5, pags) - 12;
        texto(pg, cortar(regular, 8.5, x.rotulo, larg), MARGEM_X, y, 8.5, regular, COR.titulo);
        textoDireita(pg, pags, W - MARGEM_X, y, 8.5, negrito, COR.titulo);
        pg.drawLine({ start: { x: MARGEM_X, y: y - 4 }, end: { x: W - MARGEM_X, y: y - 4 }, thickness: 0.4, color: cor(COR.linha) });
      }

      var p1 = paginasResumo[0];
      // cabecalho
      texto(p1, 'PASTA DO CLIENTE', MARGEM_X, yTopo - 8, 8, negrito, COR.vermelho);
      var tam = 22, tit = seguroWinAnsi(tituloResumo(estado));
      var maxTit = largUtil - 130;
      while (tam > 13 && negrito.widthOfTextAtSize(tit, tam) > maxTit) tam -= 1;
      texto(p1, cortar(negrito, tam, tit, maxTit), MARGEM_X, yTopo - 34, tam, negrito, COR.titulo);
      textoDireita(p1, 'TABELA', W - MARGEM_X, yTopo - 8, 7, regular, COR.cinza);
      textoDireita(p1, tituloModalidade(estado), W - MARGEM_X, yTopo - 28, 16, negrito, COR.vermelho);
      p1.drawLine({ start: { x: MARGEM_X, y: yFimCab }, end: { x: W - MARGEM_X, y: yFimCab }, thickness: 1.5, color: cor(COR.titulo) });

      // dados da venda
      var venda = estado.venda || {};
      var colV = largUtil / 3;
      [['EMPREENDIMENTO', venda.empreendimento], ['UNIDADE', venda.unidade], ['CORRETOR', venda.corretor]].forEach(function (par, k) {
        var x = MARGEM_X + k * colV;
        texto(p1, par[0], x, yVenda, 7, regular, COR.cinza);
        texto(p1, cortar(negrito, 10, par[1] || 'A preencher', colV - 10), x, yVenda - 14, 10, negrito, par[1] ? COR.titulo : COR.cinzaClaro);
      });

      // compradores
      var gap = 12;
      estado.compradores.forEach(function (c, i) {
        var x0 = MARGEM_X + i * (larguraBox + gap);
        p1.drawRectangle({ x: x0, y: yBoxBase, width: larguraBox, height: altBox, borderColor: cor(COR.linha), borderWidth: 0.75 });
        texto(p1, 'Comprador ' + (i + 1), x0 + 10, yBoxTopo - 18, 10.5, negrito, COR.titulo);
        var yLinha = yBoxTopo - 38;
        valoresBox[i].forEach(function (par, k) {
          var y = yLinha;
          var fonteV = par.vazio ? regular : negrito;
          texto(p1, par.rotulo, x0 + 10, y, 7.5, regular, COR.cinza);
          par.linhas.forEach(function (ln, m) {
            textoDireita(p1, ln, x0 + larguraBox - 10, y - m * altLinhaExtra, 8.5, fonteV, par.vazio ? COR.cinzaClaro : COR.titulo);
          });
          var yDiv = y - 4.5 - (alturasLinha[k] - altLinhaDado);
          p1.drawLine({ start: { x: x0 + 10, y: yDiv }, end: { x: x0 + larguraBox - 10, y: yDiv }, thickness: 0.4, color: cor(COR.linha) });
          yLinha -= alturasLinha[k];
        });
      });

      // pendencias
      p1.drawRectangle({ x: MARGEM_X, y: yPendBase, width: largUtil, height: altPend, color: cor(COR.aviso), borderColor: cor(COR.avisoBorda), borderWidth: 0.75 });
      texto(p1, 'Pendências desta pasta', MARGEM_X + 10, yPendTopo - 18, 10.5, negrito, COR.titulo);
      if (!linhasPend.length) {
        texto(p1, 'Nenhuma pendência.', MARGEM_X + 10, yPendTopo - 33, 8.5, regular, COR.titulo);
      }
      linhasPend.forEach(function (l, k) {
        var y = yPendTopo - 33 - k * 11;
        if (l.ponto) texto(p1, '•', MARGEM_X + 12, y, 8.5, regular, COR.titulo);
        texto(p1, l.t, MARGEM_X + 22, y, 8.5, regular, COR.titulo);
      });

      // indice
      var k = 0;
      texto(p1, 'Documentos anexados', MARGEM_X, yIndiceTitulo, 10.5, negrito, COR.titulo);
      if (!entradas.length) texto(p1, 'Nenhum documento anexado ainda.', MARGEM_X, yIndiceTitulo - 16, 8.5, regular, COR.cinza);
      for (var a = 0; a < linhas1 && k < entradas.length; a++, k++) {
        linhaIndice(p1, k, yIndiceTitulo - 16 - a * ALTURA_LINHA_INDICE);
      }
      for (var pgI = 1; pgI < nResumo; pgI++) {
        var pc = paginasResumo[pgI];
        texto(pc, 'Documentos anexados (continuação)', MARGEM_X, yContTitulo, 10.5, negrito, COR.titulo);
        for (var b = 0; b < linhasCont && k < entradas.length; b++, k++) {
          linhaIndice(pc, k, yContTitulo - 16 - b * ALTURA_LINHA_INDICE);
        }
      }
      paginasResumo.forEach(function (pg, n) {
        rodape(pg, 'Gerado no Portal do Corretor em ' + dataHoje(hojeISO), n + 1, total);
      });

      // ----- paginas dos documentos, em sequencia -----
      var cacheImg = {}, cachePdf = {};
      var numero = nResumo;

      function imagem(pag) {
        var bytes = arquivos[pag.arquivo];
        if (!bytes) return Promise.reject(new Error('Arquivo ausente: ' + pag.arquivo));
        var chave = pag.arquivo + ':' + pag.formato;
        if (!cacheImg[chave]) cacheImg[chave] = pag.formato === 'png' ? pdf.embedPng(bytes) : pdf.embedJpg(bytes);
        return cacheImg[chave].then(function (img) { return { obj: img, l: img.width, a: img.height, rot: 0, ehPdf: false }; });
      }

      function paginaPdf(pag) {
        var bytes = arquivos[pag.arquivo];
        if (!bytes) return Promise.reject(new Error('Arquivo ausente: ' + pag.arquivo));
        if (!cachePdf[pag.arquivo]) {
          cachePdf[pag.arquivo] = PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        }
        return cachePdf[pag.arquivo].then(function (src) {
          var origem = src.getPage(pag.indice);
          if (pag.envolvida) tirarRodape(src, origem); // pagina retomada e girada: so o conteudo e reembutido
          var dim = origem.getSize(), rot = origem.getRotation().angle;
          // pagina em branco (sem Contents) nao pode ser embutida: sai uma folha vazia do mesmo tamanho
          if (!origem.node.Contents()) return { obj: null, l: dim.width, a: dim.height, rot: rot, ehPdf: true };
          return pdf.embedPages([origem]).then(function (emb) {
            return { obj: emb[0], l: emb[0].width, a: emb[0].height, rot: rot, ehPdf: true };
          });
        });
      }

      function desenhaPagina(entrada, pag) {
        if (pag.envolvida && !norm(pag.rotacao)) return paginaEnvolvida(entrada, pag);
        var fonte = pag.formato === 'pdf' ? paginaPdf(pag) : imagem(pag);
        return fonte.then(function (f) {
          var R = norm(f.rot + (pag.rotacao || 0));
          var troca = R === 90 || R === 270;
          var efL = troca ? f.a : f.l, efA = troca ? f.l : f.a;
          var deitada = efL > efA;
          var tamPg = deitada ? [A4[1], A4[0]] : [A4[0], A4[1]];
          var pg = pdf.addPage(tamPg);
          var caixa = { x: MARGEM_DOC, y: FAIXA_RODAPE, l: tamPg[0] - 2 * MARGEM_DOC, a: tamPg[1] - FAIXA_RODAPE - MARGEM_DOC };
          var e = Math.min(caixa.l / efL, caixa.a / efA);
          var x = caixa.x + (caixa.l - efL * e) / 2;
          var y = caixa.y + (caixa.a - efA * e) / 2;
          var pos = posicionar(f.l, f.a, R, x, y, e);
          var rotacao = degrees(pos.rotate);
          if (f.obj === null) {
            // pagina em branco
          } else if (f.ehPdf) {
            pg.drawPage(f.obj, { x: pos.x, y: pos.y, width: f.l * e, height: f.a * e, rotate: rotacao });
          } else {
            pg.drawImage(f.obj, { x: pos.x, y: pos.y, width: f.l * e, height: f.a * e, rotate: rotacao });
          }
          rodapeDocumento(pg, entrada, tamPg[0]);
        });
      }

      // rodape na largura desta pagina
      function rodapeDocumento(pg, entrada, Wp) {
        numero += 1;
        var yR = 11, dir = 'Página ' + numero + ' de ' + total;
        pg.drawLine({ start: { x: MARGEM_X, y: FAIXA_RODAPE - 3 }, end: { x: Wp - MARGEM_X, y: FAIXA_RODAPE - 3 }, thickness: 0.5, color: cor(COR.linha) });
        texto(pg, cortar(regular, 7, entrada.rotulo, Wp - 2 * MARGEM_X - largura(regular, 7, dir) - 12), MARGEM_X, yR, 7, regular, COR.cinzaClaro);
        textoDireita(pg, dir, Wp - MARGEM_X, yR, 7, regular, COR.cinzaClaro);
      }

      // pagina de uma geracao anterior: ja tem o ajuste e o rodape; copia, tira o texto do rodape antigo e escreve o novo
      function paginaEnvolvida(entrada, pag) {
        var bytes = arquivos[pag.arquivo];
        if (!bytes) return Promise.reject(new Error('Arquivo ausente: ' + pag.arquivo));
        if (!cachePdf[pag.arquivo]) {
          cachePdf[pag.arquivo] = PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        }
        return cachePdf[pag.arquivo].then(function (src) {
          return pdf.copyPages(src, [pag.indice]);
        }).then(function (cp) {
          var pg = cp[0];
          tirarRodape(pdf, pg);
          pdf.addPage(pg);
          rodapeDocumento(pg, entrada, pg.getSize().width);
        });
      }

      // a pagina envolvida so tem o Do do conteudo, o texto e a linha do rodape: tirar os blocos BT..ET e a linha remove so o rodape
      var RE_LINHA_RODAPE = /\bq\s+[\d.]+ [\d.]+ [\d.]+ RG\s+[\d.]+ w\s+\[\] 0 d\s+[\d.]+ [\d.]+ m\s+[\d.]+ [\d.]+ m\s+[\d.]+ [\d.]+ l\s+S\s+Q\b/g;

      function tirarRodape(doc, pg) {
        var ctx = doc.context, c = pg.node.Contents();
        if (!c) return;
        var refs = c instanceof PDFLib.PDFArray ? c.asArray() : [c];
        var partes = refs.map(function (r) {
          var s = ctx.lookup(r);
          var dados = s instanceof PDFLib.PDFRawStream ? PDFLib.decodePDFRawStream(s).decode() : s.getUnencodedContents();
          var t = '';
          for (var i = 0; i < dados.length; i++) t += String.fromCharCode(dados[i]);
          return t;
        });
        var limpo = partes.join('\n').replace(/\bBT\b[\s\S]*?\bET\b/g, '').replace(RE_LINHA_RODAPE, '');
        var out = new Uint8Array(limpo.length);
        for (var j = 0; j < limpo.length; j++) out[j] = limpo.charCodeAt(j) & 255;
        // o conteudo antigo sairia no arquivo mesmo sem uso; tira do documento, com o rodape velho junto
        var velhos = refs.filter(function (r) { return r instanceof PDFLib.PDFRef; });
        var cru = pg.node.get(PDFLib.PDFName.of('Contents'));
        if (cru instanceof PDFLib.PDFRef) velhos.push(cru);
        pg.node.set(PDFLib.PDFName.of('Contents'), ctx.register(ctx.flateStream(out)));
        velhos.forEach(function (r) { ctx.delete(r); });
      }

      var seq = Promise.resolve();
      var mapaPaginas = [];
      entradas.forEach(function (entrada) {
        entrada.doc.paginas.forEach(function (pag, ip) {
          seq = seq.then(function () { mapaPaginas.push({ docId: entrada.doc.id, indiceDoc: ip }); return desenhaPagina(entrada, pag); });
        });
      });
      return seq.then(function () {
        if (opcoes.incluirMapa) {
          var json = JSON.stringify({ v: 1, estado: estadoParaMapa(estado), paginas: mapaPaginas });
          pdf.catalog.set(PDFLib.PDFName.of(NOME_MAPA), PDFLib.PDFHexString.fromText(json));
        }
        return pdf.save();
      });
    }
  }

  var API = {
    A4: A4, FAIXA_RODAPE: FAIXA_RODAPE, LIMITE_BYTES: LIMITE_BYTES,
    seguroWinAnsi: seguroWinAnsi, nomeArquivo: nomeArquivo,
    ordemDocumentos: ordemDocumentos, entradasOrdenadas: entradasOrdenadas, posicionar: posicionar, montar: montar, quebrarValor: quebrarValor,
    NIVEIS: NIVEIS, restaurar: restaurar, comprimirAteCaber: comprimirAteCaber, estimarBytes: estimarBytes, formatarMB: formatarMB
  };

  if (noNode) module.exports = API;
  else raiz.DocPdf = API;
})(this);
