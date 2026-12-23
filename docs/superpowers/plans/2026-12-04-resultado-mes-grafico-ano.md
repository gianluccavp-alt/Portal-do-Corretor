# Gráfico do ano por mês: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Card de colunas empilhadas em `/resultado-mes` com o VGV de cada mês do ano filtrado, dividido em comerciais, facilitadas convertidas, a comunicar e canceladas.

**Architecture:** A aba nova "Cotações SPI" entra no carregador do Salesforce. O Web App passa a devolver as cotações das OPs da resposta. A página faz uma busca própria do ano. Uma função pura em `resultado-mes.js`, com testes, monta os 12 meses × 4 partes. O app desenha o card, o filtro do card e o popup de OPs no visual de vidro da página.

**Tech Stack:** HTML/CSS/JS sem build, `node --test`, Google Apps Script.

**Spec:** `docs/superpowers/specs/2026-12-04-resultado-mes-grafico-ano-design.md`. Telas: https://claude.ai/artifact/LybXV9Eg9TkgeJittnVTJs

## Global Constraints

- Sem biblioteca nova; JS em ES5, no estilo dos arquivos atuais (`function`, `var`).
- **Fases comunicadas** (convertida): Contrato comunicado, Contrato com pendência comercial, Enviado para Aprovação, Repassado, Fechado e ganho, Em cessão. Comparar sem acento e em minúsculas.
- **Ordem das checagens:** cancelada → convertida → a comunicar → comercial. Cada OP cai em uma parte só.
- **Mês:** Data Confirmação 2.0; sem ela, Data da venda. Vale para todas as partes.
- **Total da coluna:** comerciais + convertidas + a comunicar. As canceladas ficam fora.
- **Ficam fora:** RTC e contrato distratado, mesmo que a OP tenha cotação cancelada.
- **Filtros:** valem os do topo (`filtrarGeral`), mais o filtro do card (imobiliárias, gerentes, diretores). O período e os filtros da lista não valem.
- **Ano:** o do primeiro mês do período (`estado.mes.slice(0, 4)`).
- **Cores:** comercial `#E4032B`, convertida `#F59AAA`, a comunicar `#9AA1A5`, cancelada listrada `#5B6266`.
- O repositório é público: nunca colocar senha no código. Nunca executar `configurarSenhaResultado`.
- Cota do Salesforce: 500 relatórios por hora para a empresa toda. Nada de cargas de teste em sequência.

## Review Focus

1. **OP com uma cotação Aprovada e outras Canceladas** não é cancelada. Teste na Task 2.
2. **Facilitada sem nenhuma cotação**, ou sem a aba de cotações, vira "a comunicar", nunca cancelada. Teste na Task 2.
3. **Status escrito de outro jeito** ("Aprovado", "CANCELADA", com acento): comparar pelo começo, `aprovad` e `cancelad`, depois de `semAcento`. Teste na Task 2.
4. **Convertida sem Data 1º envio secretaria ou sem Confirmação 2.0** fica fora da média de dias, que nunca vira `NaN`. Se nenhuma tem as duas datas, a média é `null`. Teste na Task 2.
5. **Período com meses de anos diferentes** ou trimestre: o gráfico usa o ano do primeiro mês, e mês futuro ou sem venda vem com zeros. Teste do ano na Task 2; o mês futuro é conferido no navegador na Task 6.

---

### Task 1: aba Cotações SPI e cotações na resposta do Web App

**Files:**
- Modify: `docs/apps-script-vendas-salesforce.gs:42-47` (CONFIG.relatorios)
- Modify: `docs/apps-script-resultado-mes.gs` (filtro das abas de venda em `resMes_`, `return` de `resMes_`, função nova)

**Interfaces:**
- Produces: a resposta de `acao: 'mes'` ganha `cotacoes: { cabecalho: ['Oportunidade', 'Status'], linhas: [['OP-123', 'Cancelada'], …] } | null`. São só as OPs da resposta, uma linha por cotação.

- [ ] **Step 1:** Acrescentar `{ aba: 'Cotações SPI', id: '00OU600000P5545MAB', cotacoes: true, particao: 'filtroDeData' }` em `CONFIG.relatorios`, depois do D4Sign. Atualizar o comentário do topo para dizer que agora são quatro relatórios.
- [ ] **Step 2:** Em `resMes_`, trocar o filtro `!rel.d4sign` por `!rel.d4sign && !rel.cotacoes`.
- [ ] **Step 3:** Criar `resCotacoes_(planilha, ops)` no molde de `resD4sign_`.
  - Lê as colunas `Nome da oportunidade` e `Status`.
  - Guarda só as OPs que estão em `ops`.
  - Sem a aba, ou com a aba vazia, devolve `null`.
  - Aba sem as duas colunas: `ResFalha('interno', …)`.
  - Incluir `cotacoes: resCotacoes_(planilha, ops)` no `return`.
- [ ] **Step 4:** Rodar `node -e "new Function(require('fs').readFileSync('docs/apps-script-resultado-mes.gs','utf8'))"` e o mesmo para o carregador. Esperado: nenhum erro de sintaxe.
- [ ] **Step 5:** Commit `feat(resultado-mes): aba Cotações SPI e cotações na resposta do Web App`.
- [ ] **Step 6: checkpoint com o usuário.**
  - Colar os dois `.gs` no projeto Apps Script, pelo Claude in Chrome, como na memória `salesforce-api`.
  - Rodar `atualizarAgora` uma vez e publicar uma nova versão do App da Web, na mesma URL.
  - Pedir ao usuário que confirme cada uma dessas ações antes de fazer.
- [ ] **Step 7: risco 1.**
  - Ler a aba "Cotações SPI" pelo conector do Sheets.
  - Listar as OPs facilitadas sem cotação Aprovada e com pelo menos uma Cancelada.
  - Conferir quantas delas aparecem nas abas `VENDAS SPI XIMENES` e `VENDAS SPI 2.0 XIMENES`, e em que fase.
  - **Se faltar alguma OP: parar e levar ao usuário** a contagem e os exemplos. Ele decide entre ajustar o relatório de vendas no Salesforce e entregar sem essas OPs.

### Task 2: regras do gráfico (`graficoAno`)

**Files:**
- Modify: `assets/resultado-mes.js` (funções novas e `api`)
- Test: `tests/resultado-mes.test.js`

**Interfaces:**
- Consumes: o formato `cotacoes` da Task 1, mais `cruzar`, `classificar`, `aplicarMarcas`, `filtrarGeral` e `faseConta`, que já existem.
- Produces:
  - `R.lerCotacoes(aba) -> { 'OP-1': { aprovada: bool, cancelada: bool } }`. Com `aba` nula, devolve `{}`.
  - `R.PARTES = ['comercial', 'convertida', 'acomunicar', 'cancelada']`.
  - `R.parteDoGrafico(v, cot) -> 'comercial'|'convertida'|'acomunicar'|'cancelada'|null`, onde `v` vem de `classificar` e `cot` é o mapa de `lerCotacoes`. Devolve `null` quando a OP não entra no gráfico (comercial fora de `faseConta`).
  - `R.filtroCardVazio() -> { imobs: [], gerentes: [], diretores: [] }`.
  - `R.graficoAno(abas, ano, cotacoes, marcas, geral, card)`. Devolve:
    - `meses`: lista de 12 itens `{ mes: 'yyyy-MM', total: { vgv, n }, partes: { <parte>: { vgv, n, ops: [venda] } }, diasMedia: number|null }`.
    - `ano`, como texto.
    - `temCotacoes`: `cotacoes !== null`.
    - `ano`: `'2026'`. `geral`: o objeto de `filtrarGeral`. `card`: o objeto de `filtroCardVazio`.
  - Cada venda em `ops` ganha `dias`: dias entre `conf` e `secretaria`, ou `null`.

- [ ] **Step 1: Escrever os testes que falham.** Usar o `CAB`/`linha` do arquivo, acrescentando as colunas `Data 1º envio secretaria`, `Gerente regional` e `Diretor de vendas` no fim (com `p.sec`, `p.ger`, `p.dir`). Helper: `cot(pares)` monta `{ cabecalho: ['Oportunidade', 'Status'], linhas: pares }`. Testes:
  - `grafico: cada parte pela ordem das checagens`: OP-1 comercial em Fechado e ganho, e OP-2 comercial em Proposta Aprovada, dão `comercial`. OP-3 facilitada em Repassado e OP-4 com os dois checks em Contrato comunicado dão `convertida`. OP-5 facilitada em Proposta Aprovada, com `com: true`, dá `acomunicar`. OP-6 facilitada em Em atendimento, com cotação só Cancelada, dá `cancelada`.
  - `grafico: aprovada e cancelada juntas nao e cancelada`: OP com `['OP-7','Cancelada'],['OP-7','Aprovada']` dá `acomunicar`.
  - `grafico: sem cotacao ou sem aba nunca e cancelada`: com `cotacoes = null`, OP-6 fica de fora (fase fora de `FASES_CONTAM`) e `temCotacoes === false`.
  - `grafico: status com acento e maiusculas`: `'CANCELADA'` e `'Aprovado'` são reconhecidos.
  - `grafico: mes pela confirmacao, senao pela venda, ano inteiro`: OP com conf `2026-03-02` e venda `2026-02-20` entra em `2026-03`. OP sem conf, com venda `2026-07-10`, entra em `2026-07`. OP de `2025-12` fica fora. `meses.length === 12` e `meses[11].mes === '2026-12'`, com zeros.
  - `grafico: total sem canceladas`: no mês com comercial 300000, convertida 200000, a comunicar 100000 e cancelada 50000, `total.vgv === 600000` e `total.n === 3`.
  - `grafico: dias ate comunicar`: convertidas com conf `2026-03-01` e sec `2026-03-11`, e com conf `2026-03-05` e sec `2026-03-25`, dão `diasMedia === 15`. Uma convertida sem `sec` fica com `dias: null` e não entra na média. Um mês só com essa convertida dá `diasMedia === null`.
  - `grafico: distrato e RTC ficam fora`: facilitada cancelada com `Oportunidade: Status Contrato` = `Distratado` não aparece. OP marcada como RTC em `marcas` também não.
  - `grafico: filtros do topo e do card`: `geral.emps` filtra. `card.gerentes = ['G1']` deixa só as OPs do G1. `card.imobs` e `card.diretores` também filtram.
- [ ] **Step 2:** Rodar `node --test tests/resultado-mes.test.js`. Esperado: FAIL com `R.graficoAno is not a function`.
- [ ] **Step 3: Implementar as funções acima em `assets/resultado-mes.js`.**
  - `FASES_COMUNICADAS` segue a lista dos Global Constraints, normalizada com `semAcento`.
  - `graficoAno` faz `cruzar` → tira os distratados → `classificar` → `aplicarMarcas` → tira RTC → `noPeriodo(v.mesConta, ano)` → `filtrarGeral` → filtro do card → `parteDoGrafico`, descartando `null`.
  - Uma venda é facilitada pelo campo cru: `lerLinha` passa a guardar `facilitada: bool` na venda, porque o `tipo` atual não distingue "comercial + facilitada".
  - A cancelada não passa por `faseConta`. As outras três passam.
  - Os dias são calculados com `Date.parse` sobre as datas ISO, divididos por 86400000 e arredondados.
- [ ] **Step 4:** Rodar `node --test tests/`. Esperado: todos passam, os antigos também.
- [ ] **Step 5:** Commit `feat(resultado-mes): regras do grafico do ano por mes`.

### Task 3: busca do ano e card com o gráfico

**Files:**
- Modify: `resultado-mes.html`: seção nova antes de `<section aria-labelledby="t-matriz"`, mais o CSS do card.
- Modify: `assets/resultado-mes-app.js`: busca, estado, desenho e detalhe.

**Interfaces:**
- Consumes: `R.graficoAno`, `R.filtroCardVazio`, `R.juntarRespostas` (já existe) e `chamar(mes)`.
- Produces:
  - `estado.ano = { ano: '2026', res: null|resposta, carregando: bool, erro: string, card: filtroCard, dados: resultado de graficoAno }`.
  - `desenharAno()`, chamada por `desenharTudo()`.
  - `abrirOpsDoGrafico(mesIdx, parte)`: só a assinatura nesta task; a Task 5 a implementa.

- [ ] **Step 1: Marcação**, seguindo `Main` do canvas:
  - Título `Resultado de <ano> por mês`, com o subtítulo do canvas.
  - Botão `#ano-filtro`: ícone de funil, `aria-label="Filtros do gráfico"`, ponto vermelho `#ano-filtro-ponto` e etiqueta roxa `#ano-etiqueta`.
  - Quatro quadros da legenda `#ano-legenda`, com o total do ano de cada parte: VGV e uma linha de apoio. Na linha de apoio entram o percentual sobre as facilitadas e, nas convertidas, a média de dias.
  - Área `#ano-grafico`, com as linhas de grade e as colunas.
  - Estados `#ano-carregando` (esqueleto), `#ano-erro` (texto e botão "Tentar de novo") e `#ano-sem-cot` (aviso discreto "Canceladas indisponíveis: a aba Cotações SPI ainda não tem dados").
- [ ] **Step 2: CSS**, no bloco das seções e com os tokens da página (`--com`, `--fac`, `vidro`, `painel`):
  - Coluna: pilha com `flex-direction: column`, raio `9px 9px 4px 4px`.
  - Cancelada: `repeating-linear-gradient(135deg, #5B6266 0 2px, rgba(255,255,255,.7) 2px 6px)`, com borda e `margin-bottom: 2px`.
  - O mês corrente fica com `opacity: .55`.
  - Abaixo de 640px a área rola para o lado (`min-width: 620px`), e o detalhe vira um quadro fixo abaixo do gráfico.
- [ ] **Step 3: Busca.** `carregarAno()` é chamada depois de mostrar o período, sem `await` no fluxo principal.
  - Se `estado.mes` já for o ano inteiro, reaproveita a resposta. Senão chama `chamar(ano)`.
  - Guarda em `estado.ano.res` e só refaz a busca quando muda o ano ou quando "Atualizar" termina (ponto de entrada: `trocarDados`).
  - Resposta que chega atrasada, de um ano anterior, é ignorada, como `pedidoAtual`.
  - No modo demo, `chamarDemo(ano)` serve, com `cotacoes: null`.
- [ ] **Step 4: Desenho.** `desenharAno()` recalcula `graficoAno` a partir de `estado.ano.res`, `estado.geral` e `estado.ano.card`.
  - Escala: o maior empilhado do ano, contando as canceladas, ocupa 280px. A grade usa passos redondos em milhões.
  - Rótulo do total em cima de cada coluna (`R$ 15,8 mi`), com `fmt` em milhões e uma casa.
  - Cada parte é um `<button>` com `aria-label` (ex.: "Março, facilitadas convertidas, R$ 2,4 mi, 10 vendas"), que chama `abrirOpsDoGrafico`.
  - O detalhe do mês aparece no hover ou foco da coluna (desktop) e no toque (celular), com o conteúdo do canvas.
- [ ] **Step 5:** Rodar `node --test tests/`. Esperado: tudo passa. Commit `feat(resultado-mes): card do grafico do ano`.

### Task 4: filtro do card

**Files:**
- Modify: `resultado-mes.html`: `<dialog class="av" id="ano-av">` com três `<select multiple>`: `#ano-imob`, `#ano-gerente` e `#ano-diretor`, mais Limpar e Aplicar, seguindo `Filtro` do canvas.
- Modify: `assets/resultado-mes-app.js`

**Interfaces:**
- Consumes: `window.Seletor.criar(sel, { vazio, varias: 'marcados' })`, `encher` e `unicos`, como em `iniciarAvancados`.
- Produces: `estado.ano.card` atualizado só ao clicar em Aplicar.

- [ ] **Step 1:** Montar as opções a partir das vendas do ano, depois dos filtros do topo: `imob` com `limparImob` como rótulo, `gerente` e `diretor` com `titulo`. Os valores já marcados continuam na lista (`opcoesDe`).
- [ ] **Step 2:** Aplicar grava `estado.ano.card` e chama `desenharAno()`. Limpar zera o formulário sem aplicar. Clique no fundo fecha sem aplicar.
- [ ] **Step 3:** Com algum filtro ativo:
  - O ponto vermelho aparece.
  - `#ano-etiqueta` mostra, por exemplo, `Gerente regional: 1`. Com mais de um campo ativo, mostra `Filtros do gráfico: 2`.
  - O `aria-label` do botão diz quantos filtros estão ativos.
- [ ] **Step 4:** Commit `feat(resultado-mes): filtro proprio do grafico do ano`.

### Task 5: popup com as OPs de uma parte

**Files:**
- Modify: `resultado-mes.html`: `<dialog id="ano-ops">`, seguindo `Popup` do canvas.
- Modify: `assets/resultado-mes-app.js`: implementa `abrirOpsDoGrafico(mesIdx, parte)`.

- [ ] **Step 1:** O título leva a cor da parte e o texto `<Parte> · <Mês> <ano>`, por exemplo `Facilitadas convertidas · Março 2026`. A linha de resumo traz `n OPs · R$ x mi`. Nas convertidas, acrescenta `· em média N dias da Confirmação 2.0 ao 1º envio secretaria`, quando `diasMedia` não for `null`. Etiquetas com os filtros ativos do topo e do card.
- [ ] **Step 2: Tabela**, com as OPs ordenadas por VGV decrescente.
  - Colunas: OP, cliente, empreendimento, imobiliária/equipe (`limparImob`), fase (etiqueta), VGV.
  - Convertidas: Confirmação 2.0, 1º envio secretaria e Dias. Mais de 30 dias em `var(--warn)`.
  - Demais partes: Data da venda e Confirmação 2.0, sem a coluna Dias.
  - Datas no formato `dd/mm`.
- [ ] **Step 3:** O popup fecha pelo X, pelo Esc (comportamento do `dialog`) e pelo clique no fundo. Não mexe em `estado.filtro` nem em `estado.mes`.
- [ ] **Step 4:** Commit `feat(resultado-mes): popup com as OPs do grafico do ano`.

### Task 6: verificação no navegador

- [ ] **Step 1:**
  - Conferir se o servidor local já está no ar (`.claude/launch.json`) e abrir `/resultado-mes?demo`.
  - Conferir o card antes de "Comerciais × facilitadas", os 12 meses e o aviso de canceladas indisponíveis.
  - Testar o filtro do card, o popup, o hover e o foco por Tab.
  - Testar em 390px: rolagem lateral e detalhe pelo toque.
  - Console sem erro.
- [ ] **Step 2:** Com o Web App já publicado (Task 1, Step 6), testar com a senha que o usuário digitar.
  - Conferir que o total do mês filtrado no gráfico bate com o "VGV Total do mês" dos cards. A exceção são as facilitadas canceladas que ainda estão numa fase que a página conta: o gráfico as tira do total e os cards não. Anotar quantas são para o usuário.
  - Conferir as canceladas contra a lista da Task 1, Step 7.
  - Medir o tempo da busca do ano. Se passar de ~15 s, avisar o usuário (risco 2 do spec).
- [ ] **Step 3:** Screenshot para o usuário. Abrir o PR só quando o usuário pedir.
