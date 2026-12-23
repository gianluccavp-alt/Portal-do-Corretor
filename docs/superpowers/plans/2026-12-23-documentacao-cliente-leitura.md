# Documentação do Cliente: anexar por item e nova leitura. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O corretor novato monta a pasta certa mesmo com foto ruim, porque anexa no item do checklist, e a leitura preenche só o que leu com segurança.

**Architecture:** Site estático sem build. Um módulo puro novo trata a imagem. A leitura passa a receber linhas com confiança, venham do Tesseract ou do PaddleOCR. O estado da pasta ganha a noção de "lugar definido pelo corretor", separada de "conteúdo confirmado". O leitor é escolhido por uma medição local e descartável.

**Tech Stack:** HTML, CSS e JS puro (ES5 nos módulos `documentacao-*.js`), `node --test`, Tesseract.js 7, pdf.js, pdf-lib. Candidato: `@paddleocr/paddleocr-js` 0.4.2 (Apache-2.0).

**Spec:** `docs/superpowers/specs/2026-12-23-documentacao-cliente-leitura-design.md`, que complementa `docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md`.

## Global Constraints

- Nenhum documento ou dado de cliente sai do aparelho. A CSP da página não afrouxa: `connect-src 'self'` e `script-src 'self' 'wasm-unsafe-eval'`, sem `'unsafe-eval'`.
- Módulos `documentacao-*.js`: sem `localStorage`, `sessionStorage`, `indexedDB`, cache ou CDN. O `tema.js` do portal, que guarda só a escolha de tema, é a exceção.
- Documento real, gabarito e resultado por arquivo nunca entram no repositório nem na conversa. Testes usam dados fictícios.
- O estado da pasta é JSON puro, sem texto bruto lido, e as funções de `DocPasta` devolvem estado novo sem mutar o recebido.
- Até 6 páginas escaneadas lidas por arquivo. Leitura segura começa em `DocLeitura.LIMIAR_SEGURO` (0,7) para o tipo.
- Textos em português simples, sem travessão, seguindo `DESIGN.md` e `PRODUCT.md`. Alvos de toque com no mínimo 44 px.
- Trabalhar num worktree da branch `feat/documentacao-cliente`. O checkout principal tem alterações de outra tarefa e não pode ser tocado. Copiar para o worktree este plano e o desenho, que ainda estão sem commit.
- Commits só com caminhos nomeados. Sem push, PR, merge na `main` ou deploy sem o ok do usuário. O deploy é manual (`WORKFLOW.md`).
- Ao final de cada tarefa: `node --test tests/*.test.js`, com 0 falhas a partir da Tarefa 3.

## Review Focus

1. **PDF com senha anexado no item:** depois de digitar a senha, entra no mesmo item, não em "A classificar" (Tarefa 6).
2. **Configuração trocada enquanto o arquivo é lido:** se o item deixou de existir, o documento vai para "A classificar" e não some (Tarefa 6).
3. **Pasta parcial baixada na versão anterior:** abre e mantém o que já estava conferido (Tarefa 4).
4. **Linha ilegível entre o rótulo e o valor:** a leitura não pega o valor da linha seguinte como se fosse o dado (Tarefa 8).
5. **Foto já em pé e nítida:** o tratamento não gira nem piora (Tarefa 1).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `assets/documentacao-imagem.js` (novo) | Contraste, inclinação e rotação sobre cinza, funções puras |
| `assets/documentacao-leitura.js` | Tolerância a letra trocada e campos só de linhas seguras |
| `assets/documentacao-pasta.js` | Lugar, divergência, sugestões e dados informados |
| `assets/documentacao-arquivos.js` | Quantas páginas ler, rotação e formato da leitura |
| `assets/documentacao-navegador.js` | Canvas e motor de OCR |
| `assets/documentacao-ui.js`, `documentacao-app.js` | Telas e ações |
| `assets/documentacao-glass.css` (novo) | Visual atual do portal, claro e escuro |
| `~/Medicao-OCR/` (fora do repositório) | Medição descartável |

---

### Task 1: Tratamento da imagem

Vem antes da medição porque ela compara os leitores com e sem este tratamento.

**Files:** Create `assets/documentacao-imagem.js`, `tests/documentacao-imagem.test.js`

**Interfaces:**
- Produces (`DocImagem` no navegador, `module.exports` no Node), com `Img = {cinza: Uint8Array, largura: number, altura: number}`:
  - `equilibrar(img: Img) -> Img`
  - `estimarInclinacao(img: Img) -> number`: graus de -8 a 8 que devem ser aplicados para endireitar; 0 quando não há certeza
  - `girar(img: Img, graus: number) -> Img`: múltiplos de 90 são exatos e trocam os lados; outros ângulos mantêm o tamanho, com fundo branco

- [ ] **Step 1: Escrever os testes**

```js
// folha(l, a, graus): fundo 230 com faixas de texto 30, inclinada; variancia(img): variancia do cinza
test('girar 90 troca os lados e 4 giros voltam ao original', () => {
  const o = { cinza: Uint8Array.from([1, 2, 3, 4, 5, 6]), largura: 3, altura: 2 };
  assert.deepEqual([...I.girar(o, 90).cinza], [4, 1, 5, 2, 6, 3]);
  assert.equal(I.girar(o, 90).largura, 2);
  let r = o; for (let i = 0; i < 4; i++) r = I.girar(r, 90);
  assert.deepEqual([...r.cinza], [...o.cinza]);
});
test('acha a inclinacao', () => { for (const g of [-6, -3, 3, 6]) assert.ok(Math.abs(I.estimarInclinacao(folha(600, 800, g)) + g) <= 1, String(g)); });
test('folha reta nao gira', () => assert.equal(I.estimarInclinacao(folha(600, 800, 0)), 0));
test('foto lisa ou xadrez nao gira', () => { assert.equal(I.estimarInclinacao(lisa(150)), 0); assert.equal(I.estimarInclinacao(xadrez()), 0); });
test('sombra lateral some: fundo dos dois lados fica parecido', () => {
  const r = I.equilibrar(comSombra(600, 800)); // fundo cai de 230 a 90 da esquerda para a direita
  assert.ok(Math.abs(mediaFundo(r, 'esq') - mediaFundo(r, 'dir')) < 25);
});
test('texto continua escuro e o recebido nao muda', () => {
  const o = folha(600, 800, 0), antes = o.cinza.slice(); const r = I.equilibrar(o);
  assert.deepEqual(o.cinza, antes); assert.ok(variancia(r) >= variancia(o) * 0.9);
});
```

- [ ] **Step 2:** `node --test tests/documentacao-imagem.test.js`. Esperado: FAIL, módulo não encontrado.
- [ ] **Step 3: Implementar.** Contraste: dividir cada pixel pelo fundo local (média em janela de 1/16 do menor lado, por imagem integral) e levar o fundo a 235. Inclinação: em cópia de até 600 px, testar -8 a 8 em passos de 0,5 e escolher a maior variância da soma por linha; devolver 0 se o ganho sobre 0 grau for menor que 5% ou o ângulo menor que 1.
- [ ] **Step 4:** Rodar de novo. Esperado: PASS.
- [ ] **Step 5:** `git add assets/documentacao-imagem.js tests/documentacao-imagem.test.js && git commit -m "feat(documentacao): tratamento da imagem para leitura"`

---

### Task 2: Medição dos leitores (descartável, depende do usuário)

**Files:** Create em `~/Medicao-OCR/`: `index.html`, `medir.js`, `servir.py`, `LEIA-ME.md`, `gabarito-modelo.csv`. Nada no repositório, fora a nota do Step 7.

**Interfaces:**
- Consumes: `DocImagem` (Tarefa 1) e `DocLeitura`, `DocNavegador` da branch, copiados.
- Produces: `VENCEDOR` (`tesseract` ou `paddle`), `TRATAR` (sim ou não) e `LIMIAR_LINHA` (0 a 1), registrados no desenho. As Tarefas 8 a 10 usam os três.

- [ ] **Step 1: Pedir o ok dos downloads.** Informar pacote, origem e tamanho antes de baixar: `@paddleocr/paddleocr-js@0.4.2` e dependências (npm, 23,8 MB o pacote), `PP-OCRv5_mobile_det` e `latin_PP-OCRv5_mobile_rec` (só da página oficial do PaddleOCR). Se o modelo latino não vier em ONNX, converter pelo guia oficial "Obtaining ONNX models" e empacotar em `.tar` sem gzip com `inference.onnx` e `inference.yml`, cujo `model_name` tem de ser o mesmo passado ao `create`.
- [ ] **Step 2: Montar a página** com a **mesma CSP** de `documentacao-cliente.html`, servida só em `127.0.0.1`. Pasta escolhida por `<input webkitdirectory>`. O OpenCV do SDK pode exigir `'unsafe-eval'`: se o PaddleOCR não iniciar nesta CSP nem com uma compilação sem avaliação dinâmica, está desclassificado. Não afrouxar a política.
- [ ] **Step 3: Escrever o `LEIA-ME.md` e o modelo do gabarito.** Colunas `arquivo;tipo;origem;cpf;nome;mes;emissao`, com `origem` em `foto`, `escaneado` ou `pdf`, `mes` em `AAAA-MM`, `emissao` em `AAAA-MM-DD`, e `tipo` com os códigos de `DocLeitura` (`rg`, `cnh`, `cpf`, `holerite`, `extrato`, `resid`, `cert_nascimento`, `cert_casamento`, `ir`, `fgts`). O arquivo diz para não colar documento nem gabarito na conversa.
- [ ] **Step 4: Comparar os quatro casos** (cada leitor, com e sem tratamento). Nome acerta quando todas as palavras batem sem acento nem maiúscula. A tela mostra só totais por caso e por `origem`: tipo certo, CPF certo, nome certo, dado errado aceito, mediana de segundos por página e MB baixados. Erros aparecem como quantidade, nunca com o nome do arquivo.
- [ ] **Step 5: Conferir com 3 documentos fictícios** gerados na hora. Esperado: totais coerentes e, em `read_network_requests`, nenhuma requisição fora de `127.0.0.1`.
- [ ] **Step 6: PARAR e pedir ao usuário** que separe os 20 a 30 documentos, preencha o gabarito, rode a página e envie só a tabela de totais. Para o tempo no celular, abrir uma página com documento fictício pela rede local.
- [ ] **Step 7: Decidir e registrar no desenho (§5)** os totais e as três constantes. O PaddleOCR vence só se, comparando o melhor caso de cada leitor: acertar 10 pontos percentuais a mais em CPF e nome nas fotos de RG e CNH, não piorar os escaneados, levar até 15 s por página no celular e baixar até 30 MB. `LIMIAR_LINHA` é o menor valor sem dado errado aceito.
- [ ] **Step 8:** Se o melhor caso acertar o tipo em menos de 60% das fotos, parar as Tarefas 7 a 10 e levar o resultado ao usuário. As Tarefas 3 a 6 podem ser feitas enquanto a medição espera.
- [ ] **Step 9:** `git add docs/superpowers/specs/2026-12-23-documentacao-cliente-leitura-design.md && git commit -m "docs(documentacao): resultado da medicao dos leitores"`

---

### Task 3: Atualizar a branch e o visual

**Files:** Create `assets/documentacao-glass.css`. Modify `documentacao-cliente.html`, `tests/documentacao-paginas.test.js`

- [ ] **Step 1:** `git fetch origin && git merge origin/main`. A junção foi simulada em 23/12 sem conflito. Rodar todos os testes e corrigir só o que a junção quebrou.
- [ ] **Step 2: Escrever os testes**

```js
test('pagina usa o tema e o visual do portal', () => {
  const h = ler('documentacao-cliente.html');
  assert.match(h, /assets\/tema\.js/); assert.match(h, /assets\/tema\.css/); assert.match(h, /assets\/documentacao-glass\.css/);
  assert.match(h, /data-tema-btn/); assert.match(h, /<body class="dc gl-page"/);
});
test('tema escuro cobre as pecas da ferramenta', () => {
  const c = ler('assets/documentacao-glass.css');
  for (const s of ['.item', '.card', '.dc-modal', '.drop', '.aviso', '.campo', '.dc-pe']) assert.ok(new RegExp('data-tema="escuro"[^{]*\\' + s + '\\b').test(c), s);
});
```

- [ ] **Step 3:** Rodar. Esperado: FAIL nos dois.
- [ ] **Step 4: Implementar** seguindo `simulador-financiamento.html` e `assets/financiamento-glass.css`: mesma ordem dos arquivos de estilo, mesmo botão de tema no topo do computador e do celular. Trocar cores fixas do HTML gerado (como `#F0F2F3` no anel e `#FAFBFB` no campo fixo) por variáveis.
- [ ] **Step 5:** Rodar todos os testes: 0 falhas. No navegador, em 375 e 1280 px, claro e escuro, percorrer as 7 telas e a conferência: sem erro no console, sem rolagem lateral, texto com contraste mínimo de 4,5:1.
- [ ] **Step 6:** `git add documentacao-cliente.html assets/documentacao-glass.css assets/documentacao-ui.js assets/documentacao.css tests/documentacao-paginas.test.js && git commit -m "feat(documentacao): visual atual do portal com tema escuro"`

---

### Task 4: Lugar definido pelo corretor no estado da pasta

**Files:** Modify `assets/documentacao-pasta.js`, `assets/documentacao-pdf.js` (`estadoParaMapa`). Test `tests/documentacao-pasta.test.js`, `tests/documentacao-pdf.test.js`

**Interfaces:**
- Produces em `DocPasta`:
  - `Documento` ganha `lugar: 'item' | 'sugestao' | 'aceito'`, `tipoDefinido: boolean`, `divergencia: string | null` (tipo que a leitura viu). Ausentes, vale o comportamento anterior.
  - `adicionarDocumento(estado, dados)`: `dados.itemId` opcional. Com ele, `lugar = 'item'` e `compradores = [comprador do item]`; sem ele, `lugar = 'sugestao'`.
  - `resolverDivergencia(estado, docId, escolha: 'manter' | 'mover', hojeISO)`
  - `sugestoes(estado, hojeISO) -> [{doc, item, segura: boolean}]`, só de `lugar === 'sugestao'` já lidos; `item` pode ser `null`
  - `aceitarSugestao(estado, docId)`, `aceitarSeguras(estado, hojeISO)`
  - `informar(estado, docId, {dataEmissao?: 'AAAA-MM-DD', competencias?: ['AAAA-MM']})`
  - `oQueFalta(estado, docId) -> 'tipo' | 'mes' | 'periodo' | 'data' | null`

**Regras**
- No item de um só tipo, o tipo é o do item e `tipoDefinido = true`. No item de vários, a leitura segura de um tipo aceito define; sem ela, o tipo fica `null` e `oQueFalta` devolve `'tipo'`.
- Leitura segura de tipo não aceito pelo item: preenche `divergencia`, não move, não preenche dados do comprador. `manter` limpa a divergência e mantém o documento sem os campos lidos; `mover` leva ao item sugerido e marca `aceito`.
- `segura` exige tipo com confiança a partir de 0,7, item encontrado e comprador definido.
- `tipoDefinido` dispensa a dúvida de confiança em `avaliar`, mas não mês, período, data, CPF ou nome. `confirmado` segue como está. A certidão continua pedindo o toque de "atualizada".
- Documento em `sugestao` deixa o item em dúvida: "Confirme se este documento está no lugar certo."
- Holerite ou pró-labore sem mês e não confirmado é dúvida mesmo quando só um é pedido.
- `mover`, `definirTipo` e `confirmar` marcam `aceito`; `definirTipo` também marca `tipoDefinido` e limpa a divergência.
- No comprador que usa FGTS, CTPS, extrato do FGTS e IR contam no item `fgts` e no outro item que aceita o tipo.
- Certidão de casamento e de união estável continuam valendo para os dois compradores, como hoje.

- [ ] **Step 1: Escrever os testes** (reusar `CFG`, `DOIS`, `HOJE`, `pag`, `item`, `st` do arquivo)

```js
const no = (e, id, itemId, tipo, campos = {}, conf = 0.9) => P.aplicarLeitura(P.adicionarDocumento(e, { id, nome: id + '.jpg', paginas: pag, qualidade: [], itemId }), id, { tipo, confianca: conf, campos }, HOJE);
const doc = (e, id) => e.documentos.find(d => d.id === id);
const ASSOC_FGTS = { modalidade: 'assoc', compradores: [{ perfil: 'assal', civil: 'solt', fgts: true }] };

test('item de um tipo so: sem leitura nenhuma fica no lugar certo', () => {
  const e = no(P.novaPasta(DOIS), 'd', '1:civil', null, {}, 0);
  assert.equal(doc(e, 'd').itemId, '1:civil'); assert.equal(doc(e, 'd').leitura.tipo, 'cert_casamento'); assert.equal(P.aClassificar(e).length, 0);
});
test('item do comprador 2 nao cai no comprador 1', () => assert.deepEqual(doc(no(P.novaPasta(DOIS), 'd', '1:id', 'cnh', { cpf: '529.982.247-25' }), 'd').compradores, [1]));
test('item de varios tipos sem leitura segura pergunta o tipo', () => { const e = no(P.novaPasta(CFG), 'd', '0:id', 'rg', {}, 0.4); assert.equal(P.oQueFalta(e, 'd'), 'tipo'); assert.equal(st(e, 'id'), 'duvida'); });
test('divergencia avisa, nao move e nao preenche', () => {
  const e = no(P.novaPasta(CFG), 'd', '0:resid', 'cnh', { nome: 'MARINA EXEMPLO' });
  assert.equal(doc(e, 'd').itemId, '0:resid'); assert.equal(doc(e, 'd').divergencia, 'cnh');
  assert.equal(e.compradores[0].dados.nome, undefined); assert.equal(st(e, 'resid'), 'duvida');
  assert.equal(doc(P.resolverDivergencia(e, 'd', 'mover', HOJE), 'd').itemId, '0:id');
  const m = P.resolverDivergencia(e, 'd', 'manter', HOJE); assert.equal(doc(m, 'd').divergencia, null); assert.equal(doc(m, 'd').itemId, '0:resid'); assert.equal(P.oQueFalta(m, 'd'), 'tipo');
});
test('tipo definido nao dispensa o conteudo', () => {
  let e = no(P.novaPasta(CFG), 'a', '0:ren1', null, {}, 0);
  assert.equal(P.oQueFalta(e, 'a'), 'mes'); assert.equal(st(e, 'ren1'), 'duvida');
  e = P.informar(e, 'a', { competencias: ['2026-10'] }); e = P.informar(no(e, 'b', '0:ren1', null, {}, 0), 'b', { competencias: ['2026-09'] });
  assert.equal(st(e, 'ren1'), 'conferido');
});
test('residencia pelo item sem data pergunta a data', () => { const e = no(P.novaPasta(CFG), 'd', '0:resid', 'resid', {}); assert.equal(P.oQueFalta(e, 'd'), 'data'); assert.equal(st(P.informar(e, 'd', { dataEmissao: '2026-10-10' }), 'resid'), 'conferido'); });
test('solto fica em duvida ate aceitar', () => {
  let e = no(P.novaPasta(CFG), 'd', undefined, 'cnh', { cpf: '529.982.247-25' });
  assert.equal(st(e, 'id'), 'duvida'); assert.equal(P.sugestoes(e, HOJE)[0].segura, true); assert.ok(P.pendencias(e, HOJE).some(p => p.itemId === '0:id'));
  e = P.aceitarSugestao(e, 'd'); assert.equal(st(e, 'id'), 'conferido'); assert.equal(P.sugestoes(e, HOJE).length, 0);
});
test('confirmar todas aceita so as seguras', () => {
  let e = no(P.novaPasta(CFG), 'a', undefined, 'cnh', { cpf: '529.982.247-25' }); e = no(e, 'b', undefined, 'holerite', {}, 0.4);
  assert.deepEqual(P.sugestoes(P.aceitarSeguras(e, HOJE), HOJE).map(s => s.doc.id), ['b']);
});
test('IR anexado uma vez conta no item dele e no do FGTS', () => {
  const e = no(P.novaPasta(ASSOC_FGTS), 'd', '0:ren3', 'ir', {}); assert.equal(st(e, 'ren3'), 'conferido');
  assert.equal(/Imposto de Renda/.test(P.estadoItem(e, item(e, 'fgts'), HOJE).motivo), false);
});
```

Em `documentacao-pdf.test.js`: montar e restaurar preserva `lugar`, `tipoDefinido` e `divergencia`; um mapa sem esses campos, com CNH lida a 0,9, restaura como `conferido`; o IR que conta em dois itens aparece em uma só página do PDF.

- [ ] **Step 2:** `node --test tests/documentacao-pasta.test.js tests/documentacao-pdf.test.js`. Esperado: FAIL nos novos.
- [ ] **Step 3: Implementar.** Os testes antigos que usam `com(...)` sem item e esperam `conferido` passam a aceitar a sugestão no próprio ajudante; os que verificam `confirmado: false` ou "a classificar" continuam valendo.
- [ ] **Step 4:** Rodar todos. Esperado: PASS.
- [ ] **Step 5:** `git add assets/documentacao-pasta.js assets/documentacao-pdf.js tests/documentacao-pasta.test.js tests/documentacao-pdf.test.js && git commit -m "feat(documentacao): lugar definido pelo corretor e sugestoes a confirmar"`

---

### Task 5: Telas de anexar por item e de confirmar sugestões

**Files:** Modify `assets/documentacao-ui.js`, `assets/documentacao.css`, `assets/documentacao-glass.css`. Test `tests/documentacao-ui.test.js`

**Interfaces:**
- Consumes: tudo que a Tarefa 4 produz.
- Produces, em `data-a`: `anexar-item` (com `data-item`), `anexar`, `div-manter`, `div-mover`, `aceitar`, `aceitar-todas`, `escolher-tipo` (com `data-v`), `informar` (com `data-campo` em `mes`, `de`, `ate` ou `data`). Todas, menos as duas de anexar e `aceitar-todas`, levam `data-d` com o id do documento.

- [ ] **Step 1: Escrever os testes**

```js
test('cada item tem o proprio anexar', () => { const h = U.telaDocumentos(P.novaPasta(DOIS), opts); assert.match(h, /data-a="anexar-item" data-item="0:id"/); assert.match(h, /data-a="anexar-item" data-item="1:id"/); assert.match(h, /aria-label="Anexar Comprovante de residência do comprador 2"/); });
test('soltar varios vem depois da lista', () => { const h = U.telaDocumentos(P.novaPasta(CFG), opts); assert.ok(h.indexOf('data-a="anexar"') > h.lastIndexOf('data-a="anexar-item"')); assert.match(h, /Soltar vários arquivos/); });
test('nao ha botao dentro de botao', () => assert.equal(/<button(?:(?!<\/button>)[\s\S])*<button/.test(U.telaDocumentos(comHolerite, opts)), false));
test('holerite incompleto oferece anexar mais', () => assert.match(U.telaDocumentos(comHolerite, opts), /Anexar mais/));
test('divergencia mostra as duas saidas', () => { const h = U.telaDocumentos(comDivergencia, opts); assert.match(h, /Isto parece uma CNH/); assert.match(h, /data-a="div-manter"/); assert.match(h, /data-a="div-mover"/); });
test('tipo desconhecido no item oferece so os tipos dele', () => { const h = U.telaDocumentos(semTipoNoId, opts); assert.match(h, /Que documento é este\?/); assert.match(h, /data-a="escolher-tipo"[^>]*data-v="rg"/); assert.equal(/data-v="holerite"/.test(h), false); });
test('mes que faltou e perguntado na tela', () => assert.match(U.telaDocumentos(semMes, opts), /data-a="informar"[^>]*data-campo="mes"/));
test('sugestoes: seguras em lote, as outras uma a uma', () => { const h = U.telaDocumentos(comSugestoes, opts); assert.match(h, /data-a="aceitar-todas"/); assert.match(h, /Confirmar todas/); assert.equal((h.match(/data-a="aceitar"/g) || []).length, 1); });
```

Definir os cinco estados de exemplo no próprio arquivo com `P.adicionarDocumento` e `P.aplicarLeitura`. `comSugestoes` tem uma segura e uma incerta.

- [ ] **Step 2:** `node --test tests/documentacao-ui.test.js`. Esperado: FAIL nos novos.
- [ ] **Step 3: Implementar.** A linha do item vira um `div` com dois botões irmãos: a área que abre a conferência, quando há documento, e o de anexar, que some quando o item está conferido. Perguntas e divergência ficam logo abaixo da linha do item. Período do extrato usa dois campos de mês, "de" e "até". Textos: "Recebeu tudo junto?", "Soltar vários arquivos", "Confira onde cada arquivo entra", "Manter aqui", "Mover para {item}".
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** `git add assets/documentacao-ui.js assets/documentacao.css assets/documentacao-glass.css tests/documentacao-ui.test.js && git commit -m "feat(documentacao): telas de anexar por item e confirmar sugestoes"`

---

### Task 6: Ligar o anexo por item

**Files:** Modify `assets/documentacao-app.js`, `assets/documentacao-pasta.js`. Test `tests/documentacao-pasta.test.js`

**Interfaces:**
- Produces: `DocPasta.concluirLeitura(estado, docId, {paginas, qualidade, leitura}, hojeISO) -> estado`, que troca a sequência remover e adicionar de `concluir()` e lê `itemId` e `lugar` do documento **no momento da conclusão**. No app: `anexar(lista, itemId)`, `entrar(file, senha, itemId)`, `tratarPdf(file, origem, itemId)`, `aposSenha(file, errou, geracao, itemId)`.

- [ ] **Step 1: Escrever os testes**

```js
const lido = { paginas: pag, qualidade: [], leitura: { tipo: 'resid', confianca: 0.9, campos: { dataEmissao: '2026-10-10' } } };
const lendo = (cfg, itemId) => P.adicionarDocumento(P.novaPasta(cfg), { id: 'd', nome: 'd.jpg', paginas: [], qualidade: [], itemId });
test('concluir mantem o item escolhido', () => { const e = P.concluirLeitura(lendo(DOIS, '1:resid'), 'd', lido, HOJE); assert.equal(doc(e, 'd').itemId, '1:resid'); assert.equal(doc(e, 'd').processando, false); assert.equal(doc(e, 'd').paginas.length, 1); });
test('item sumiu durante a leitura: vai para a classificar', () => {
  const e = P.concluirLeitura(P.reconfigurar(lendo(DOIS, '1:resid'), CFG), 'd', { ...lido, leitura: { tipo: null, confianca: 0, campos: {} } }, HOJE);
  assert.equal(e.documentos.length, 1); assert.equal(P.aClassificar(e).length, 1);
});
```

- [ ] **Step 2:** Rodar. Esperado: FAIL, `concluirLeitura` não existe.
- [ ] **Step 3: Implementar.** Um só `<input type="file" multiple>` para todos os itens, com o destino gravado a cada clique, para um cancelamento não deixar destino antigo. O `itemId` acompanha o arquivo pela senha e por "Manter a atual" na retomada. Arrastar sobre a linha de um item anexa nele; fora dela, é lote. Depois de resolver uma pergunta, o foco volta à linha do item.
- [ ] **Step 4:** Rodar todos os testes: 0 falhas.
- [ ] **Step 5: Verificar no navegador** (375 e 1280 px) com arquivos fictícios: foto ilegível no item do comprador 2 fica nele; PDF com senha anexado em "Residência" fica nele depois da senha; três arquivos soltos aparecem para confirmar; trocar de 2 para 1 comprador durante a leitura não perde o arquivo; baixar parcial e retomar mantém lugares e perguntas; nenhum erro no console.
- [ ] **Step 6:** `git add assets/documentacao-app.js assets/documentacao-pasta.js tests/documentacao-pasta.test.js && git commit -m "feat(documentacao): anexar direto no item do checklist"`

---

### Task 7: Reconhecer documento com letra trocada

**Files:** Modify `assets/documentacao-leitura.js`. Test `tests/documentacao-leitura.test.js`

**Interfaces:** `classificar(texto) -> {tipo, confianca}` não muda de assinatura.

**Regra:** termo com menos de 10 letras continua exato. De 10 a 17, aceita 1 diferença; de 18 em diante, 2. Antes de comparar termos longos, 0, 1, 5 e 8 valem O, I, S e B. A palavra encontrada precisa começar e terminar em limite de palavra.

- [ ] **Step 1: Escrever os testes**

```js
test('letra trocada nao impede reconhecer', () => {
  assert.equal(L.classificar('CARTE1RA NACI0NAL DE HABILITACA0').tipo, 'cnh');
  assert.equal(L.classificar('DEM0NSTRATIVO DE PAGAMENT0').tipo, 'holerite');
  assert.equal(L.classificar('CERTIDAO DE CASAMENT').tipo, 'cert_casamento');
});
test('nascimento e casamento nao se confundem', () => { assert.equal(L.classificar('CERTIDA0 DE NASCIMENT0').tipo, 'cert_nascimento'); assert.equal(L.classificar('CERTIDA0 DE CASAMENT0').tipo, 'cert_casamento'); });
test('sigla curta continua exata', () => { assert.equal(L.classificar('CNN').tipo, null); assert.equal(L.classificar('RNF').tipo, null); });
test('acento decomposto do PDF e lido igual', () => assert.equal(L.classificar('Certidão de Óbito'.normalize('NFD')).tipo, 'cert_obito'));
```

- [ ] **Step 2:** Rodar. Esperado: FAIL no primeiro e no último.
- [ ] **Step 3: Implementar** com distância de edição por trecho (programação dinâmica com início livre). Normalizar a entrada em NFC antes de `semAcento`.
- [ ] **Step 4:** Rodar todos. Esperado: PASS, com os testes antigos intactos.
- [ ] **Step 5:** `git add assets/documentacao-leitura.js tests/documentacao-leitura.test.js && git commit -m "feat(documentacao): reconhecer documento com letra trocada"`

---

### Task 8: Preencher só o que foi lido com segurança

**Files:** Modify `assets/documentacao-leitura.js`, `assets/documentacao-arquivos.js`. Test `tests/documentacao-leitura.test.js`, `tests/documentacao-arquivos.test.js`

**Interfaces:**
- Consumes: `LIMIAR_LINHA` e `TRATAR` da Tarefa 2.
- Produces:
  - `Linha = {texto: string, confianca: number}`, confiança de 0 a 1. Texto embutido de PDF vale 1.
  - `DocLeitura.LIMIAR_LINHA: number`
  - `DocLeitura.lerLinhas(linhas: Linha[], hojeISO, limiar = LIMIAR_LINHA) -> {tipo, confianca, campos}`
  - `deps.ocr(bytes, {rotacao: 0|90|180|270, tratar: boolean}) -> Promise<Linha[]>`
  - `DocArquivos.LIMITES.paginasOcr = 6`
  - `processar` devolve também `paginasNaoLidas: number` e `giroSugerido: [{pagina: number, rotacao: number}]`

**Regras**
- Para extrair campos, cada linha abaixo do limiar vira a marca `¬`, que nenhum validador aceita. O CPF é a exceção: vale do texto inteiro, porque o dígito verificador o protege. O tipo usa o texto inteiro.
- Rotação: ler a 0 grau. Se o tipo não for seguro e a confiança média ficar abaixo do limiar, tentar 90, 270 e 180, ficar com a maior soma de letras vezes confiança e usar essa rotação primeiro nas páginas seguintes. O tempo de 60 s vale para a página inteira.
- Parada: até 6 páginas, parando quando o tipo é seguro e `camposEsperados` está completo. `extrato`, `holerite` e `prolabore` não param antes.
- `giroSugerido` só quando a leitura girada foi segura.

- [ ] **Step 1: Escrever os testes**

```js
// leitura
const ln = (...p) => p.map(([texto, confianca]) => ({ texto, confianca }));
test('nome com leitura fraca fica em branco; CPF valido entra', () => { const r = L.lerLinhas(ln(['CARTEIRA NACIONAL DE HABILITACAO CATEGORIA', 1], ['NOME', 1], ['MAR1NA EXEMPL', 0.2], ['CPF 529.982.247-25', 0.3]), HOJE, 0.8); assert.equal(r.tipo, 'cnh'); assert.equal(r.campos.nome, undefined); assert.equal(r.campos.cpf, '529.982.247-25'); });
test('linha fraca nao faz pegar a de baixo', () => assert.equal(L.lerLinhas(ln(['CARTEIRA NACIONAL DE HABILITACAO', 1], ['NOME', 1], ['x', 0.1], ['JOSE FILIACAO EXEMPLO', 1]), HOJE, 0.8).campos.nome, undefined));
test('valor e mes so de linha segura', () => { const r = L.lerLinhas(ln(['DEMONSTRATIVO DE PAGAMENTO', 1], ['COMPETENCIA 10/2026', 0.3], ['TOTAL DE VENCIMENTOS 3.500,00', 0.3]), HOJE, 0.8); assert.deepEqual(r.campos.competencias, []); assert.equal(r.campos.rendaBruta, undefined); });

// arquivos: depsPdfAberto e depsImagem passam a devolver Linha[]
test('extrato escaneado le ate 6 e avisa o resto', async () => { let n = 0; const r = await A.processar(entradaPdf, depsPdfAberto({ paginas: 9, linhas: () => { n++; return [{ texto: 'EXTRATO BANCARIO SALDO', confianca: 1 }]; } }), HOJE); assert.equal(n, 6); assert.equal(r.paginasNaoLidas, 3); });
test('CNH completa para na primeira', async () => { let n = 0; await A.processar(entradaPdf, depsPdfAberto({ paginas: 4, linhas: () => { n++; return [{ texto: 'CARTEIRA NACIONAL DE HABILITACAO CATEGORIA CPF 529.982.247-25', confianca: 1 }]; } }), HOJE); assert.equal(n, 1); });
test('foto deitada e lida girada', async () => { const r = await A.processar(entradaJpg, depsImagem({ ocr: async (b, o) => o.rotacao === 90 ? [{ texto: 'CARTEIRA NACIONAL DE HABILITACAO CATEGORIA', confianca: 1 }] : [{ texto: 'zx', confianca: 0.1 }] }), HOJE); assert.equal(r.leitura.tipo, 'cnh'); assert.deepEqual(r.giroSugerido, [{ pagina: 0, rotacao: 90 }]); assert.equal(r.paginas[0].rotacao, 0); });
test('foto boa nao tenta outras rotacoes', async () => { let n = 0; await A.processar(entradaJpg, depsImagem({ ocr: async () => { n++; return [{ texto: 'CARTEIRA NACIONAL DE HABILITACAO CATEGORIA', confianca: 1 }]; } }), HOJE); assert.equal(n, 1); });
```

- [ ] **Step 2:** Rodar os dois arquivos. Esperado: FAIL nos novos.
- [ ] **Step 3: Implementar.** Trocar o teste antigo "passa por OCR nas 2 primeiras" pelo de 6 páginas. Falha ou demora vira `[]` e o documento segue.
- [ ] **Step 4:** Rodar os dois arquivos. Esperado: PASS. A página só volta a ler imagens na Tarefa 9, que troca o retorno de `Nav.ocr`.
- [ ] **Step 5:** `git add assets/documentacao-leitura.js assets/documentacao-arquivos.js tests/documentacao-leitura.test.js tests/documentacao-arquivos.test.js && git commit -m "feat(documentacao): preencher so dados lidos com seguranca"`

---

### Task 9: Ligar o leitor vencedor

**Files:** Modify `assets/documentacao-navegador.js`, `assets/documentacao-app.js`, `assets/documentacao-ui.js`, `documentacao-cliente.html`, `assets/vendor/README.md`, `tests/documentacao-paginas.test.js`. Create `assets/documentacao-ocr.js`, `tests/documentacao-ocr.test.js`. Se `VENCEDOR = paddle`: criar `assets/vendor/paddleocr/` e remover `assets/vendor/tesseract/`.

**Interfaces:**
- Consumes: `Linha`, `deps.ocr` e `giroSugerido` da Tarefa 8; `DocImagem` da Tarefa 1.
- Produces: `DocOcr.linhasTesseract(data) -> Linha[]`, que lê `data.blocks[].paragraphs[].lines[]` (confiança de 0 a 100), e `DocOcr.linhasPaddle(items) -> Linha[]`, que junta caixas da mesma altura, da esquerda para a direita, com a menor confiança do grupo. Implementar só a do vencedor. No `data-a`: `girar-sugerido`.

- [ ] **Step 1: Escrever o teste do vencedor**

```js
test('tesseract vira linhas de 0 a 1', () => assert.deepEqual(O.linhasTesseract({ blocks: [{ paragraphs: [{ lines: [{ text: 'NOME\n', confidence: 91 }] }] }] }), [{ texto: 'NOME', confianca: 0.91 }]));
test('sem texto devolve lista vazia', () => assert.deepEqual(O.linhasTesseract({ blocks: null }), []));
// ou, com o PaddleOCR:
const cx = (x, y, text, score) => ({ poly: [[x, y], [x + 90, y], [x + 90, y + 20], [x, y + 20]], text, score });
test('paddle junta caixas da mesma linha', () => assert.deepEqual(O.linhasPaddle([cx(100, 12, 'EXEMPLO', 0.7), cx(0, 10, 'MARINA', 0.9), cx(0, 60, 'CPF', 1)]), [{ texto: 'MARINA EXEMPLO', confianca: 0.7 }, { texto: 'CPF', confianca: 1 }]));
```

Em `documentacao-paginas.test.js`: atualizar `VENDOR`, incluir `imagem` e `ocr` na lista de "nada persiste nem sai" e conferir que `documentacao-navegador.js` só usa caminhos `assets/vendor/`.

- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3: Implementar.** `Nav.ocr(jpeg, {rotacao, tratar})` monta o canvas, aplica rotação, inclinação e contraste numa cópia e lê. No Tesseract: `recognize(img, {}, { text: true, blocks: true })`. No PaddleOCR: `worker: true`, `backend: 'wasm'`, uma thread e modelos por `url` local. Manter `prepararOcr`, `cancelarOcr` e o encerramento após 30 s parado. Registrar versão e licença em `assets/vendor/README.md`.
- [ ] **Step 4: Mostrar na tela:** "Li 6 de 9 páginas. Confira o restante." e "A página 1 parece deitada", com o botão "Girar no PDF", que usa `DocPasta.girarPagina`.
- [ ] **Step 5:** `node --test tests/*.test.js`: 0 falhas. No navegador, com documentos fictícios (foto torta, deitada, com sombra e escaneado de 9 páginas): a tela responde durante a leitura, a página original no PDF não muda e a rede só mostra o próprio portal.
- [ ] **Step 6:** Commit só dos arquivos listados nesta tarefa: `git commit -m "feat(documentacao): novo leitor com imagem tratada"`

---

### Task 10: Conferência com documentos reais e publicação (depende do usuário)

**Files:** Modify `assets/documentacao-regras.js`, `index.html`, `tests/documentacao-regras.test.js`, `tests/documentacao-paginas.test.js`, `tests/home-paginas.test.js`. Delete `em-breve-documentacao.html`

- [ ] **Step 1: Repetir a medição** com o código final e a mesma amostra, comparando com a versão de novembro. Aceite: acerta mais em fotos e escaneados e **não aceita nenhum** CPF, nome ou data errados. Se houver erro aceito, subir `LIMIAR_LINHA` e repetir.
- [ ] **Step 2: PARAR para o teste do usuário no iPhone:** pasta real anexando por item e em lote, parcial, "Continuar uma pasta baixada", PDF final. Corrigir o que aparecer, cada correção com teste.
- [ ] **Step 3: Escrever os testes da liberação**

```js
test('associativo nao e mais proposta', () => { assert.equal(R.ASSOCIATIVO_PROVISORIO, false); assert.equal(R.listarItens({ modalidade: 'assoc', compradores: [{ perfil: 'emp', civil: 'solt' }] }).some(i => /validar/.test(i.detalhe)), false); });
test('home abre a ferramenta', () => { const h = ler('index.html'); assert.ok(h.includes('href="documentacao-cliente.html"')); assert.equal(h.includes('em-breve-documentacao'), false); });
```

- [ ] **Step 4: Implementar.** `ASSOCIATIVO_PROVISORIO = false`; no pró-labore, trocar "Proposta a validar" por "Dos três meses mais recentes"; card da home igual aos ativos; em `vercel.json`, redirecionar `/em-breve-documentacao` para `/documentacao-cliente` (`permanent: false`); tirar a página antiga de `tests/home-paginas.test.js`.
- [ ] **Step 5:** `node --test tests/*.test.js`: 0 falhas. Conferir home e ferramenta no navegador.
- [ ] **Step 6:** `git add` dos arquivos listados e de `vercel.json`, depois `git commit -m "feat(documentacao): ferramenta liberada no portal"`.
- [ ] **Step 7: PARAR e pedir o ok** para PR, junção na `main` e deploy manual. Depois da publicação, lembrar o usuário de apagar `~/Medicao-OCR/` com os documentos e o gabarito.

## Em aberto, sem bloquear

- Tabela Direta: "2 holerites + um entre CTPS, extrato, IR ou FGTS" segue como está até o Financiamento Direto confirmar.
- Prazo da certidão de estado civil continua como alerta.
