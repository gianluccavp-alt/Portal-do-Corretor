/* ============================================================
   DOCUMENTACAO DO CLIENTE - regras de documentos
   ------------------------------------------------------------
   Funcoes puras (sem DOM, sem rede). Toda a tabela de regras
   mora aqui, separada da interface, porque muda e sera revisada.
   Spec: docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md (secao 5)
   ============================================================ */
(function (raiz) {
  'use strict';

  // O Associativo por perfil e uma proposta a validar; enquanto true, os itens saem marcados.
  var ASSOCIATIVO_PROVISORIO = true;

  var MODALIDADES = [
    { id: 'assoc', titulo: 'Associativo', detalhe: 'Financiamento CAIXA com associação', icone: 'pessoas' },
    { id: 'direta', titulo: 'Tabela Direta', detalhe: 'Análise interna, renda de 6 meses', icone: 'tabela' },
    { id: 'invest', titulo: 'Tabela Investidor', detalhe: 'Análise interna, renda de 3 meses', icone: 'predio' },
    { id: 'avista', titulo: 'À vista', detalhe: 'Mesma documentação da Investidor', icone: 'moedas' }
  ];

  var PERFIS = [
    { id: 'assal', titulo: 'Assalariado', icone: 'holerite' },
    { id: 'serv', titulo: 'Servidor público', icone: 'maleta' },
    { id: 'emp', titulo: 'Empresário', detalhe: 'Renda na conta pessoal', icone: 'contrato' },
    { id: 'aut', titulo: 'Autônomo', icone: 'carteira' },
    { id: 'pj', titulo: 'Pessoa Jurídica', detalhe: 'Renda na conta da empresa', icone: 'predio' }
  ];

  var CIVIS = [
    { id: 'solt', titulo: 'Solteiro' },
    { id: 'cas', titulo: 'Casado' },
    { id: 'div', titulo: 'Divorciado' },
    { id: 'viu', titulo: 'Viúvo' },
    { id: 'uni', titulo: 'União estável' }
  ];

  var AVISOS_GERAIS = [
    'Sempre indicar a tabela ao enviar o FID.',
    'Renda de brasileiro no exterior: enviar o original e a versão traduzida, sem exigir tradução juramentada.',
    'Certidão emitida no exterior precisa de tradução juramentada.',
    'Estrangeiro precisa de CPF válido.'
  ];

  var TIPOS_ID = ['cnh', 'rg', 'cpf', 'passaporte', 'rne', 'ctps'];

  var CIVIL_DOC = {
    solt: { titulo: 'Certidão de nascimento', detalhe: 'Atualizada', tipos: ['cert_nascimento'] },
    cas: { titulo: 'Certidão de casamento', detalhe: 'Com pacto antenupcial, se houver', tipos: ['cert_casamento'] },
    div: { titulo: 'Certidão de casamento', detalhe: 'Com averbação do divórcio', tipos: ['cert_casamento'] },
    viu: { titulo: 'Certidão de casamento', detalhe: 'Com certidão de óbito', tipos: ['cert_casamento', 'cert_obito'], todosOsTipos: true },
    uni: { titulo: 'Certidão de união estável', detalhe: 'No cadastro, informar como solteiro', tipos: ['cert_uniao'] }
  };

  function renda(chave, icone, titulo, detalhe, tipos, extra) {
    var r = { chave: chave, icone: icone, titulo: titulo, detalhe: detalhe, tipos: tipos,
      quantidade: 1, periodoMeses: null };
    for (var k in (extra || {})) { r[k] = extra[k]; }
    return r;
  }

  function contrato(chave) {
    return renda(chave, 'contrato', 'Contrato Social e última alteração', 'Da empresa do cliente. O cartão CNPJ pode ir junto', ['contrato_social', 'cartao_cnpj']);
  }

  function rendaAssociativo(p) {
    if (p === 'emp' || p === 'pj') {
      return [
        contrato('ren1'),
        renda('ren2', 'holerite', '3 últimos pró-labores', 'Proposta a validar', ['prolabore'], { quantidade: 3 }),
        renda('ren3', 'imposto', 'Imposto de Renda', 'Declaração completa com recibo', ['ir'])
      ];
    }
    if (p === 'aut') {
      return [
        renda('ren1', 'imposto', 'IR ou 6 meses de movimentação', 'Declaração completa com recibo ou extratos bancários',
          ['ir', 'extrato'], { periodoMeses: 6 })
      ];
    }
    return [
      renda('ren1', 'holerite', '3 últimos holerites', 'E/ou 6 meses de movimentação bancária',
        ['holerite', 'extrato'], { quantidade: 3, periodoMeses: 6 }),
      renda('ren2', 'moedas', 'Extrato do FGTS', 'Atualizado', ['fgts']),
      renda('ren3', 'imposto', 'Imposto de Renda', 'Declaração completa com recibo', ['ir'])
    ];
  }

  function rendaTabela(modalidade, p, informal) {
    var m = modalidade === 'direta' ? 6 : 3;
    if (p === 'serv') {
      return [renda('ren1', 'holerite', 'Último holerite', 'Só o mais recente', ['holerite'])];
    }
    if (modalidade === 'direta') {
      if (p === 'assal') {
        return [
          renda('ren1', 'holerite', '2 últimos holerites', 'Dos dois meses mais recentes', ['holerite'], { quantidade: 2 }),
          renda('ren2', 'extrato', 'Mais um comprovante', 'CTPS, extrato bancário, IRPF ou extrato do FGTS',
            ['ctps', 'extrato', 'ir', 'fgts'], { periodoMeses: m })
        ];
      }
      if (p === 'emp') {
        return [contrato('ren1'), renda('ren2', 'extrato', 'Extratos PF ou IR',
          '6 meses de extratos PF ou Imposto de Renda', ['extrato', 'ir'], { periodoMeses: m })];
      }
      if (p === 'aut') {
        if (informal) {
          return [renda('ren2', 'extrato', '6 meses de extratos PF', 'Renda 100% informal, sem Imposto de Renda', ['extrato'], { periodoMeses: m })];
        }
        return [
          renda('ren1', 'imposto', 'Imposto de Renda', 'Renda 100% informal dispensa o IR', ['ir']),
          renda('ren2', 'extrato', '6 meses de extratos PF', 'Conta em nome do cliente', ['extrato'], { periodoMeses: m })
        ];
      }
      return [contrato('ren1'), renda('ren2', 'extrato', 'Comprovante da empresa',
        '6 meses de extratos PJ, IR ou Declaração do Simples', ['extrato', 'ir', 'simples'], { periodoMeses: m })];
    }
    // Investidor e a vista
    if (p === 'assal') {
      return [renda('ren1', 'holerite', 'Último contracheque', 'E/ou 3 meses de extratos bancários',
        ['holerite', 'extrato'], { periodoMeses: m })];
    }
    if (p === 'emp') {
      return [contrato('ren1'), renda('ren2', 'extrato', 'IR ou extratos PF',
        'IR ou 3 meses de extratos PF', ['ir', 'extrato'], { periodoMeses: m })];
    }
    if (p === 'aut') {
      return [renda('ren1', 'extrato', 'IR ou extratos PF', 'IR ou 3 meses de extratos PF',
        ['ir', 'extrato'], { periodoMeses: m })];
    }
    return [contrato('ren1'), renda('ren2', 'extrato', 'Comprovante da empresa',
      '3 meses de extratos PJ, IR ou Declaração do Simples', ['extrato', 'ir', 'simples'], { periodoMeses: m })];
  }

  function listarItens(cfg) {
    var modalidade = cfg.modalidade === 'avista' ? 'invest' : cfg.modalidade;
    var prov = cfg.modalidade === 'assoc' && ASSOCIATIVO_PROVISORIO;
    var lista = [];

    (cfg.compradores || []).forEach(function (c, i) {
      function add(grupo, d) {
        lista.push({
          id: i + ':' + d.chave, comprador: i, grupo: grupo, chave: d.chave,
          titulo: d.titulo, detalhe: d.detalhe, icone: d.icone, tipos: d.tipos.slice(),
          todosOsTipos: !!d.todosOsTipos,
          quantidade: d.quantidade == null ? 1 : d.quantidade,
          periodoMeses: d.periodoMeses == null ? null : d.periodoMeses,
          validadeDias: d.validadeDias == null ? null : d.validadeDias,
          confirmarAtualizada: !!d.confirmarAtualizada,
          provisorio: prov
        });
      }
      var civil = CIVIL_DOC[c.civil] || CIVIL_DOC.solt;

      add('pessoais', { chave: 'id', icone: 'identidade', titulo: 'Documento de identificação',
        detalhe: 'RG e CPF, CNH, Passaporte ou RNE', tipos: TIPOS_ID.slice() });
      add('pessoais', { chave: 'civil', icone: 'alianca', titulo: civil.titulo, detalhe: civil.detalhe,
        tipos: civil.tipos, todosOsTipos: civil.todosOsTipos, confirmarAtualizada: true });
      add('pessoais', { chave: 'resid', icone: 'casa', titulo: 'Comprovante de residência',
        detalhe: 'Em nome do titular, dos últimos 90 dias', tipos: ['resid', 'decl_resid'], validadeDias: 90 });
      if (cfg.modalidade === 'assoc') {
        add('pessoais', { chave: 'ctps', icone: 'maleta', titulo: 'Carteira de Trabalho',
          detalhe: 'Páginas de identificação e contrato', tipos: ['ctps'] });
      }

      var rendas = cfg.modalidade === 'assoc' ? rendaAssociativo(c.perfil) : rendaTabela(modalidade, c.perfil, !!c.informal);
      rendas.forEach(function (r) { add('financeiros', r); });

      if (c.fgts) {
        add('financeiros', { chave: 'fgts', icone: 'moedas', titulo: 'Documentos do FGTS',
          detalhe: 'CTPS, extrato do FGTS e IR com recibo', tipos: ['ctps', 'fgts', 'ir'], todosOsTipos: true });
      }
    });
    return lista;
  }

  var api = {
    MODALIDADES: MODALIDADES, PERFIS: PERFIS, CIVIS: CIVIS,
    ASSOCIATIVO_PROVISORIO: ASSOCIATIVO_PROVISORIO, AVISOS_GERAIS: AVISOS_GERAIS,
    listarItens: listarItens
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  else { raiz.DocRegras = api; }
})(this);
