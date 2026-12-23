/* ============================================================
   DOCUMENTACAO DO CLIENTE - classificacao e extracao por regras
   ------------------------------------------------------------
   Funcoes puras (sem DOM, sem rede) que recebem o texto lido do
   documento (PDF ou OCR) e devolvem uma SUGESTAO: tipo provavel,
   confianca e alguns campos. Nada aqui e definitivo: a interface
   sempre deixa o corretor corrigir.
   Usado pela tela de documentacao e pelos testes
   (node --test tests/*.test.js).
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var LIMIAR_SEGURO = 0.7;
  var LIMIAR_MINIMO = 0.35;
  var LIMIAR_LINHA = 0.6; // confianca minima para preencher um dado (medida em 2026-12-23)
  var ILEGIVEL = '\u00ac';  // no lugar da linha fraca: nenhum campo aceita, e a linha de baixo nao toma o lugar

  // ---------- normalizacao ----------

  // maiuscula sem acento, mesmo tamanho do original (char a char)
  function semAcento(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      out += c.normalize ? c.normalize('NFD').charAt(0) : c;
    }
    return out.toUpperCase();
  }

  // o PDF pode trazer a letra e o acento separados; juntos, cada letra ocupa uma posicao
  function juntarAcentos(texto) {
    var t = String(texto || '');
    return t.normalize ? t.normalize('NFC') : t;
  }

  // so letras e digitos, espacos simples, com um espaco em cada ponta
  function paraClassificar(texto) {
    var t = semAcento(juntarAcentos(texto)).replace(/[^A-Z0-9]+/g, ' ').trim();
    return ' ' + t + ' ';
  }

  // linhas com espacos colapsados; up = versao maiuscula sem acento (mesmo tamanho)
  function prepararLinhas(texto) {
    var brutas = juntarAcentos(texto).split(/\r?\n/);
    var orig = [], up = [];
    for (var i = 0; i < brutas.length; i++) {
      var l = brutas[i].replace(/[ \t\u00a0]+/g, ' ').trim();
      if (!l) continue;
      orig.push(l);
      up.push(semAcento(l));
    }
    return { orig: orig, up: up, up_todo: up.join('\n') };
  }

  // ---------- classificacao ----------

  // forte: primeiro 0,6 e +0,25 cada; fraco: 0,15 cada
  var REGRAS = [
    { tipo: 'cnh',
      fortes: ['CARTEIRA NACIONAL DE HABILITACAO', 'CNH'],
      fracos: ['REPUBLICA FEDERATIVA DO BRASIL', 'DETRAN', 'SENATRAN', 'DENATRAN', 'PERMISSAO', 'CATEGORIA'] },
    { tipo: 'rg',
      fortes: ['REGISTRO GERAL', 'CARTEIRA DE IDENTIDADE'],
      fracos: ['SECRETARIA DE SEGURANCA PUBLICA', 'INSTITUTO DE IDENTIFICACAO', 'FILIACAO', 'NATURALIDADE', 'REPUBLICA FEDERATIVA DO BRASIL'] },
    { tipo: 'cpf',
      fortes: ['CADASTRO DE PESSOAS FISICAS', 'COMPROVANTE DE INSCRICAO NO CPF', 'CARTAO CPF'],
      fracos: ['CPF', 'RECEITA FEDERAL', 'MINISTERIO DA FAZENDA'] },
    { tipo: 'passaporte',
      fortes: ['PASSAPORTE', 'PASSPORT'],
      fracos: ['REPUBLICA FEDERATIVA DO BRASIL', 'NACIONALIDADE', 'NATIONALITY', 'POLICIA FEDERAL'] },
    { tipo: 'rne',
      fortes: ['REGISTRO NACIONAL MIGRATORIO', 'REGISTRO NACIONAL DE ESTRANGEIRO', 'RNE', 'CRNM'],
      fracos: ['POLICIA FEDERAL', 'ESTRANGEIRO', 'MIGRATORIO', 'NACIONALIDADE'] },
    { tipo: 'ctps',
      fortes: ['CARTEIRA DE TRABALHO E PREVIDENCIA SOCIAL', 'CARTEIRA DE TRABALHO', 'CTPS'],
      fracos: ['CONTRATO DE TRABALHO', 'DATA DE ADMISSAO', 'CARGO', 'REMUNERACAO', 'ANOTACOES GERAIS', 'PIS'] },
    { tipo: 'cert_nascimento',
      fortes: ['CERTIDAO DE NASCIMENTO'],
      fracos: ['REGISTRO CIVIL', 'FILIACAO', 'AVOS', 'MATRICULA'] },
    { tipo: 'cert_casamento',
      fortes: ['CERTIDAO DE CASAMENTO'],
      fracos: ['REGISTRO CIVIL', 'CONJUGE', 'REGIME DE BENS', 'NUBENTES', 'CONTRAENTES'] },
    { tipo: 'cert_uniao',
      fortes: ['ESCRITURA PUBLICA DE UNIAO ESTAVEL', 'CERTIDAO DE UNIAO ESTAVEL', 'DECLARACAO DE UNIAO ESTAVEL', 'CONTRATO DE UNIAO ESTAVEL'],
      fracos: ['UNIAO ESTAVEL', 'CONVIVENTES', 'COMPANHEIRO', 'TABELIONATO'] },
    { tipo: 'cert_obito',
      fortes: ['CERTIDAO DE OBITO'],
      fracos: ['REGISTRO CIVIL', 'FALECIMENTO', 'FALECIDO', 'CAUSA DA MORTE'] },
    { tipo: 'resid',
      fortes: ['COMPROVANTE DE RESIDENCIA', 'FATURA DE ENERGIA', 'CONTA DE LUZ', 'CONTA DE AGUA', 'CONTA DE ENERGIA',
        'FATURA DE AGUA', 'FATURA DE INTERNET', 'CONTA DE TELEFONE', 'FATURA DE GAS'],
      fracos: ['ENERGIA ELETRICA', 'CONCESSIONARIA', 'CONSUMO', 'KWH', 'UNIDADE CONSUMIDORA', 'SANEAMENTO', 'SABESP', 'CEMIG', 'ENEL', 'CPFL', 'COPASA'] },
    { tipo: 'decl_resid',
      fortes: ['DECLARACAO DE RESIDENCIA', 'DECLARO PARA OS DEVIDOS FINS QUE RESIDO'],
      fracos: ['DECLARO', 'RESIDO', 'PARA OS DEVIDOS FINS', 'SOB AS PENAS DA LEI', 'DOMICILIADO'] },
    { tipo: 'holerite',
      fortes: ['DEMONSTRATIVO DE PAGAMENTO', 'CONTRACHEQUE', 'CONTRA CHEQUE', 'HOLERITE', 'RECIBO DE PAGAMENTO DE SALARIO'],
      fracos: ['SALARIO BASE', 'TOTAL DE VENCIMENTOS', 'TOTAL DE DESCONTOS', 'LIQUIDO A RECEBER', 'PROVENTOS', 'DESCONTOS', 'INSS', 'CBO'] },
    { tipo: 'prolabore',
      fortes: ['PRO LABORE', 'PROLABORE', 'RECIBO DE PRO LABORE'],
      fracos: ['SOCIO', 'ADMINISTRADOR', 'INSS', 'RECIBO'] },
    { tipo: 'extrato',
      fortes: ['EXTRATO BANCARIO', 'EXTRATO DE CONTA', 'EXTRATO DA CONTA', 'EXTRATO CONTA CORRENTE'],
      fracos: ['EXTRATO', 'SALDO', 'SALDO ANTERIOR', 'SALDO FINAL', 'AGENCIA', 'CONTA CORRENTE', 'LANCAMENTOS', 'DEBITO', 'CREDITO', 'PIX'] },
    { tipo: 'fgts',
      fortes: ['FUNDO DE GARANTIA DO TEMPO DE SERVICO', 'EXTRATO DO FGTS', 'EXTRATO FGTS', 'CONTA VINCULADA'],
      fracos: ['FGTS', 'EXTRATO', 'SALDO', 'CAIXA ECONOMICA FEDERAL', 'EMPREGADOR', 'DEPOSITO'] },
    { tipo: 'ir',
      fortes: ['DECLARACAO DE AJUSTE ANUAL', 'IMPOSTO SOBRE A RENDA PESSOA FISICA', 'IMPOSTO DE RENDA PESSOA FISICA', 'RECIBO DE ENTREGA DA DECLARACAO'],
      fracos: ['RECEITA FEDERAL', 'IRPF', 'EXERCICIO', 'ANO CALENDARIO', 'RENDIMENTOS TRIBUTAVEIS', 'BENS E DIREITOS'] },
    { tipo: 'contrato_social',
      fortes: ['CONTRATO SOCIAL', 'ALTERACAO CONTRATUAL', 'CONSOLIDACAO CONTRATUAL'],
      fracos: ['CLAUSULA PRIMEIRA', 'CLAUSULA', 'SOCIOS', 'CAPITAL SOCIAL', 'LTDA', 'OBJETO SOCIAL', 'JUNTA COMERCIAL'] },
    { tipo: 'simples',
      fortes: ['SIMPLES NACIONAL', 'DECLARACAO DO SIMPLES', 'DASN SIMEI', 'DEFIS', 'PGDAS D'],
      fracos: ['CNPJ', 'FATURAMENTO', 'RECEITA BRUTA', 'DAS', 'MICROEMPREENDEDOR'] },
    { tipo: 'cartao_cnpj',
      fortes: ['COMPROVANTE DE INSCRICAO E DE SITUACAO CADASTRAL', 'CADASTRO NACIONAL DA PESSOA JURIDICA'],
      fracos: ['CNPJ', 'NOME EMPRESARIAL', 'NATUREZA JURIDICA', 'TITULO DO ESTABELECIMENTO', 'MATRIZ'] }
  ];
  var CONFIANCA_PERIODO = 0.85; // "extrato" com o periodo escrito nao deixa duvida

  // quantas letras podem vir trocadas: termo curto continua exato
  function tolerancia(termo) {
    var n = termo.replace(/ /g, '').length;
    return n < 10 ? 0 : (n < 18 ? 1 : 2);
  }

  var PARECE_LETRA = { '0': 'O', '1': 'I', '5': 'S', '8': 'B' };
  function digitosComoLetras(t) { return t.replace(/[0158]/g, function (d) { return PARECE_LETRA[d]; }); }

  // onde termina o trecho de palavras inteiras mais parecido com o termo, ou -1.
  // Distancia de edicao com inicio livre: o trecho pode comecar em qualquer palavra
  function compararTrecho(texto, termo, max) {
    var m = termo.length, col = [], i, melhor = max + 1, fim = -1;
    for (i = 0; i <= m; i++) col[i] = max + 1;
    for (var j = 0; j < texto.length; j++) {
      var c = texto.charAt(j), limite = c === ' ';
      if (limite && col[m] < melhor) { melhor = col[m]; fim = j; }
      var diag = col[0];
      // so comeca logo depois de um espaco; o proprio espaco inicial nao faz parte do trecho
      col[0] = limite ? 0 : max + 1;
      for (i = 1; i <= m; i++) {
        var acima = col[i];
        var v = Math.min(diag + (termo.charAt(i - 1) === c ? 0 : 1), acima + 1, col[i - 1] + 1);
        col[i] = v > max ? max + 1 : v;
        diag = acima;
      }
    }
    return { fim: fim, erros: melhor };
  }

  // com ate `max` erros, uma das max + 1 fatias do termo aparece igual: so compara em volta delas
  function acharParecido(texto, termo, max) {
    var m = termo.length, tam = Math.floor(m / (max + 1)), melhor = max + 1, fim = -1;
    for (var k = 0; k <= max; k++) {
      var ini = k * tam, fatia = termo.slice(ini, k === max ? m : ini + tam);
      for (var q = texto.indexOf(fatia); q !== -1; q = texto.indexOf(fatia, q + 1)) {
        var de = Math.max(0, q - ini - 1 - max);
        var r = compararTrecho(texto.slice(de, q - ini + m + max + 1), termo, max);
        if (r.erros < melhor) { melhor = r.erros; fim = de + r.fim; }
      }
    }
    return fim;
  }

  // primeiro o que esta escrito certo; depois, o parecido, sem contar o mesmo trecho duas vezes
  function contar(norm, termos) {
    var fins = [], resto = [], i;
    for (i = 0; i < termos.length; i++) {
      var p = norm.indexOf(' ' + termos[i] + ' ');
      if (p !== -1) fins.push(p + termos[i].length + 1);
      else if (tolerancia(termos[i])) resto.push(termos[i]);
    }
    if (!resto.length) return fins.length;
    var letras = digitosComoLetras(norm);
    resto.forEach(function (termo) {
      var fim = acharParecido(letras, termo, tolerancia(termo));
      if (fim !== -1 && !fins.some(function (f) { return Math.abs(f - fim) <= 2; })) fins.push(fim);
    });
    return fins.length;
  }

  function pontuar(norm, regra) {
    var fortes = contar(norm, regra.fortes);
    var fracos = contar(norm, regra.fracos);
    var s = fortes > 0 ? 0.6 + 0.25 * (fortes - 1) + 0.15 * fracos : Math.min(0.15 * fracos, 0.5);
    return Math.min(1, s);
  }

  function classificar(texto) {
    var norm = paraClassificar(texto);
    var melhor = null, melhorPt = 0;
    for (var i = 0; i < REGRAS.length; i++) {
      var pt = pontuar(norm, REGRAS[i]);
      if (pt > melhorPt + 1e-9) { melhorPt = pt; melhor = REGRAS[i].tipo; }
    }
    var conf = Math.round(melhorPt * 100) / 100;
    if (melhor === 'extrato' && norm.indexOf(' EXTRATO ') >= 0 && periodosEscritos(semAcento(juntarAcentos(texto))).length) conf = Math.max(conf, CONFIANCA_PERIODO);
    if (!melhor || conf < LIMIAR_MINIMO) return { tipo: null, confianca: conf };
    return { tipo: melhor, confianca: conf };
  }

  // documentos que costumam vir no mesmo arquivo contam como um so
  var FAMILIA = { cnh: 'id', rg: 'id', cpf: 'id', passaporte: 'id', rne: 'id', decl_resid: 'resid' };
  var CONFIANCA_MISTURA = 0.85;
  var LETRAS_DE_IDENTIDADE = 1200; // contrato e escritura citam RG e CPF em paginas cheias de texto

  // tipos encontrados quando o PDF junta documentos diferentes; [] quando e um documento so
  function mistura(paginas) {
    var tipos = [], familias = {}, n = 0;
    paginas.forEach(function (t) {
      var c = classificar(t);
      if (!c.tipo || c.confianca < CONFIANCA_MISTURA) return;
      var f = FAMILIA[c.tipo] || c.tipo;
      if (f === 'id' && t.replace(/\s/g, '').length > LETRAS_DE_IDENTIDADE) return;
      if (!familias[f]) { familias[f] = 1; n++; tipos.push(c.tipo); }
    });
    return n > 1 ? tipos : [];
  }

  var ROTULOS = {
    cnh: 'CNH', rg: 'RG', cpf: 'CPF', passaporte: 'passaporte', rne: 'RNE', ctps: 'CTPS',
    cert_nascimento: 'certidão de nascimento', cert_casamento: 'certidão de casamento',
    cert_uniao: 'documento de união estável', cert_obito: 'certidão de óbito',
    resid: 'comprovante de residência', decl_resid: 'declaração de residência',
    holerite: 'holerite', prolabore: 'pró-labore', extrato: 'extrato', fgts: 'extrato do FGTS',
    ir: 'Imposto de Renda', contrato_social: 'contrato social', simples: 'declaração do Simples', cartao_cnpj: 'cartão CNPJ'
  };
  function rotuloOrigem(tipo) {
    return Object.prototype.hasOwnProperty.call(ROTULOS, tipo) ? ROTULOS[tipo] : 'documento';
  }

  // ---------- CPF ----------

  function validarCpf(str) {
    var d = String(str || '').replace(/\D/g, '');
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (var t = 9; t <= 10; t++) {
      var soma = 0;
      for (var i = 0; i < t; i++) soma += Number(d.charAt(i)) * (t + 1 - i);
      var dv = (soma * 10) % 11;
      if (dv === 10) dv = 0;
      if (dv !== Number(d.charAt(t))) return false;
    }
    return true;
  }

  // vence o numero com o rotulo CPF, depois o pontuado, depois o solto. O registro da CNH tambem
  // tem 11 digitos e pode passar no digito verificador: depois de REGISTRO, numero solto nao vale
  function acharCpf(texto) {
    var re = /(^|\D)(\d{3})([.\s]?)(\d{3})[.\s]?(\d{3})[\s.\-\/]?(\d{2})(?!\d)/g;
    var m, melhor, nota = -1;
    while ((m = re.exec(texto))) {
      var ini = m.index + m[1].length;
      if (validarCpf(m[2] + m[4] + m[5] + m[6])) {
        var antes = texto.slice(Math.max(0, ini - 60), ini);
        var rotulo = /(CPF|REGISTRO)(?:(?!CPF|REGISTRO)[^0-9]){0,30}(?:\d{11}\s+)?$/.exec(antes);
        var comRotulo = !!rotulo && rotulo[1] === 'CPF', pontuado = m[3] === '.';
        var n = (comRotulo ? 2 : 0) + (pontuado ? 1 : 0);
        if (!(rotulo && !comRotulo && !pontuado) && n > nota) {
          nota = n;
          melhor = m[2] + '.' + m[4] + '.' + m[5] + '-' + m[6];
        }
      }
      re.lastIndex = ini + 1;
    }
    return melhor;
  }

  // ---------- datas ----------

  var MESES = { JANEIRO: 1, FEVEREIRO: 2, MARCO: 3, ABRIL: 4, MAIO: 5, JUNHO: 6, JULHO: 7, AGOSTO: 8,
    SETEMBRO: 9, OUTUBRO: 10, NOVEMBRO: 11, DEZEMBRO: 12,
    JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
  var RE_MES_NOME = 'JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO|JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ';

  function p2(n) { return (n < 10 ? '0' : '') + n; }

  function diasNoMes(a, m) {
    if (m === 2) return (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0 ? 29 : 28;
    return [4, 6, 9, 11].indexOf(m) !== -1 ? 30 : 31;
  }

  // devolve 'YYYY-MM-DD' ou null se impossivel
  function montarData(d, m, a) {
    d = Number(d); m = Number(m); a = Number(a);
    if (a < 1900 || a > 2200 || m < 1 || m > 12 || d < 1 || d > diasNoMes(a, m)) return null;
    return a + '-' + p2(m) + '-' + p2(d);
  }

  // todas as datas validas do trecho (numericas e por extenso), com a posicao de cada uma
  function varrerDatas(up) {
    var achadas = [], m;
    var re = /(^|\D)(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})(?!\d)/g;
    while ((m = re.exec(up))) {
      var iso = montarData(m[2], m[3], m[4]);
      if (iso) achadas.push({ iso: iso, pos: m.index + m[1].length });
      re.lastIndex = m.index + m[0].length - 1;
    }
    var re2 = new RegExp('(^|\\D)(\\d{1,2}) DE (' + RE_MES_NOME + ') DE (\\d{4})(?!\\d)', 'g');
    while ((m = re2.exec(up))) {
      var iso2 = montarData(m[2], MESES[m[3]], m[4]);
      if (iso2) achadas.push({ iso: iso2, pos: m.index + m[1].length });
    }
    return achadas;
  }

  function listarDatas(up) {
    return varrerDatas(up).map(function (d) { return d.iso; });
  }

  function primeiraDataValida(trecho, hoje) {
    var l = listarDatas(trecho);
    for (var i = 0; i < l.length; i++) if (l[i] <= hoje) return l[i];
    return undefined;
  }

  function hojeDe(hojeISO) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(hojeISO || ''))) return hojeISO;
    var d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  // data logo apos um rotulo (ate 20 caracteres sem digitos no meio)
  function dataAposRotulo(up, rotuloRe, hoje) {
    var re = new RegExp('(?:' + rotuloRe + ')[^0-9\\n]{0,20}([^\\n]{0,24})', 'g');
    var m;
    while ((m = re.exec(up))) {
      var d = primeiraDataValida(' ' + m[1], hoje);
      if (d) return d;
    }
    return undefined;
  }

  // tabela e CNH: a data fica na linha de baixo do rotulo. So quando ele e o primeiro rotulo de data da linha
  var RE_ROTULO_DE_DATA = /NASCIMENTO|VALIDADE|VENCIMENTO|HABILITACAO|EMISSAO|APRESENTACAO|LEITURA|ADMISSAO|PAGTO|PAGAMENTO/;
  function dataAbaixoDoRotulo(linhas, rotuloRe, hoje) {
    var re = new RegExp(rotuloRe);
    for (var i = 0; i + 1 < linhas.up.length; i++) {
      var m = re.exec(linhas.up[i]);
      if (!m || RE_ROTULO_DE_DATA.test(linhas.up[i].slice(0, m.index)) || listarDatas(linhas.up[i]).length) continue;
      var d = listarDatas(linhas.up[i + 1])[0];
      if (d && d <= hoje) return d;
    }
    return undefined;
  }

  // competencias YYYY-MM de "MM/AAAA", "OUTUBRO/2026", "OUT 2026", "OUTUBRO DE 2026"
  function competenciasMesAno(up, hoje) {
    var set = {}, m;
    var re = /(^|[^\d\/.\-])(0?[1-9]|1[0-2])\/(\d{4})(?![\d\/])/g;
    while ((m = re.exec(up))) set[m[3] + '-' + p2(Number(m[2]))] = 1;
    var re2 = new RegExp('(?:^|[^A-Z])(' + RE_MES_NOME + ')\\.?\\s*(?:[\\/\\-]|DE)?\\s*(\\d{4})(?!\\d)', 'g');
    while ((m = re2.exec(up))) set[m[2] + '-' + p2(MESES[m[1]])] = 1;
    return filtrarCompetencias(set, hoje);
  }

  // primeiro mes/ano do trecho, na ordem em que aparece; data completa so se nao houver mes/ano
  function primeiroMesAno(trecho, hoje) {
    var lim = hoje.slice(0, 7), melhor = null, pos = Infinity, m;
    var re = /(^|[^\d\/.\-])(0?[1-9]|1[0-2])\/(\d{4})(?![\d\/])/g;
    while ((m = re.exec(trecho))) {
      var c = m[3] + '-' + p2(Number(m[2]));
      if (c <= lim) { melhor = c; pos = m.index; break; }
    }
    var re2 = new RegExp('(?:^|[^A-Z])(' + RE_MES_NOME + ')\\.?\\s*(?:[\\/\\-]|DE)?\\s*(\\d{4})(?!\\d)', 'g');
    while ((m = re2.exec(trecho))) {
      var c2 = m[2] + '-' + p2(MESES[m[1]]);
      if (c2 <= lim) { if (m.index < pos) melhor = c2; break; }
    }
    if (melhor) return melhor;
    var d = primeiraDataValida(trecho, hoje);
    return d ? d.slice(0, 7) : null;
  }

  function temIlegivel(linhas) { return linhas.up_todo.indexOf(ILEGIVEL) >= 0; }

  // holerite: vale o mes ao lado do rotulo; sem rotulo, no maximo um mes (o mais recente)
  function competenciasHolerite(linhas, hoje) {
    var set = {}, m;
    for (var i = 0; i < linhas.up.length; i++) {
      var re = /(?:^|[^A-Z])(?:COMPETENCIA|REFERENCIA|MES\s*[\/\-]?\s*ANO)(?![A-Z])/g;
      while ((m = re.exec(linhas.up[i]))) {
        var resto = linhas.up[i].slice(m.index + m[0].length, m.index + m[0].length + 40);
        var c = primeiroMesAno(resto, hoje);
        if (!c && /^[\s:.\-]*$/.test(resto)) c = primeiroMesAno(linhas.up[i + 1] || '', hoje);
        if (!c && !/\d/.test(resto)) {
          // tabela: outros titulos na mesma linha e um unico mes na de baixo
          var abaixo = competenciasMesAno(linhas.up[i + 1] || '', hoje);
          if (abaixo.length === 1) c = abaixo[0];
        }
        if (c) set[c] = 1;
      }
    }
    var rotuladas = filtrarCompetencias(set, hoje);
    if (rotuladas.length) return rotuladas;
    // rotulo sem mes ao lado, ou linha ilegivel: o mes certo pode estar ali; melhor perguntar
    if (temIlegivel(linhas) || /(^|[^A-Z])(COMPETENCIA|MES\s*[\/\-]?\s*ANO|MES DE REFERENCIA)(?![A-Z])/.test(linhas.up_todo)) return [];
    var todas = competenciasMesAno(linhas.up_todo, hoje);
    return todas.length ? [todas[todas.length - 1]] : [];
  }

  // datas com rotulo de cadastro ou de impressao nao sao lancamento (ex.: "Cliente desde 03/05/2019")
  var RE_FORA_DE_LANCAMENTO = /(?:DESDE|ABERTURA|NASCIMENTO|NASC|EMISSAO|EMITID[OA]|EXPEDICAO|GERAD[OA]|IMPRESS[OA]|ADMISSAO|VENCIMENTO|VALIDADE|ATUALIZAD[OA]|CONSULTA)[^0-9\n]{0,12}$/;

  // "Movimentacao entre: 01/04/2026 e 30/04/2026", "Periodo de 01/04/2026 a 30/04/2026"
  function periodosEscritos(up) {
    var re = /(?:MOVIMENTACAO|MOVIMENTACOES|PERIODO|LANCAMENTOS|EXTRATO)[^0-9\n]{0,30}(\d{1,2})\/(\d{1,2})\/(\d{4})\s*(?:E|A|ATE|-|\u2013)\s*(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/g;
    var out = [], m;
    while ((m = re.exec(up))) {
      var de = montarData(m[1], m[2], m[3]), ate = montarData(m[4], m[5], m[6]);
      if (de && ate && de <= ate) out.push({ de: de, ate: ate });
    }
    return out;
  }

  // o periodo escrito manda: saldo anterior e "ultimos lancamentos" trazem datas de outros meses
  function competenciasExtrato(up, hoje) {
    var set = {};
    periodosEscritos(up).forEach(function (p) {
      for (var t = +p.de.slice(0, 4) * 12 + +p.de.slice(5, 7) - 1, fim = +p.ate.slice(0, 4) * 12 + +p.ate.slice(5, 7) - 1; t <= fim; t++) {
        set[Math.floor(t / 12) + '-' + p2(t % 12 + 1)] = 1;
      }
    });
    var escritos = filtrarCompetencias(set, hoje);
    return escritos.length ? escritos : competenciasDasDatas(up, hoje);
  }

  function competenciasDasDatas(up, hoje) {
    var set = {}, l = varrerDatas(up);
    for (var i = 0; i < l.length; i++) {
      if (l[i].iso > hoje) continue;
      if (RE_FORA_DE_LANCAMENTO.test(up.slice(Math.max(0, l[i].pos - 40), l[i].pos))) continue;
      set[l[i].iso.slice(0, 7)] = 1;
    }
    return filtrarCompetencias(set, hoje);
  }

  function filtrarCompetencias(set, hoje) {
    var lim = hoje.slice(0, 7), out = [];
    for (var k in set) if (Object.prototype.hasOwnProperty.call(set, k) && k <= lim) out.push(k);
    return out.sort();
  }

  // ---------- campos por rotulo ----------

  // texto depois do rotulo na linha; se vazio, a linha seguinte. Testa cada candidato com validar.
  function valorPorRotulo(linhas, rotuloRe, validar) {
    var re = new RegExp('^(?:' + rotuloRe + ')(?![A-Z0-9])');
    for (var i = 0; i < linhas.up.length; i++) {
      var m = re.exec(linhas.up[i]);
      if (!m) continue;
      var resto = linhas.orig[i].slice(m[0].length).replace(/^[\s:\-.]+/, '');
      var cand = resto || linhas.orig[i + 1] || '';
      var v = validar(cand, resto ? linhas.up[i].slice(m[0].length).replace(/^[\s:\-.]+/, '') : (linhas.up[i + 1] || ''));
      if (v) return v;
    }
    return undefined;
  }

  function validarNome(orig, up) {
    if (/^(DA|DO|DE|DAS|DOS|FANTASIA|RUA|AV|AVENIDA|TRAVESSA|ALAMEDA|RODOVIA|ESTRADA|PRACA|LARGO|QUADRA|CONJUNTO|BAIRRO|JARDIM|VILA)( |$)/.test(up)) return null;
    if (!/^[A-Za-z\u00c0-\u00ff' ]{5,60}$/.test(orig)) return null;
    if (orig.split(' ').length < 2 || RE_ROTULO.test(up)) return null;
    return orig;
  }

  var RE_ROTULO = /(^|[^A-Z])(NOME|SOBRENOME|HABILITACAO|FILIACAO|DOC|IDENTIDADE|NASCIMENTO|VALIDADE|EMISSAO|EMISSOR|REGISTRO|CPF|CNPJ|ASSINATURA|NACIONALIDADE|MATRICULA|FUNCAO|CARGO|DATA|ENDERECO|LOCAL|REPUBLICA|CARTEIRA|MINISTERIO|SECRETARIA|DEPARTAMENTO|PERMISSAO|CATEGORIA)(?![A-Z])/;

  // cabecalho de extrato: "NOME 000.000.000-00 AGENCIA: ... CONTA: ..."
  function nomeAntesDoCpf(linhas) {
    for (var i = 0; i < linhas.up.length; i++) {
      var m = /^([A-Z ]+?) (?:CPF:? ?)?\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d).*(?:AGENCIA|CONTA)/.exec(linhas.up[i]);
      if (!m) continue;
      var nome = validarNome(linhas.orig[i].slice(0, m[1].length), m[1]);
      if (nome) return nome;
    }
    return undefined;
  }

  // coluna de texto ao lado do nome: sem saber onde o nome acaba, melhor deixar em branco
  var RE_OUTRA_COLUNA = /(^|[^A-Z])(FUNCAO|CARGO|OCUPACAO|SETOR|SECAO|DEPARTAMENTO|DEPTO|LOTACAO|FILIAL)(?![A-Z])/;

  // CNH e tabela: o rotulo divide a linha com outros e o nome vem embaixo, ao lado de numero ou data
  function nomeAbaixoDoRotulo(linhas) {
    var re = /(?:^|[^A-Z])NOME(?: E SOBRENOME| COMPLETO| DO CLIENTE| DO TITULAR)?(?![A-Z0-9])(?! D[AEO]S? | FANTASIA)/;
    for (var i = 0; i < linhas.up.length; i++) {
      var m = re.exec(linhas.up[i]);
      if (!m || RE_OUTRA_COLUNA.test(linhas.up[i])) continue;
      var resto = linhas.up[i].slice(m.index + m[0].length);
      // uma palavra so ao lado e rotulo mal lido: nome tem pelo menos duas
      if ((resto.match(/[A-Z]{2,}/g) || []).length > 1 && !RE_ROTULO.test(resto)) continue;
      var k = i + 1;
      if (/HABILITACAO/.test(linhas.up[k] || '') && !/CARTEIRA/.test(linhas.up[k])) k++;
      if (k >= linhas.up.length || RE_ROTULO.test(linhas.up[k])) continue;
      var limpo = linhas.orig[k].replace(/^[^A-Za-z\u00c0-\u00ff\u00ac]+/, '').replace(/[^A-Za-z\u00c0-\u00ff\u00ac]+$/, '');
      var nome = validarNome(limpo, semAcento(limpo));
      if (nome) return nome;
    }
    return undefined;
  }

  // "Endereco de devolucao", "Endereco insuficiente" (verso da conta) nao sao o endereco do cliente
  var RE_LOGRADOURO = /(^|[^A-Z])(RUA|R|AV|AVENIDA|TRAVESSA|TV|ALAMEDA|AL|RODOVIA|ROD|ESTRADA|ESTR|PRACA|LARGO|QUADRA|QD|SITIO|FAZENDA|CONDOMINIO|VILA)(?![A-Z])|\d/;
  function validarEndereco(orig, up) {
    if (/^(DE|DA|DO|DOS|DAS|PARA|ELETRONICO)( |$)/.test(up) || !RE_LOGRADOURO.test(up)) return null;
    return validarTextoLivre(8, 120)(orig);
  }

  function validarTextoLivre(min, max, cortar) {
    return function (orig) {
      var v = cortar ? orig.split(cortar)[0] : orig;
      v = v.replace(/[\s,;:\-]+$/, '').trim();
      return v.length >= min && v.length <= max ? v : null;
    };
  }

  var RE_DINHEIRO = /(\d{1,3}(?:\.\d{3})+|\d+),\d{2}/;

  function rendaBruta(linhas, tipo) {
    var rotulos = tipo === 'prolabore'
      ? ['VALOR BRUTO', 'VALOR DO PRO[- ]?LABORE', 'PRO[- ]?LABORE', 'TOTAL BRUTO']
      : ['TOTAL DE VENCIMENTOS', 'TOTAL VENCIMENTOS', 'TOTAL DE PROVENTOS', 'TOTAL BRUTO', 'SALARIO BRUTO', 'SALARIO BASE'];
    for (var r = 0; r < rotulos.length; r++) {
      var re = new RegExp(rotulos[r]);
      for (var i = 0; i < linhas.up.length; i++) {
        var m = re.exec(linhas.up[i]);
        if (!m) continue;
        var resto = linhas.up[i].slice(m.index + m[0].length);
        var d = RE_DINHEIRO.exec(resto) || RE_DINHEIRO.exec(linhas.up[i + 1] || '');
        if (d) return 'R$ ' + d[0];
      }
    }
    return undefined;
  }

  function acharRg(todo) {
    // no maximo uma quebra de linha e nunca por cima de um trecho ilegivel
    var res = [/(?:^|[^A-Z0-9])(?:RG|REGISTRO GERAL|IDENTIDADE)[^0-9A-Z\n\u00ac]{0,6}\n?[^0-9A-Z\n\u00ac]{0,3}(?:N[O\u00ba\u00b0]?\.?[^0-9A-Z\n\u00ac]{0,3})?(\d[\d.\-]{4,12}[\dX])(?![\d])/g,
      /DOC\.? ?(?:DE )?IDENTIDADE[^\n]*\n(\d[\d.\-]{4,12}[\dX])(?!\d)/g]; // CNH
    for (var i = 0; i < res.length; i++) {
      var m;
      while ((m = res[i].exec(todo))) {
        if (!validarCpf(m[1]) && !listarDatas(m[1]).length) return m[1].replace(/[.\-]+$/, '');
      }
    }
    return undefined;
  }

  var TIPOS_EMPREGADOR = { holerite: 1, prolabore: 1, ctps: 1 };
  var TIPOS_RENDA = { holerite: 1, prolabore: 1 };

  var ROTULOS_EMISSAO = 'DATA DE EMISSAO|DATA DA EMISSAO|DATA EMISSAO|EMISSAO|EMITIDO EM|EMITIDA EM|DATA DE EXPEDICAO|EXPEDICAO|DATA DO DOCUMENTO';

  function extrairCampos(texto, tipo, hojeISO) {
    var hoje = hojeDe(hojeISO);
    // identidade: a data por extenso e a do decreto ou da lei, que o leitor pode juntar a linha da emissao
    if (tipo === 'rg' && /DECRETO|(^|[^A-Z])LEI N/.test(semAcento(juntarAcentos(texto)))) texto = texto.replace(/(?:DE )?\d{1,2} DE [A-Z\u00c0-\u00ff]{4,9} DE \d{4}\.?/gi, '');
    var linhas = prepararLinhas(texto);
    var todo = linhas.up_todo;
    var c = { competencias: [] };

    var cpf = acharCpf(todo);
    if (cpf) c.cpf = cpf;

    var rg = acharRg(todo);
    // na identidade nova o numero do registro geral e o proprio CPF
    if (!rg && tipo === 'rg' && cpf && /REGISTRO GERAL\s*[-\u2013]\s*CPF/.test(todo)) rg = cpf;
    if (rg) c.rg = rg;

    var nome = valorPorRotulo(linhas,
      'NOME(?: COMPLETO| E SOBRENOME| DO CLIENTE| DO TITULAR)?|CLIENTE|TITULAR|CONSUMIDOR', validarNome) || nomeAbaixoDoRotulo(linhas) || nomeAntesDoCpf(linhas);
    if (nome) c.nome = nome;

    var nasc = dataAposRotulo(todo, 'NASCIMENTO', hoje) || dataAbaixoDoRotulo(linhas, 'NASCIMENTO', hoje);
    if (nasc) c.nascimento = nasc;

    var end = valorPorRotulo(linhas, 'ENDERECO(?: D[AEO] (?:IMOVEL|INSTALACAO|ENTREGA|UNIDADE CONSUMIDORA))?|LOGRADOURO', validarEndereco);
    if (end) c.endereco = end;

    if (TIPOS_EMPREGADOR[tipo]) {
      var ateCnpj = validarTextoLivre(3, 80, /\s+(?:C\.?N\.?P\.?J|\d{2}\.?\d{3}\.?\d{3}\/)/i);
      var emp = valorPorRotulo(linhas, '(?:NOME DA EMPRESA|EMPRESA(?! +(?:BRASILEIRA|NACIONAL|PAULISTA|MINEIRA|MUNICIPAL|ESTADUAL|FEDERAL|PUBLICA|DE|DO|DA)(?![A-Z]))|EMPREGADOR|RAZAO SOCIAL|FONTE PAGADORA)(?: +C\\.?N\\.?P\\.?J\\.?$)?', ateCnpj);
      if (!emp) { // EMPRESA que faz parte do nome
        var li = linhas.up.filter(function (u) { return /^EMPRESA (?:BRASILEIRA|NACIONAL|PAULISTA|MINEIRA|MUNICIPAL|ESTADUAL|FEDERAL|PUBLICA|DE) /.test(u); })[0];
        if (li) emp = ateCnpj(linhas.orig[linhas.up.indexOf(li)], li);
      }
      if (emp) c.empregador = emp;
    }

    if (TIPOS_RENDA[tipo]) {
      var renda = rendaBruta(linhas, tipo);
      if (renda) c.rendaBruta = renda;
    }

    var adm = dataAposRotulo(todo, 'DATA DE ADMISSAO|DATA ADMISSAO|ADMISSAO|ADMITIDO EM', hoje) || dataAbaixoDoRotulo(linhas, '(?:DATA (?:DE )?)?ADMISSAO', hoje);
    if (adm) c.admissao = adm;

    var emi = dataAposRotulo(todo, ROTULOS_EMISSAO, hoje) || dataAbaixoDoRotulo(linhas, 'DATA (?:D[AE] )?(?:EMISSAO|EXPEDICAO)', hoje);
    if (!emi && !temIlegivel(linhas) && !new RegExp('(^|[^A-Z])(' + ROTULOS_EMISSAO + ')(?![A-Z])').test(todo)) {
      // sem rotulo: a data valida mais recente que nao seja futura, ignorando nascimento e admissao
      var todas = listarDatas(todo), melhor;
      for (var i = 0; i < todas.length; i++) {
        var d = todas[i];
        if (d > hoje || d === c.nascimento || d === c.admissao) continue;
        if (!melhor || d > melhor) melhor = d;
      }
      emi = melhor;
    }
    if (emi) c.dataEmissao = emi;

    if (tipo === 'holerite' || tipo === 'prolabore') c.competencias = competenciasHolerite(linhas, hoje);
    else if (tipo === 'extrato') c.competencias = competenciasExtrato(todo, hoje);

    return c;
  }

  // linhas = [{texto, confianca 0 a 1}]. O tipo usa tudo o que foi lido; os campos, so as linhas seguras.
  // O CPF vale de qualquer linha: o digito verificador ja o confere
  function lerLinhas(linhas, hojeISO, limiar) {
    var min = limiar === undefined ? LIMIAR_LINHA : limiar;
    var tudo = linhas.map(function (l) { return l.texto; }).join('\n');
    var cl = classificar(tudo), campos = {};
    if (cl.tipo) {
      campos = extrairCampos(linhas.map(function (l) { return l.confianca < min ? ILEGIVEL : l.texto; }).join('\n'), cl.tipo, hojeISO);
      var cpf = acharCpf(semAcento(juntarAcentos(tudo)));
      if (cpf) campos.cpf = cpf;
    }
    return { tipo: cl.tipo, confianca: cl.confianca, campos: campos };
  }

  var API = {
    LIMIAR_SEGURO: LIMIAR_SEGURO,
    LIMIAR_MINIMO: LIMIAR_MINIMO,
    LIMIAR_LINHA: LIMIAR_LINHA,
    lerLinhas: lerLinhas,
    classificar: classificar,
    mistura: mistura,
    validarCpf: validarCpf,
    extrairCampos: extrairCampos,
    rotuloOrigem: rotuloOrigem
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else raiz.DocLeitura = API;
})(this);
