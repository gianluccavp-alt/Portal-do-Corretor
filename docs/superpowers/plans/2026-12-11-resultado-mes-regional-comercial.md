# Resultado do mês: regional comercial inteira — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O `/resultado-mes` passa a cobrir SP Capital, SP Interior e Rio de Janeiro, com filtro "Regional comercial" (Direcional/Riva por regional) e cidades agrupadas por regional.

**Architecture:** O Apps Script troca os três relatórios do Salesforce por consultas SOQL (como as cotações já fazem) e grava abas novas com as mesmas colunas de hoje mais Regional comercial, Unidade de Negócio e Cidade. As regras (`assets/resultado-mes.js`) leem essas colunas e ganham o filtro `g.regionais`. A tela ganha o quarto filtro e títulos no seletor de cidade.

**Tech Stack:** HTML/JS sem build (ES5 nos `.gs` e em `assets/`), Google Apps Script, Salesforce REST (SOQL, API v62.0), testes com `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-resultado-mes-regional-comercial-design.md`

## Global Constraints

- Filtro com 6 opções, nesta ordem e com estes rótulos: `SPC Direcional`, `SPC Riva`, `SPI Direcional`, `SPI Riva`, `RJ Direcional`, `RJ Riva`. Vazio = "Todas as regionais" (soma tudo); várias marcadas = soma.
- Marca vem de `Empreendimento__r.UnidadeDeNegocio__c`. Nunca de `Opportunity.Unidade_De_Neg_cio__c` nem de `UnidadeNegocio__c`.
- Regional vem de `Empreendimento__r.Regional_Comercial__c`: `SP CAPITAL` → SPC, `SP INTERIOR` → SPI, `RJ` → RJ.
- Distratadas continuam contando: as abas de vendas NÃO têm a coluna `Oportunidade: Status Contrato`.
- Nenhuma execução de relatório do Salesforce (cota de 500/h da empresa). Só SOQL.
- Repo público: nenhuma senha, sessão ou dado de cliente em arquivo versionado. Nunca rodar `configurarSenhaResultado`.
- O SPI do painel novo bate com o atual (mês a mês) antes de publicar.
- Textos da tela: "Relatório de vendas · Regional SP e RJ", "Grupo Direcional · Regional SP e RJ", `<title>` "Resultado do mês · Vendas". Títulos do seletor de cidade: "SP Capital", "SP Interior", "Rio de Janeiro".

## Review Focus

1. **OP com mais de um contrato, ou só com contrato cancelado.** Esperado: uma linha por OP; OP cujos contratos são todos "Cancelado" fica fora; OP sem contrato entra (como no relatório "com ou sem contrato"). Teste na Task 1.
2. **Cidade do cadastro com caixa e acento variando ("SÃO PAULO", "São Paulo", "DUQUE DE CAXIAS").** Esperado: um nome só por cidade ("São Paulo", "Duque de Caxias"). Teste na Task 3.
3. **Empreendimento sem Regional comercial ou sem Unidade de Negócio no cadastro.** Esperado: a venda aparece com "Todas as regionais" e some quando alguma regional é marcada; cidade sem cadastro = "Outras". Teste na Task 3.
4. **Regional marcada que tira do seletor uma cidade/empreendimento já escolhido.** Esperado: a escolha que ficou fora é desmarcada e os números não ficam zerados por um filtro invisível. Teste na Task 3 (`ajustarGeral`).
5. **Busca dentro do seletor de cidade agrupado.** Esperado: título cujo grupo ficou sem itens visíveis some junto. Verificação no navegador na Task 4.

---

## Arquivos

| Arquivo | Muda o quê |
|---|---|
| `docs/apps-script-vendas-salesforce.gs` | consultas SOQL de vendas e D4Sign, abas novas, filtro das cotações; sai o código de relatório Analytics |
| `docs/apps-script-resultado-mes.gs` | só comentários/nomes de aba (lê `CONFIG.relatorios`) |
| `assets/resultado-mes.js` | colunas novas, `regionalDe`, `cidadeDe`, `canalDe`, `filtrarGeral`, `ajustarGeral`, `REGIONAIS` |
| `assets/seletor.js` | suporte a `<optgroup>` (títulos não clicáveis) |
| `assets/resultado-mes-app.js` | filtro novo, cidades agrupadas, cascata, `limparImob`, textos |
| `resultado-mes.html` | campo `g-regional`, textos, barra com 4 campos |
| `scripts/salesforce-relatorios.mjs` | gera `dados-locais/resultado-mes.json` pelas mesmas consultas |
| `tests/resultado-mes-vendas-gs.test.js` (novo), `tests/resultado-mes-cotacoes-gs.test.js`, `tests/resultado-mes-d4sign-gs.test.js`, `tests/resultado-mes.test.js` | testes |

Trabalhe numa branch nova a partir da `main` (ex.: `feat/resultado-mes-regional-comercial`). Rode todos os testes com `node --test tests/`.

---

### Task 1: Vendas por SOQL no Apps Script

**Files:**
- Modify: `docs/apps-script-vendas-salesforce.gs` (CONFIG em ~47-62, `executar_` ~113-150, `puxarRelatorio_` ~257)
- Test: `tests/resultado-mes-vendas-gs.test.js` (novo, no molde de `tests/resultado-mes-cotacoes-gs.test.js`: carrega os dois `.gs` num `vm` context)

**Interfaces:**
- Produces:
  - `CONFIG.relatorios` passa a ter `{ aba: 'VENDAS REGIONAL', vendas: 'historico' }` e `{ aba: 'VENDAS REGIONAL 2.0', vendas: 'ano' }` no lugar das duas entradas XIMENES (as entradas de D4Sign e cotações mudam na Task 2).
  - `REGIONAIS_SF = "((Empreendimento__r.Regional_Comercial__c IN ('SP INTERIOR','SP CAPITAL') AND Regional__c = 'SP') OR (Empreendimento__r.Regional_Comercial__c = 'RJ' AND Regional__c = 'RJ'))"`
  - `VENDAS_COLUNAS`: array `[cabecalho, campo, tipo]` no formato de `COTACOES_COLUNAS`, com os 20 cabeçalhos exatos do relatório (`Data da venda`, `Fase`, `Identificador`, `Empreendimento`, `Nome da oportunidade`, `Imobiliária`, `Contato Corretor Proprietario`, `FID`, `Cliente assinou PCV`, `Data Confirmação Venda 2.0`, `Boleto/PIX Pago`, `Cartão Pago`, `Valor Real de Venda`, `Ranking`, `Venda Comercial?`, `Venda facilitada`, `Origem da Conta`, `Data 1º envio secretaria`, `Gerente regional`, `Diretor de vendas`) + `Regional comercial` (`Empreendimento__r.Regional_Comercial__c`), `Unidade de Negócio` (`Empreendimento__r.UnidadeDeNegocio__c`), `Cidade` (`Empreendimento__r.CidadeObra__c`).
  - `vendasSoql_(tipo: 'historico'|'ano') -> string`
  - `linhasVendas_(registros: Object[]) -> Array[]` (uma linha por OP)
  - `puxarVendas_(rel) -> { headers, types, rows }`; `puxarRelatorio_(rel)` despacha para ela quando `rel.vendas`.

- [ ] **Step 1: Write the failing tests** em `tests/resultado-mes-vendas-gs.test.js`:

```js
test('carregador traz vendas por consulta, sem relatorio', () => {
  const rel = contexto().CONFIG.relatorios.filter((r) => r.vendas);
  assert.deepEqual(json(rel), [{ aba: 'VENDAS REGIONAL', vendas: 'historico' }, { aba: 'VENDAS REGIONAL 2.0', vendas: 'ano' }]);
});
test('consulta do historico repete os filtros do relatorio', () => {
  const q = contexto().vendasSoql_('historico');
  ['Proposta Reprovada', "Name LIKE '%taxa%'", "Name LIKE '%COMAP%'", "Imobiliaria__r.Name != '--'",
   'DirecionalVendas__c = true OR Termo_de_reserva__c = true', "Regional_Comercial__c = 'RJ' AND Regional__c = 'RJ'",
   "FROM Contratos__r"].forEach((t) => assert.ok(q.includes(t), t));
  assert.ok(!q.includes('DataConfirmacaoVenda2__c = THIS_YEAR'));
});
test('consulta 2.0 nao exclui Proposta Reprovada e pega o ano corrente', () => {
  const q = contexto().vendasSoql_('ano');
  assert.ok(!q.includes("'Proposta Reprovada'"));
  assert.ok(q.includes('DataConfirmacaoVenda2__c = THIS_YEAR'));
});
test('uma linha por OP: contrato cancelado ignorado, OP so com cancelado sai, sem contrato entra', () => {
  const c = contexto();
  const op = (n, contratos) => ({ Name: 'OP-' + n, Cotacao__r: { TotalRecebidoBoleto__c: n === 1 ? 1 : 0.5, Total_Recebido_Cartao__c: null },
    Empreendimento__r: { Name: 'E', Regional_Comercial__c: 'SP CAPITAL', UnidadeDeNegocio__c: 'Riva', CidadeObra__c: 'SÃO PAULO' },
    Contratos__r: contratos === null ? null : { records: contratos } });
  const linhas = c.linhasVendas_([
    op(1, [{ Status: 'Cancelado', Data_1_envio_secretaria__c: '2026-01-01T10:00:00.000+0000' }, { Status: 'Ativado', Data_1_envio_secretaria__c: '2026-02-01T10:00:00.000+0000' }]),
    op(2, [{ Status: 'Cancelado', Data_1_envio_secretaria__c: null }]),
    op(3, null)
  ]);
  const cab = c.VENDAS_COLUNAS.map((x) => x[0]);
  const col = (l, h) => l[cab.indexOf(h)];
  assert.deepEqual(linhas.map((l) => col(l, 'Nome da oportunidade')), ['OP-1', 'OP-3']);
  assert.equal(col(linhas[0], 'Data 1º envio secretaria'), '2026-02-01T10:00:00.000+0000');
  assert.equal(col(linhas[0], 'Boleto/PIX Pago'), 'Sim');
  assert.equal(col(linhas[1], 'Boleto/PIX Pago'), 'Não');
  assert.equal(col(linhas[0], 'Cartão Pago'), 'Não');
  assert.equal(col(linhas[0], 'Regional comercial'), 'SP CAPITAL');
  assert.equal(col(linhas[0], 'Unidade de Negócio'), 'Riva');
  assert.ok(!cab.includes('Oportunidade: Status Contrato'));
});
```

- [ ] **Step 2: Run** `node --test tests/resultado-mes-vendas-gs.test.js`. Expected: FAIL (`vendasSoql_ is not a function`).

- [ ] **Step 3: Implement** em `docs/apps-script-vendas-salesforce.gs`:
  - `vendasSoql_(tipo)`: `SELECT <campos de VENDAS_COLUNAS menos os 3 calculados>, Cotacao__r.TotalRecebidoBoleto__c, Cotacao__r.Total_Recebido_Cartao__c, (SELECT Status, Data_1_envio_secretaria__c FROM Contratos__r ORDER BY CreatedDate DESC) FROM Opportunity WHERE StageName NOT IN (<14 fases do filtro 1 da spec; sem 'Proposta Reprovada' quando tipo === 'ano'>) AND (NOT Name LIKE '%taxa%') AND (NOT Name LIKE '%COMAP%') AND Imobiliaria__r.Name != '--' AND (DirecionalVendas__c = true OR Termo_de_reserva__c = true) AND <REGIONAIS_SF>` + `AND DataConfirmacaoVenda2__c = THIS_YEAR` quando `'ano'`.
  - `linhasVendas_`: para cada OP, contratos = `Contratos__r.records` ou `[]`; se há contratos e todos têm `Status === 'Cancelado'`, pula; senão usa o primeiro não cancelado (o mais recente, pela ordem da subconsulta) para `Data 1º envio secretaria`. `Boleto/PIX Pago` = `'Sim'` se `TotalRecebidoBoleto__c >= 1`, senão `'Não'`; idem `Cartão Pago` com `Total_Recebido_Cartao__c`. Demais colunas por `campo_`.
  - `puxarVendas_(rel)`: `consultar_(vendasSoql_(rel.vendas))`; confere `registros.length === total` (mesma mensagem `CONTAGEM:` das cotações); devolve `{ headers, types, rows: linhasVendas_(registros) }`. A contagem confere OPs; linhas puladas por contrato cancelado são esperadas.
  - `executar_`: entradas `vendas` vão por `puxarComTentativas_` como as de relatório hoje.

- [ ] **Step 4: Run** `node --test tests/resultado-mes-vendas-gs.test.js`. Expected: PASS.

- [ ] **Step 5: Conferir a consulta no Salesforce de verdade** (SOQL não gasta a cota): com a sessão do `.env`, rode `vendasSoql_('historico')` via `curl -G .../query --data-urlencode "q=..."` e confirme `totalSize` > 0 e sem erro de sintaxe. Se a sessão expirou, peça ao usuário para rodar `./scripts/salesforce-login.sh` (ele digita a senha).

- [ ] **Step 6: Commit**

```bash
git add docs/apps-script-vendas-salesforce.gs tests/resultado-mes-vendas-gs.test.js
git commit -m "feat(resultado-mes): vendas da regional inteira por SOQL no Apps Script"
```

### Task 2: D4Sign e cotações da regional inteira; sai o código de relatório

**Files:**
- Modify: `docs/apps-script-vendas-salesforce.gs` (CONFIG, `COTACOES_COLUNAS`/`COTACOES_FILTRO` ~175-209, `D4SIGN_FILTRO`/`horaDosEnvios_` ~282-318, bloco Analytics ~255-420)
- Modify: `docs/apps-script-resultado-mes.gs` (comentários das linhas 7-9 com os nomes novos das abas)
- Modify: `tests/resultado-mes-cotacoes-gs.test.js`, `tests/resultado-mes-d4sign-gs.test.js`

**Interfaces:**
- Consumes: `REGIONAIS_SF` (Task 1), `consultar_`, `campo_`.
- Produces:
  - `CONFIG.relatorios` final: `[{ aba: 'VENDAS REGIONAL', vendas: 'historico' }, { aba: 'VENDAS REGIONAL 2.0', vendas: 'ano' }, { aba: 'Envios D4Sign', d4sign: true }, { aba: 'Cotações', cotacoes: true }]`
  - `D4SIGN_COLUNAS` com os cabeçalhos exatos de hoje: `Envio D4Sign: Nome de Envio D4Sign` (`Envio_D4Sign__r.Name`), `Template` (`Template__r.Name`), `Envio D4Sign: LInk do documento` (`Envio_D4Sign__r.link_documento__c`), `Envio D4Sign: Oportunidade` (`Envio_D4Sign__r.Oportunidade__r.Name`), `Envio D4Sign: Status` (`Envio_D4Sign__r.StatusName__c`), `Envio D4Sign: Cliente assinou?` (`Envio_D4Sign__r.Cliente_Assinou__c`), `Envio D4Sign: Data de criação` (`Envio_D4Sign__r.CreatedDate`, tipo `datetime`).
  - `puxarD4sign_() -> { headers, types, rows }` sobre `FROM Documento_Enviado__c WHERE Template__r.Name LIKE '%PCV%' AND <REGIONAIS_SF com o prefixo Envio_D4Sign__r.Oportunidade__r.>`.
  - `COTACOES_COLUNAS` ganha `Regional comercial`, `Unidade de Negócio`, `Cidade` (via `Opportunity.Empreendimento__r.…`). `COTACOES_FILTRO = "Opportunity.RegionalComercial__c IN ('SP INTERIOR','SP CAPITAL','RJ') AND Status IN ('Aprovada', 'Cancelada')"`.
  - `puxarRelatorio_(rel)` vira só um despacho: `rel.cotacoes` → `puxarCotacoes_()`, `rel.d4sign` → `puxarD4sign_()`, `rel.vendas` → `puxarVendas_(rel)`. Saem `porParticoes_`, `comPeriodo_`, `pedaco`/filtro por data, `total_`, `rodar_`, `corpoRelatorio_`, `achatar_`, `horaDosEnvios_`, `D4SIGN_FILTRO`, `CONFIG.limiteApi` e o comentário de "19 execuções" no topo (troque por: carga só por SOQL, não gasta a cota de relatórios).

- [ ] **Step 1: Atualizar os testes que falham com a mudança:**
  - em `resultado-mes-cotacoes-gs.test.js`: troque `'Cotações SPI'` por `'Cotações'` em todos os lugares; acrescente `assert.ok(contexto().COTACOES_FILTRO.includes("'SP CAPITAL'") && contexto().COTACOES_FILTRO.includes("'RJ'"))`.
  - em `resultado-mes-d4sign-gs.test.js`: substitua os testes de `horaDosEnvios_` por um teste de `puxarD4sign_` com `consultar_` falso que devolve um registro e confere `rows[0][headers.indexOf('Envio D4Sign: Data de criação')] === '2026-12-02T21:58:00.000+0000'`, `types[...] === 'datetime'` e `headers` igual à lista de `D4SIGN_COLUNAS`; e um teste que a consulta contém `Template__r.Name LIKE '%PCV%'` e `Envio_D4Sign__r.Oportunidade__r.Empreendimento__r.Regional_Comercial__c`.
  - teste novo: `CONFIG.relatorios` igual à lista final acima.

- [ ] **Step 2: Run** `node --test tests/resultado-mes-cotacoes-gs.test.js tests/resultado-mes-d4sign-gs.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement** as mudanças da lista Interfaces. `gravarAba_` já formata `datetime`; confira que o `CreatedDate` da SOQL (string ISO com `+0000`) vira data na planilha como as cotações já fazem.

- [ ] **Step 4: Run** `node --test tests/`. Expected: PASS (todos, inclusive `resultado-mes-pendencias-gs` e `resultado-mes-atualizar`).

- [ ] **Step 5: Conferir as duas consultas no Salesforce** como no Step 5 da Task 1. Registre o `totalSize` do D4Sign só do SPI (`Regional_Comercial__c = 'SP INTERIOR'`) contra o número de linhas atual da aba "Envios D4Sign": o relatório filtra pelo nome da cotação e a consulta pela regional da OP, então a diferença precisa ser explicada (ex.: vários documentos PCV por envio) antes da Task 6.

- [ ] **Step 6: Commit**

```bash
git add docs/apps-script-vendas-salesforce.gs docs/apps-script-resultado-mes.gs tests/resultado-mes-cotacoes-gs.test.js tests/resultado-mes-d4sign-gs.test.js
git commit -m "feat(resultado-mes): D4Sign e cotacoes da regional inteira por SOQL"
```

### Task 3: Regras — regional, cidade do cadastro, canal e filtro

**Files:**
- Modify: `assets/resultado-mes.js` (`COLUNAS` ~48, `CIDADES` ~80-140, `cidadeDe`/`canalDe` ~196-203, `lerLinha` ~206, `filtrarGeral` ~490, `api` ~692)
- Test: `tests/resultado-mes.test.js`

**Interfaces:**
- Consumes: abas com as colunas `Regional comercial`, `Unidade de Negócio`, `Cidade` (Tasks 1-2).
- Produces:
  - `COLUNAS.regional = 'Regional comercial'`, `COLUNAS.marca = 'Unidade de Negócio'`, `COLUNAS.cidade = 'Cidade'`.
  - `REGIONAIS`: `[{ id: 'SPC-Direcional', rotulo: 'SPC Direcional', regional: 'SPC' }, …]` nas 6 posições da Global Constraints; `REGIOES = [{ id: 'SPC', titulo: 'SP Capital' }, { id: 'SPI', titulo: 'SP Interior' }, { id: 'RJ', titulo: 'Rio de Janeiro' }]`.
  - `regionalDe(regionalSf: string, marca: string) -> string` → `'SPI-Riva'` etc., `''` se faltar algum dos dois ou valor desconhecido.
  - `cidadeDe(emp: string, cidadeCadastro?: string) -> string`: exceção do empreendimento → cadastro padronizado → `'Outras'`.
  - Cada venda de `lerLinha` ganha `regional` (`'SPC-Direcional'`…`''`) e `regiao` (`'SPC'|'SPI'|'RJ'|''`).
  - `canalDe(imob)`: `'house'` para `VENDAS SPI|SPC|RJ` e `DDS SPI|SPC|RJ`; `'canal'` para `CANAL IMOB`.
  - `geral` ganha `regionais: string[]` (ids de `REGIONAIS`); `filtrarGeral` exige `!g.regionais.length || g.regionais.indexOf(v.regional) >= 0`.
  - `ajustarGeral(g, todas) -> g`: remove de `g.cidades` e `g.emps` o que nenhuma venda das regionais marcadas tem.
  - Exporta `REGIONAIS`, `REGIOES`, `regionalDe`, `ajustarGeral`.

- [ ] **Step 1: Write the failing tests** em `tests/resultado-mes.test.js`:

```js
test('regional comercial: regional do empreendimento + marca', () => {
  assert.equal(R.regionalDe('SP CAPITAL', 'Riva'), 'SPC-Riva');
  assert.equal(R.regionalDe('SP INTERIOR', 'Direcional'), 'SPI-Direcional');
  assert.equal(R.regionalDe('RJ', 'Riva'), 'RJ-Riva');
  assert.equal(R.regionalDe('MG', 'Riva'), '');
  assert.equal(R.regionalDe('RJ', ''), '');
  assert.deepEqual(R.REGIONAIS.map((r) => r.rotulo), ['SPC Direcional', 'SPC Riva', 'SPI Direcional', 'SPI Riva', 'RJ Direcional', 'RJ Riva']);
});
test('cidade vem do cadastro padronizada; excecoes do comercial valem', () => {
  assert.equal(R.cidadeDe('X', 'SÃO PAULO'), 'São Paulo');
  assert.equal(R.cidadeDe('Y', 'DUQUE DE CAXIAS'), 'Duque de Caxias');
  assert.equal(R.cidadeDe('Z', 'Nova Iguaçu'), 'Nova Iguaçu');
  assert.equal(R.cidadeDe('Compra e Venda de Bens Imóveis V - BNDU SPI', 'Belo Horizonte'), 'Ribeirão Preto');
  assert.equal(R.cidadeDe('Reserva Antonieta', 'LIMEIRA'), 'Campinas');
  assert.equal(R.cidadeDe('Sem cadastro', ''), 'Outras');
});
test('house e canal nas tres regionais', () => {
  assert.equal(R.canalDe('RIVA VENDAS SPC - EQUIPE ADRIANA MARIAH'), 'house');
  assert.equal(R.canalDe('DIRECIONAL VENDAS RJ - EQUIPE DANIELE BARROS'), 'house');
  assert.equal(R.canalDe('DDS SPC – EQUIPE ZONA LESTE'), 'house');
  assert.equal(R.canalDe('RJGC - CANAL IMOB TRIP - PJ - EDNA MENDONÇA'), 'canal');
  assert.equal(R.canalDe('SPC - CANAL IMOB PJ - RAFAEL SHIMURA'), 'canal');
  assert.equal(R.canalDe('EMCCAMP'), '');
});
test('filtro de regionais: vazio = tudo, varias = soma, sem regional so aparece em tudo', () => {
  const v = [{ regional: 'SPC-Riva', emp: 'a', cidade: 'São Paulo', canal: 'house' },
             { regional: 'RJ-Direcional', emp: 'b', cidade: 'Rio de Janeiro', canal: 'house' },
             { regional: '', emp: 'c', cidade: 'Outras', canal: 'house' }];
  const g = (regionais) => ({ emps: [], cidades: [], canal: '', regionais });
  assert.equal(R.filtrarGeral(v, g([])).length, 3);
  assert.deepEqual(R.filtrarGeral(v, g(['SPC-Riva', 'RJ-Direcional'])).map((x) => x.emp), ['a', 'b']);
});
test('ajustarGeral desmarca cidade e empreendimento fora das regionais', () => {
  const v = [{ regional: 'SPC-Riva', emp: 'a', cidade: 'São Paulo' }, { regional: 'RJ-Riva', emp: 'b', cidade: 'Rio de Janeiro' }];
  const g = R.ajustarGeral({ emps: ['a', 'b'], cidades: ['São Paulo', 'Rio de Janeiro'], canal: '', regionais: ['RJ-Riva'] }, v);
  assert.deepEqual(g.emps, ['b']);
  assert.deepEqual(g.cidades, ['Rio de Janeiro']);
});
```

  E um teste de `lerLinha` com cabeçalho contendo as 3 colunas novas que confere `regional`, `regiao` e `cidade` da venda.

- [ ] **Step 2: Run** `node --test tests/resultado-mes.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement** as funções da lista Interfaces.
  - Padronização da cidade: minúsculas e depois maiúscula na primeira letra de cada palavra, com `de, do, da, dos, das, e` em minúsculas (exceto a primeira palavra).
  - O mapa `CIDADES` vira `CIDADES_EXCECAO` com só as duas decisões do comercial. Ele é consultado antes do cadastro.
  - Atualize o comentário de cabeçalho do arquivo com as regras de 11/12/2026.
  - Atualize `geralVazio()` em `assets/resultado-mes-app.js` para incluir `regionais: []` (é a única linha do app nesta task, para não quebrar o `filtrarGeral`).

- [ ] **Step 4: Run** `node --test tests/`. Expected: PASS. Se testes antigos usam `cidadeDe('Village Gaia')` sem cadastro, passe a cidade nos dados do teste em vez de manter o mapa antigo.

- [ ] **Step 5: Commit**

```bash
git add assets/resultado-mes.js assets/resultado-mes-app.js tests/resultado-mes.test.js
git commit -m "feat(resultado-mes): regional comercial, cidade do cadastro e House/Canal em SPC e RJ"
```

### Task 4: Tela — filtro Regional comercial e cidades agrupadas

**Files:**
- Modify: `assets/seletor.js` (`montarLista` ~92, `filtrar` ~118)
- Modify: `resultado-mes.html` (filtros ~630-640, textos 7, 545, 568, 580, 660; CSS da barra e `.sel-grupo`)
- Modify: `assets/resultado-mes-app.js` (`preencherGerais` ~867, `iniciarControles` ~1790, listeners ~1834-1845, chips ~737-741, `limparImob` ~124-137)

**Interfaces:**
- Consumes: `R.REGIONAIS`, `R.REGIOES`, `R.ajustarGeral`, `venda.regiao`, `geral.regionais` (Task 3).
- Produces: `<select id="g-regional" multiple>` criado com `Seletor.criar($('g-regional'), { vazio: 'Todas as regionais', varias: 'regionais' })`; `Seletor` aceita `<optgroup label>` e desenha um `div.sel-grupo` (role `presentation`, sem `tabIndex`) antes das opções do grupo.

- [ ] **Step 1: `seletor.js` com grupos.** Em `montarLista`, quando `o.parentNode.tagName === 'OPTGROUP'` e é a primeira opção daquele grupo, inserir `el('div', 'sel-grupo', grupo.label)` antes do item. Em `filtrar`, esconder `.sel-grupo` cujos itens seguintes (até o próximo grupo) estão todos escondidos. `itens()` e o teclado continuam ignorando `.sel-grupo` (filtre por `.sel-item`). Seletores sem `optgroup` não mudam.

- [ ] **Step 2: HTML.**
  - Acrescentar o campo `Regional comercial` como **primeiro** campo da barra: `<div class="campo"><label class="lab" for="g-regional">Regional comercial</label><select class="inp" id="g-regional" multiple></select></div>`.
  - Ajustar o grid da barra para 4 campos e o botão de limpar.
  - CSS de `.sel-grupo`: rótulo em versalete pequeno no tom de `.lab`, não clicável, com espaço acima dos grupos seguintes.
  - Trocar os textos da Global Constraints e o aviso da linha 660 para "a aba Cotações ainda não tem dados".

- [ ] **Step 3: App.**
  - `preencherGerais`: encher `g-regional` com `R.REGIONAIS` (value `id`, texto `rotulo`).
  - Cidades: `<optgroup>` por `R.REGIOES`, só das regiões com venda depois do filtro de regionais. Ordem alfabética dentro de cada grupo e "Outras" num grupo sem título no fim.
  - Empreendimentos: só os das regionais marcadas, como já acontece com cidade.
  - Listener de `g-regional`: `estado.geral.regionais = selecionados(this); estado.geral = R.ajustarGeral(estado.geral, estado.todas); aplicarGeral();`.
  - `g-limpar` desabilitado só sem nenhum dos 4 filtros. Chip `Regional: n` em ~739.
  - `limparImob`: tratar também `DIRECIONAL VENDAS (SPC|RJ)`, `RIVA VENDAS (SPC|RJ)`, `DDS (SPI|SPC|RJ)`, `(SPC|RJ|RJGC) - CANAL IMOB …`. Acrescentar `SPC`, `RJ`, `RJGC`, `DDS` em `SIGLAS`.

- [ ] **Step 4: Verificar no navegador** com o servidor `portal-do-corretor` de `.claude/launch.json` em `/resultado-mes.html?demo`:
  - console sem erros;
  - 6 opções na ordem certa;
  - marcar "RJ Riva" muda os cards e o gráfico do ano;
  - cidade com títulos;
  - busca "pa" esconde títulos vazios;
  - marcar SPC depois de escolher Campinas desmarca Campinas;
  - layout em 375 px e em desktop.

  Screenshot dos dois tamanhos.

- [ ] **Step 5: Run** `node --test tests/`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add assets/seletor.js assets/resultado-mes-app.js resultado-mes.html
git commit -m "feat(resultado-mes): filtro Regional comercial e cidades agrupadas por regional"
```

> O passo 4 depende de dados de demonstração com as colunas novas. Se a Task 5 ainda não rodou, faça a Task 5 antes deste passo.

### Task 5: Dados locais pelo mesmo caminho

**Files:**
- Modify: `scripts/salesforce-relatorios.mjs`

**Interfaces:**
- Consumes: `vendasSoql_`, `linhasVendas_`, `D4SIGN_COLUNAS`, `COTACOES_COLUNAS` do `.gs`. O script carrega o `.gs` num `vm` context, como os testes fazem, para não duplicar consultas.
- Produces: `dados-locais/resultado-mes.json` no mesmo formato que o `?demo` lê hoje, com as abas novas (`VENDAS REGIONAL`, `VENDAS REGIONAL 2.0`, `Envios D4Sign`, `Cotações`).

- [ ] **Step 1:** Trocar `RELATORIOS`/execução Analytics por chamadas `/query` com paginação (`nextRecordsUrl`), usando a sessão do `.env`. Manter a mensagem "Sessao do Salesforce expirada. Rode ./scripts/salesforce-login.sh" no 401.
- [ ] **Step 2:** Rodar `node scripts/salesforce-relatorios.mjs` e conferir no JSON: as 4 abas, linhas de SPC, SPI e RJ, e as colunas novas preenchidas. O arquivo fica fora do git (`dados-locais/` está no `.gitignore`).
- [ ] **Step 3: Commit**

```bash
git add scripts/salesforce-relatorios.mjs
git commit -m "chore(resultado-mes): dados locais da regional inteira por SOQL"
```

### Task 6: Conferência do SPI e publicação

Nada de código novo. Esta task para e pede o usuário quando indicado.

- [ ] **Step 1: Conferir o SPI.** Pegue três meses fechados (setembro, outubro e novembro de 2026) e compare o painel novo, filtrado em SPI Direcional + SPI Riva no `?demo`, com produção (`produtosdirecional.vercel.app/resultado-mes`). Compare quantidade e VGV de comercial, facilitada e total. Diferença sem explicação na spec = parar e investigar antes de seguir.
- [ ] **Step 2: Atualizar o Apps Script** pelo Claude in Chrome, seguindo a memória "salesforce-api": `pbcopy` de cada `.gs`, `cmd+a`/`cmd+v`, conferir o SHA-1. Rodar `atualizarAgora` uma vez e conferir no log as quatro abas novas com linhas das três regionais. Publicar uma nova versão do App da Web na mesma URL. Nunca rodar `configurarSenhaResultado`.
- [ ] **Step 3:** Abrir PR para a `main` com o resultado da conferência no corpo. Publicar só com o OK do usuário.
- [ ] **Step 4: Depois do OK.**
  - Na skill `~/.claude/skills/resultado-vendas-regional/SKILL.md`, acrescentar no topo que ela está obsoleta (o painel único cobre SPC e RJ desde 11/12/2026).
  - Atualizar a memória `resultado-mes-regional-comercial`.
  - As abas antigas da planilha só são apagadas quando o usuário pedir.
