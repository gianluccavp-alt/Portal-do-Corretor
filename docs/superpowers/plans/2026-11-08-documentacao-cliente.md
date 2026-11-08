# Documentação do Cliente Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir a página `/documentacao-cliente`, que guia o corretor na montagem da pasta do cliente e entrega um PDF único para o CCA, mais as ferramentas soltas de PDF, tudo rodando só no navegador.

**Architecture:** Site estático, sem build. Regras, leitura, estado da pasta, montagem do PDF e conversão são módulos puros testados com `node --test`, no padrão UMD do repositório (`assets/financiamento.js`). O estado da pasta é JSON puro; os bytes dos arquivos ficam em um objeto à parte. Só `documentacao-navegador.js` e `documentacao-app.js` tocam em DOM, canvas e workers.

**Tech Stack:** HTML, CSS e JS puro. Bibliotecas copiadas para `assets/vendor/`: pdf-lib 1.17.1, pdfjs-dist 6.5.438 (build legacy), tesseract.js 7.0.0 com tesseract.js-core 6.1.2 e `por` 4.0.0_best_int, mammoth 1.13.0, jszip 3.10.2, SheetJS 0.20.3.

**Spec:** `docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md`
**Telas aprovadas:** https://claude.ai/artifact/JAdPaLHFLhftKGhXdQbv77 (fonte copiada na Task 1 para `docs/design/documentacao-cliente/fonte/`; textos e medidas das telas vêm de lá)

## Global Constraints

- Branch `feat/documentacao-cliente`. **Não fazer merge na `main` antes da Task 14.** Por decisão do usuário, nada é publicado até validar o Associativo.
- Commitar só os caminhos listados em cada task. `index.html`, `assets/home.css`, `.claude/*` e `assets/img/hero/` têm trabalho do usuário em andamento e não entram (exceto Task 14, se já estiverem commitados).
- Toda mensagem de commit termina com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Linha de base da suíte em 08/11/2026: 233 passam, 1 falha já existente (`home-paginas`, "Match de Unidades leva para em-breve.html"). Essa falha não é desta branch; nenhuma outra pode aparecer.
- Nenhum conteúdo de documento sai do navegador. Sem backend, API externa ou analytics. Sem `localStorage`, `sessionStorage`, `IndexedDB`, Cache API. Tesseract com `cacheMethod: 'none'`.
- Todas as bibliotecas são servidas de `assets/vendor/`. Google Fonts é o único recurso externo.
- Limite do PDF final: `10 * 1024 * 1024` bytes. Residência: até 90 dias. Até 2 compradores.
- Leitura automática é sempre sugestão corrigível. A palavra "aprovado" nunca aparece na interface; o estado é "Conferido".
- Padrão visual 2.0 (`DESIGN.md`, `docs/design/match-unidades-nova-ux/README.md`). `prefers-reduced-motion` respeitado. Alvos de toque de 44px no mínimo.
- Módulos puros: IIFE com `module.exports` no Node e global no navegador, comentários sem acento, como `assets/financiamento.js`.
- Dados de teste sempre fictícios. Documento real nunca entra no repositório, nem em `tests/fixtures`, que é publicada no deploy.

## Review Focus

1. **PDF protegido por senha (extrato e IR costumam vir assim):** pede a senha, segue em imagem; sem senha, o arquivo fica de fora com aviso claro e o resto continua. Testes na Task 8.
2. **Nome de arquivo ou texto lido contendo HTML (`<img onerror=...>`):** aparece como texto. Teste na Task 9.
3. **HEIC, `.doc`, `.xls`, `.ppt`, arquivo vazio ou corrompido no meio de um lote:** aquele arquivo recebe mensagem própria e os demais seguem na fila. Testes na Task 8.
4. **Trocar tabela, perfil ou número de compradores depois de anexar:** nenhum documento se perde; o que não couber volta para "A classificar". Testes na Task 4.
5. **Reanexar PDF parcial com outra pasta já em andamento:** nada é substituído sem confirmação. Teste na Task 11.

---

### Task 1: Base do projeto e bibliotecas locais

**Files:**
- Create: `assets/vendor/` (pastas abaixo), `assets/vendor/README.md`, `docs/design/documentacao-cliente/README.md`, `docs/design/documentacao-cliente/fonte/*`
- Commit também: `docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md`, `docs/superpowers/plans/2026-11-08-documentacao-cliente.md`, os 16 SVGs novos de `assets/img/icones-3d/`
- Test: `tests/documentacao-paginas.test.js`

**Interfaces:**
- Produces: `assets/vendor/pdf-lib/pdf-lib.min.js`, `assets/vendor/jszip/jszip.min.js` carregáveis com `require` nos testes; caminhos abaixo para o navegador.

- [ ] **Step 1: Escrever o teste que falha**

```js
const VENDOR = ['pdf-lib/pdf-lib.min.js','pdfjs/pdf.min.mjs','pdfjs/pdf.worker.min.mjs','pdfjs/wasm/openjpeg.wasm','pdfjs/wasm/jbig2.wasm',
  'tesseract/tesseract.min.js','tesseract/worker.min.js','tesseract/core/tesseract-core.wasm.js','tesseract/core/tesseract-core-simd.wasm.js',
  'tesseract/core/tesseract-core-lstm.wasm.js','tesseract/core/tesseract-core-simd-lstm.wasm.js','tesseract/lang/por.traineddata.gz',
  'mammoth/mammoth.browser.min.js','jszip/jszip.min.js','sheetjs/xlsx.full.min.js'];
test('bibliotecas locais existem', () => { for (const f of VENDOR) assert.ok(fs.existsSync(path.join(__dirname,'..','assets/vendor',f)), f); });
test('pdf-lib carrega no node', () => { assert.equal(typeof require('../assets/vendor/pdf-lib/pdf-lib.min.js').PDFDocument.create, 'function'); });
test('16 icones novos existem', () => { for (const n of ['pasta','identidade','alianca','holerite','extrato','imposto','contrato','anexar','juntar','dividir','comprimir','converter','camera','lupa','alerta','cadeado']) assert.ok(fs.existsSync(path.join(__dirname,'..',`assets/img/icones-3d/${n}.svg`)), n); });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/documentacao-paginas.test.js`. Expected: FAIL em "bibliotecas locais existem".

- [ ] **Step 3: Copiar as bibliotecas**

`npm pack` de cada pacote na versão exata do cabeçalho, em pasta temporária fora do repositório; copiar só os arquivos da lista. pdfjs: `legacy/build/pdf.min.mjs`, `legacy/build/pdf.worker.min.mjs`, e `wasm/*.wasm`. Idioma: `package/4.0.0_best_int/por.traineddata.gz`. SheetJS: `https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js` (não usar o npm, parado em versão vulnerável). `assets/vendor/README.md` lista pacote, versão, origem e licença.

- [ ] **Step 4: Guardar a fonte do canvas**

Baixar `project/*` do canvas e o asset `a5c3bd608b2eff06a2729947a527c4c3` (salvar como `doc.css`) para `docs/design/documentacao-cliente/fonte/` e escrever o README no formato de `docs/design/simulador-financiamento/README.md`, incluindo a tabela arquivo → tela.

- [ ] **Step 5: Rodar e ver passar**

Run: `node --test tests/documentacao-paginas.test.js`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add assets/vendor docs/design/documentacao-cliente docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md docs/superpowers/plans/2026-11-08-documentacao-cliente.md tests/documentacao-paginas.test.js assets/img/icones-3d/{pasta,identidade,alianca,holerite,extrato,imposto,contrato,anexar,juntar,dividir,comprimir,converter,camera,lupa,alerta,cadeado}.svg
git commit -m "chore(documentacao): bibliotecas locais, icones e fonte do canvas"
```

---

### Task 2: Regras de documentos

**Files:** Create `assets/documentacao-regras.js`; Test `tests/documentacao-regras.test.js`

**Interfaces:**
- Produces: global/módulo `DocRegras`:
  - `MODALIDADES` `[{id:'assoc'|'direta'|'invest'|'avista',titulo,detalhe,icone}]`, `PERFIS` ids `assal|serv|emp|aut|pj`, `CIVIS` ids `solt|cas|div|viu|uni`, `ASSOCIATIVO_PROVISORIO = true`, `AVISOS_GERAIS: string[]` (spec §5.1 e §5.5: indicar a tabela no FID; renda no exterior original e traduzida, sem juramentada; certidão do exterior com tradução juramentada; estrangeiro com CPF válido)
  - `listarItens({modalidade, compradores:[{perfil,civil,fgts}]}) -> Item[]`
  - `Item = {id:'0:civil', comprador, grupo:'pessoais'|'financeiros', chave, titulo, detalhe, icone, tipos:string[], todosOsTipos:bool, quantidade:number, periodoMeses:number|null, validadeDias:number|null, confirmarAtualizada:bool, provisorio:bool}`
  - Chaves: `id, civil, resid, ctps, fgts, ren1, ren2, ren3`. Tipos de documento: `cnh rg cpf passaporte rne ctps cert_nascimento cert_casamento cert_uniao cert_obito resid decl_resid holerite prolabore extrato fgts ir contrato_social simples`.

- [ ] **Step 1: Escrever os testes**

```js
const R = require('../assets/documentacao-regras.js');
const itens = (m, p, c='solt', fgts=false) => R.listarItens({modalidade:m, compradores:[{perfil:p,civil:c,fgts}]});
const ch = (l,k) => l.find(i => i.chave===k);
test('base pessoal e renda da Tabela Direta assalariado', () => {
  const l = itens('direta','assal');
  assert.deepEqual(l.map(i=>i.chave), ['id','civil','resid','ren1','ren2']);
  assert.equal(ch(l,'ren1').quantidade, 2);
  assert.deepEqual(ch(l,'ren1').tipos, ['holerite']);
  assert.deepEqual(ch(l,'ren2').tipos, ['ctps','extrato','ir','fgts']);
});
test('residencia 90 dias; certidao pede confirmacao', () => { const l=itens('direta','serv'); assert.equal(ch(l,'resid').validadeDias,90); assert.equal(ch(l,'civil').confirmarAtualizada,true); assert.ok(ch(l,'resid').tipos.includes('decl_resid')); });
test('titulo da certidao segue o estado civil', () => {
  assert.equal(ch(itens('direta','serv','solt'),'civil').titulo,'Certidão de nascimento');
  assert.equal(ch(itens('direta','serv','uni'),'civil').titulo,'Certidão de união estável');
  assert.match(ch(itens('direta','serv','div'),'civil').detalhe,/averbação/);
  assert.match(ch(itens('direta','serv','viu'),'civil').detalhe,/óbito/);
});
test('janela de 6 meses na Direta e 3 na Investidor', () => { assert.equal(ch(itens('direta','aut'),'ren2').periodoMeses,6); assert.equal(ch(itens('invest','aut'),'ren1').periodoMeses,3); assert.deepEqual(ch(itens('invest','aut'),'ren1').tipos,['ir','extrato']); });
test('a vista igual a investidor', () => { for (const p of ['assal','serv','emp','aut','pj']) assert.deepEqual(itens('avista',p),itens('invest',p)); });
test('toda combinacao pede ao menos um comprovante de renda', () => { for (const m of R.MODALIDADES) for (const p of R.PERFIS) assert.ok(itens(m.id,p.id).some(i=>i.grupo==='financeiros'),m.id+p.id); });
test('associativo soma CTPS e marca provisorio', () => { const l=itens('assoc','assal'); assert.ok(ch(l,'ctps')); assert.ok(l.every(i=>i.provisorio)); assert.equal(R.ASSOCIATIVO_PROVISORIO,true); });
test('FGTS vale por comprador e exige os tres', () => { const l=R.listarItens({modalidade:'direta',compradores:[{perfil:'assal',civil:'cas',fgts:true},{perfil:'aut',civil:'cas',fgts:false}]}); const f=l.filter(i=>i.chave==='fgts'); assert.equal(f.length,1); assert.equal(f[0].comprador,0); assert.equal(f[0].todosOsTipos,true); assert.deepEqual(f[0].tipos,['ctps','fgts','ir']); });
test('avisos gerais cobrem FID, exterior e estrangeiro', () => { const t=R.AVISOS_GERAIS.join(' '); for (const r of [/FID/,/exterior/,/juramentada/,/CPF válido/]) assert.match(t,r); });
test('ids unicos com dois compradores', () => { const l=R.listarItens({modalidade:'invest',compradores:[{perfil:'pj',civil:'cas'},{perfil:'emp',civil:'cas'}]}); assert.equal(new Set(l.map(i=>i.id)).size,l.length); });
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `node --test tests/documentacao-regras.test.js`. Expected: FAIL, módulo não encontrado.

- [ ] **Step 3: Implementar `assets/documentacao-regras.js`**

Tabela §5.1–5.3 da spec como dados; títulos e detalhes conforme `renda()` e `civilDoc` em `docs/design/documentacao-cliente/fonte/Main.dc.html`. Mapeamento de tipos: identificação `cnh rg cpf passaporte rne ctps`; contrato `contrato_social`; holerite do Associativo aceita `holerite extrato` (e/ou) com `quantidade: 3`, e `periodoMeses: 6` quando for extrato; pró-labore `prolabore`. `periodoMeses` só se aplica a documentos do tipo `extrato`.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/documentacao-regras.js tests/documentacao-regras.test.js
git commit -m "feat(documentacao): regras de documentos por tabela e perfil"
```

---

### Task 3: Classificação e extração de dados

**Files:** Create `assets/documentacao-leitura.js`; Test `tests/documentacao-leitura.test.js`

**Interfaces:**
- Produces: `DocLeitura`:
  - `LIMIAR_SEGURO = 0.7`, `LIMIAR_MINIMO = 0.35`
  - `classificar(texto) -> {tipo:string|null, confianca:number}` (abaixo do mínimo: `tipo:null`)
  - `validarCpf(str) -> bool`
  - `extrairCampos(texto, tipo, hojeISO) -> {nome?, cpf?, rg?, nascimento?, endereco?, empregador?, rendaBruta?, admissao?, dataEmissao?, competencias:string[]}`; datas `YYYY-MM-DD`, competências `YYYY-MM`
  - `rotuloOrigem(tipo) -> 'CNH'|'holerite'|...`

- [ ] **Step 1: Escrever os testes**

```js
const L = require('../assets/documentacao-leitura.js');
const HOJE='2026-11-08';
test('reconhece documentos pelo texto', () => {
  assert.equal(L.classificar('CARTEIRA NACIONAL DE HABILITACAO REPUBLICA FEDERATIVA DO BRASIL').tipo,'cnh');
  assert.equal(L.classificar('Demonstrativo de Pagamento Contracheque Salario Base Total de Vencimentos').tipo,'holerite');
  assert.equal(L.classificar('Declaracao de Ajuste Anual Imposto sobre a Renda Pessoa Fisica').tipo,'ir');
  assert.equal(L.classificar('Fundo de Garantia do Tempo de Servico Extrato').tipo,'fgts');
  assert.equal(L.classificar('Certidao de Casamento Registro Civil').tipo,'cert_casamento');
  assert.equal(L.classificar('Contrato Social da Empresa Exemplo Ltda clausula primeira').tipo,'contrato_social');
});
test('texto ruim nao classifica', () => { assert.deepEqual(L.classificar('x7 ~~ ;; 12'),{tipo:null,confianca:0}); assert.equal(L.classificar('').tipo,null); });
test('uma palavra solta nao passa do limiar seguro', () => assert.ok(L.classificar('extrato').confianca < L.LIMIAR_SEGURO));
test('CPF valida digito', () => { assert.equal(L.validarCpf('529.982.247-25'),true); assert.equal(L.validarCpf('529.982.247-24'),false); assert.equal(L.validarCpf('111.111.111-11'),false); });
test('CPF com ruido de OCR e CPF invalido', () => { assert.equal(L.extrairCampos('CPF 529 982 247 25','cnh',HOJE).cpf,'529.982.247-25'); assert.equal(L.extrairCampos('CPF 529.982.247-24','cnh',HOJE).cpf,undefined); });
test('nome apos o rotulo e nascimento', () => { const c=L.extrairCampos('NOME\nMARINA EXEMPLO\nDATA NASCIMENTO 01/02/1990','cnh',HOJE); assert.equal(c.nome,'MARINA EXEMPLO'); assert.equal(c.nascimento,'1990-02-01'); });
test('emissao usa o rotulo e ignora futuro e impossivel', () => {
  assert.equal(L.extrairCampos('Emissao: 10/10/2026 Vencimento 30/11/2026','resid',HOJE).dataEmissao,'2026-10-10');
  assert.equal(L.extrairCampos('Referente 32/13/2026 e 12/12/2030','resid',HOJE).dataEmissao,undefined);
});
test('holerite: competencia, renda e empregador', () => { const c=L.extrairCampos('Empresa: Empresa Exemplo Ltda\nReferencia Outubro/2026\nTotal de Vencimentos 4.350,75','holerite',HOJE); assert.deepEqual(c.competencias,['2026-10']); assert.equal(c.rendaBruta,'R$ 4.350,75'); assert.equal(c.empregador,'Empresa Exemplo Ltda'); });
test('extrato lista meses distintos', () => assert.deepEqual(L.extrairCampos('01/08/2026 x 15/08/2026 y 03/09/2026 z','extrato',HOJE).competencias,['2026-08','2026-09']));
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `node --test tests/documentacao-leitura.test.js`. Expected: FAIL.

- [ ] **Step 3: Implementar**

Normalizar para maiúsculas sem acento e espaços simples antes de casar. Cada tipo tem termos fortes (0,6 o primeiro, 0,25 cada adicional) e fracos (0,15), teto 1,0; vence o maior. O exemplo "uma palavra" precisa ficar abaixo de 0,7 de propósito: a versão inicial é conservadora (spec §4). Sem data rotulada, `dataEmissao` é a data válida mais recente não futura. Meses por extenso e abreviados em português.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/documentacao-leitura.js tests/documentacao-leitura.test.js
git commit -m "feat(documentacao): classificacao e extracao de dados por regras"
```

---

### Task 4: Estado da pasta e checklist

**Files:** Create `assets/documentacao-pasta.js`; Test `tests/documentacao-pasta.test.js`

**Interfaces:**
- Consumes: `DocRegras.listarItens`, `DocLeitura.LIMIAR_SEGURO`, `DocLeitura.rotuloOrigem`
- Produces: `DocPasta`. Toda função devolve estado novo; o estado é JSON puro.
  - `Estado = {config, venda:{empreendimento,unidade,corretor}, compradores:[{dados:{},origem:{}}], documentos:Documento[]}`
  - `Documento = {id, nome, paginas:Pagina[], itemId:string|null, compradores:number[], leitura:{tipo,confianca,dataEmissao,competencias}|null, confirmado:bool, qualidade:string[], processando:bool}`
  - `Pagina = {arquivo:string, formato:'jpg'|'png'|'pdf', indice:number, rotacao:0|90|180|270, envolvida:bool, somenteImagem:bool}`
  - `novaPasta(config)`, `reconfigurar(e, config)`, `adicionarDocumento(e, {id,nome,paginas,qualidade})`, `aplicarLeitura(e, docId, {tipo,confianca,campos}, hojeISO)`, `mover(e, docId, {itemId, compradores})`, `confirmar(e, docId, {dataEmissao?})`, `remover(e, docId)`, `editarCampo(e, i, campo, valor)`, `editarVenda(e, campo, valor)`
  - `estadoItem(e, item, hojeISO) -> {estado:'falta'|'conferido'|'duvida'|'vencido', motivo:string}`
  - `checklist(e, hojeISO) -> [{comprador, grupo, itens:[{item, status, documentos}]}]`, `progresso(e, hojeISO) -> {prontos,total,pct}`, `pendencias(e, hojeISO) -> [{comprador,itemId,titulo,tipo,motivo}]`, `linhasPendencias(e, hojeISO) -> string[]`, `aClassificar(e) -> Documento[]`

- [ ] **Step 1: Escrever os testes**

```js
const P = require('../assets/documentacao-pasta.js');
const HOJE='2026-11-08', CFG={modalidade:'direta',compradores:[{perfil:'assal',civil:'cas',fgts:false}]};
const pag=[{arquivo:'a',formato:'jpg',indice:0,rotacao:0,envolvida:false,somenteImagem:true}];
const com=(e,id,tipo,campos={},conf=0.9)=>P.aplicarLeitura(P.adicionarDocumento(e,{id,nome:id+'.jpg',paginas:pag,qualidade:[]}),id,{tipo,confianca:conf,campos},HOJE);
const st=(e,k)=>P.estadoItem(e,e&&require('../assets/documentacao-regras.js').listarItens(e.config).find(i=>i.chave===k),HOJE).estado;
test('item sem documento falta', ()=>assert.equal(st(P.novaPasta(CFG),'resid'),'falta'));
test('leitura segura confere sem toque do corretor', ()=>assert.equal(st(com(P.novaPasta(CFG),'d','cnh',{nome:'A',cpf:'529.982.247-25'}),'id'),'conferido'));
test('confianca baixa pede confirmacao e confirmar resolve', ()=>{const e=com(P.novaPasta(CFG),'d','cnh',{cpf:'529.982.247-25'},0.5);assert.equal(st(e,'id'),'duvida');assert.equal(st(P.confirmar(e,'d',{}),'id'),'conferido');});
test('tipo nulo vai para a classificar', ()=>{const e=com(P.novaPasta(CFG),'d',null,{},0);assert.equal(P.aClassificar(e).length,1);});
test('residencia: 90 dias ok, 91 vencido', ()=>{assert.equal(st(com(P.novaPasta(CFG),'d','resid',{dataEmissao:'2026-08-10'}),'resid'),'conferido');assert.equal(st(com(P.novaPasta(CFG),'d','resid',{dataEmissao:'2026-08-09'}),'resid'),'vencido');});
test('residencia sem data pede confirmar', ()=>assert.equal(st(com(P.novaPasta(CFG),'d','resid',{}),'resid'),'duvida'));
test('residencia em outro nome avisa declaracao', ()=>{let e=P.editarCampo(P.novaPasta(CFG),0,'nome','Marina Exemplo');e=com(e,'d','resid',{dataEmissao:'2026-10-10',nome:'Joao Terceiro'});const r=P.estadoItem(e,require('../assets/documentacao-regras.js').listarItens(e.config).find(i=>i.chave==='resid'),HOJE);assert.equal(r.estado,'duvida');assert.match(r.motivo,/declaração/);});
test('certidao sempre pede confirmar ate o toque', ()=>{const e=com(P.novaPasta(CFG),'d','cert_casamento',{dataEmissao:'2026-10-10'});assert.equal(st(e,'civil'),'duvida');assert.equal(st(P.confirmar(e,'d',{}),'civil'),'conferido');});
test('2 holerites exigem 2 competencias', ()=>{let e=com(P.novaPasta(CFG),'a','holerite',{competencias:['2026-10']});assert.equal(st(e,'ren1'),'duvida');e=com(e,'b','holerite',{competencias:['2026-09']});assert.equal(st(e,'ren1'),'conferido');});
test('holerite antigo alerta', ()=>{let e=com(P.novaPasta(CFG),'a','holerite',{competencias:['2026-05']});e=com(e,'b','holerite',{competencias:['2026-04']});assert.equal(st(e,'ren1'),'duvida');});
test('RG sem CPF pede o CPF', ()=>assert.equal(st(com(P.novaPasta(CFG),'d','rg',{}),'id'),'duvida'));
test('digitado a mao nao e sobrescrito pela leitura', ()=>{const e=com(P.editarCampo(P.novaPasta(CFG),0,'nome','Digitado'),'d','cnh',{nome:'LIDO'});assert.equal(e.compradores[0].dados.nome,'Digitado');assert.equal(e.compradores[0].origem.nome,'manual');});
test('campo lido registra a origem', ()=>assert.equal(com(P.novaPasta(CFG),'d','cnh',{nome:'LIDO'}).compradores[0].origem.nome,'Lido da CNH'));
const DOIS={modalidade:'direta',compradores:[{perfil:'assal',civil:'cas'},{perfil:'aut',civil:'cas'}]};
test('certidao de casamento vale para os dois', ()=>{const e=com(P.novaPasta(DOIS),'d','cert_casamento',{});assert.deepEqual(e.documentos[0].compradores,[0,1]);});
test('comprador sugerido pelo CPF', ()=>{let e=P.editarCampo(P.novaPasta(DOIS),1,'cpf','529.982.247-25');e=com(e,'d','cnh',{cpf:'529.982.247-25'});assert.deepEqual(e.documentos[0].compradores,[1]);});
test('sem pista de comprador com dois fica em duvida', ()=>{const e=com(P.novaPasta(DOIS),'d','holerite',{competencias:['2026-10']});assert.equal(e.documentos[0].confirmado,false);assert.equal(P.pendencias(e,HOJE).some(p=>p.tipo==='duvida'),true);});
test('duvida e vencido entram nas pendencias', ()=>{const e=com(com(P.novaPasta(CFG),'a','resid',{dataEmissao:'2026-01-01'}),'b','cert_casamento',{});const t=P.pendencias(e,HOJE).map(p=>p.tipo);assert.ok(t.includes('vencido')&&t.includes('duvida')&&t.includes('falta'));});
test('progresso conta so conferidos', ()=>{const r=P.progresso(com(P.novaPasta(CFG),'d','cnh',{cpf:'529.982.247-25'}),HOJE);assert.deepEqual(r,{prontos:1,total:5,pct:20});});
test('trocar perfil nao perde documento', ()=>{let e=com(P.novaPasta(CFG),'d','holerite',{competencias:['2026-10']});e=P.reconfigurar(e,{modalidade:'direta',compradores:[{perfil:'emp',civil:'cas'}]});assert.equal(e.documentos.length,1);assert.equal(e.documentos[0].itemId,null);assert.equal(P.aClassificar(e).length,1);});
test('tirar o comprador 2 devolve o documento dele', ()=>{let e=P.editarCampo(P.novaPasta(DOIS),1,'cpf','529.982.247-25');e=com(e,'d','cnh',{cpf:'529.982.247-25'});e=P.reconfigurar(e,CFG);assert.equal(P.aClassificar(e).length,1);assert.equal(e.compradores.length,1);});
test('estado e JSON puro', ()=>{const e=com(P.novaPasta(CFG),'d','cnh',{});assert.deepEqual(JSON.parse(JSON.stringify(e)),e);});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `node --test tests/documentacao-pasta.test.js`. Expected: FAIL.

- [ ] **Step 3: Implementar**

Ordem em `estadoItem`: sem documento → falta; algum vencido → vencido; depois dúvidas (`confianca < LIMIAR_SEGURO` e não confirmado; comprador indefinido com 2 compradores; `confirmarAtualizada`; validade sem data; `quantidade` maior que as competências distintas; competência mais recente anterior ao mês atual − 2; `periodoMeses` não coberto em extratos; `todosOsTipos` incompleto; RG sem `cpf` lido; nome diferente no comprovante sem `decl_resid`). `confirmado` resolve as dúvidas, nunca o vencimento. `sugerirItem` interno: primeiro item do comprador que aceita o tipo, preferindo o que ainda não está conferido. Tipos compartilhados por padrão: `cert_casamento` e `cert_uniao`. Motivos conforme textos do canvas. `linhasPendencias` agrupa faltas por comprador, como a página PDF do canvas.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/documentacao-pasta.js tests/documentacao-pasta.test.js
git commit -m "feat(documentacao): estado da pasta, checklist e pendencias"
```

---

### Task 5: Montagem do PDF

**Files:** Create `assets/documentacao-pdf.js`; Test `tests/documentacao-pdf.test.js`

**Interfaces:**
- Consumes: `DocPasta.linhasPendencias`, `DocPasta.checklist`, tipos `Estado`/`Pagina`
- Produces: `DocPdf`:
  - `A4 = [595.28, 841.89]`, `FAIXA_RODAPE = 24`, `LIMITE_BYTES = 10485760`
  - `seguroWinAnsi(texto) -> string`, `nomeArquivo(estado) -> string`
  - `ordemDocumentos(estado, hojeISO) -> Documento[]` (comprador 1 pessoais e financeiros, depois comprador 2, na ordem do checklist; compartilhado só uma vez; "A classificar" no fim)
  - `posicionar(srcL, srcA, rot, x, y, escala) -> {x, y, rotate}`
  - `montar(PDFLib, {estado, arquivos, hojeISO, incluirMapa}) -> Promise<Uint8Array>`; `arquivos` é `{id: Uint8Array}`

- [ ] **Step 1: Escrever os testes**

Helper de teste: criar PDF de N páginas e JPEG mínimo fixo em base64, sem dados reais. `contarBT(pagina)` decodifica os streams de `Contents` com `PDFLib.decodePDFRawStream(s).decode()` e conta `BT`.

```js
test('seguroWinAnsi mantem portugues e troca o resto', ()=>assert.equal(D.seguroWinAnsi('São João → 日本'),'São João ? ??'));
test('nome do arquivo sem CPF nem acento', ()=>{const n=D.nomeArquivo(estadoCom({nome:'Marina Éxemplo',cpf:'529.982.247-25'}));assert.equal(n,'Pasta-Marina-Exemplo-Tabela-Direta.pdf');});
test('nome de arquivo sem nome do cliente', ()=>assert.equal(D.nomeArquivo(estadoCom({})),'Pasta-do-cliente-Tabela-Direta.pdf'));
test('uma pagina de resumo e os documentos', async()=>{const d=await carregar(await D.montar(PDFLib,baseCom2Docs));assert.equal(d.getPageCount(),3);});
test('resumo longo vira duas paginas e indice continua certo', async()=>{const d=await carregar(await D.montar(PDFLib,baseCom(45)));assert.equal(d.getPageCount(),47);});
test('documento compartilhado entra uma vez', ()=>assert.equal(D.ordemDocumentos(estadoCompartilhado,HOJE).length,1));
test('pagina em pe vira A4 em pe e deitada vira A4 deitado', async()=>{const d=await carregar(await D.montar(PDFLib,baseComPdf(841,595,0)));const {width,height}=d.getPage(1).getSize();assert.ok(width>height);assert.equal(Math.round(height),595);});
test('rotacao do PDF de origem e respeitada', async()=>{const d=await carregar(await D.montar(PDFLib,baseComPdf(595,841,90)));const {width,height}=d.getPage(1).getSize();assert.ok(width>height);});
test('posicionar compensa a rotacao', ()=>{assert.deepEqual(D.posicionar(100,50,90,10,20,2),{x:10,y:220,rotate:-90});assert.deepEqual(D.posicionar(100,50,180,10,20,2),{x:210,y:120,rotate:-180});assert.deepEqual(D.posicionar(100,50,270,10,20,2),{x:110,y:20,rotate:-270});});
test('sem mapa quando nao pediu', async()=>assert.equal((await carregar(await D.montar(PDFLib,{...baseCom2Docs,incluirMapa:false}))).catalog.get(PDFLib.PDFName.of('PortalDocCliente')),undefined));
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `node --test tests/documentacao-pdf.test.js`. Expected: FAIL.

- [ ] **Step 3: Implementar `montar` e auxiliares**

Helvetica e Helvetica-Bold (`StandardFonts`), como o PDF do simulador; todo texto passa por `seguroWinAnsi`. Layout do resumo conforme `PDF-Resumo.dc.html`. Calcular as páginas de resumo antes de escrever o índice.

Cada página de documento vira página nova A4 (deitada se a dimensão efetiva, já com `/Rotate` do original + `rotacao` do corretor, for mais larga que alta), com o conteúdo inteiro acima de `FAIXA_RODAPE`, nunca coberto. PDF: `embedPdf` + `drawPage`; imagem: `embedJpg`/`embedPng` + `drawImage`. `embedPage` ignora `/Rotate`, por isso `posicionar`:

```
R=0: (x, y)   R=90: (x, y + e*srcL)   R=180: (x + e*srcL, y + e*srcA)   R=270: (x + e*srcA, y)   rotate = -R
```

Rodapé: identificação do documento à esquerda e "Página n de m" à direita, em cinza.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/documentacao-pdf.js tests/documentacao-pdf.test.js
git commit -m "feat(documentacao): montagem do PDF com resumo, indice e rodape"
```

---

### Task 6: Pasta parcial e limite de 10 MB

**Files:** Modify `assets/documentacao-pdf.js`; Test `tests/documentacao-pdf.test.js`

**Interfaces:**
- Consumes: `DocPdf.montar`
- Produces: `DocPdf.restaurar(PDFLib, bytes) -> Promise<{estado, arquivos}|null>`; `DocPdf.NIVEIS = [{maxLado:2000,q:.82},{maxLado:1600,q:.72},{maxLado:1300,q:.6}]`; `DocPdf.comprimirAteCaber(PDFLib, entrada, recomprimir) -> Promise<{bytes, nivel:number|null, excedeu:bool}>`, com `recomprimir(pagina, nivel) -> Promise<Uint8Array>`; `DocPdf.estimarBytes(estado, arquivos) -> number`; `DocPdf.formatarMB(bytes) -> '6,8 MB'`

- [ ] **Step 1: Escrever os testes**

```js
test('mapa volta com a pasta inteira', async()=>{const r=await D.restaurar(PDFLib,await D.montar(PDFLib,{...base,incluirMapa:true}));assert.deepEqual(r.estado.config,base.estado.config);assert.equal(r.estado.compradores[0].dados.nome,'Marina Exemplo');assert.equal(r.estado.documentos.length,base.estado.documentos.length);assert.ok(r.estado.documentos[0].paginas[0].envolvida);});
test('resumo nao volta como documento', async()=>{const r=await D.restaurar(PDFLib,await D.montar(PDFLib,{...base,incluirMapa:true}));const d=await D.montar(PDFLib,{estado:r.estado,arquivos:r.arquivos,hojeISO:HOJE,incluirMapa:false});assert.equal((await carregar(d)).getPageCount(),(await carregar(await D.montar(PDFLib,{...base,incluirMapa:false}))).getPageCount());});
test('rodape nao acumula em duas geracoes', async()=>{let b=await D.montar(PDFLib,{...base,incluirMapa:true});const g1=contarBT((await carregar(b)).getPage(1));for(let i=0;i<2;i++){const r=await D.restaurar(PDFLib,b);b=await D.montar(PDFLib,{estado:r.estado,arquivos:r.arquivos,hojeISO:HOJE,incluirMapa:true});}assert.equal(contarBT((await carregar(b)).getPage(1)),g1);});
test('pagina restaurada nao encolhe', async()=>{const a=await D.montar(PDFLib,{...base,incluirMapa:true});const r=await D.restaurar(PDFLib,a);const b=await D.montar(PDFLib,{estado:r.estado,arquivos:r.arquivos,hojeISO:HOJE,incluirMapa:false});assert.deepEqual((await carregar(b)).getPage(1).getSize(),(await carregar(a)).getPage(1).getSize());});
test('PDF comum nao restaura', async()=>assert.equal(await D.restaurar(PDFLib,await pdfComum(1)),null));
test('mapa corrompido e tratado como PDF comum', async()=>assert.equal(await D.restaurar(PDFLib,await pdfComMapa('{quebrado')),null));
test('mapa nao guarda texto lido', async()=>{const r=await D.restaurar(PDFLib,await D.montar(PDFLib,{...baseComTexto,incluirMapa:true}));assert.equal(JSON.stringify(r.estado).includes('TEXTO-BRUTO'),false);});
test('sem compressao quando ja cabe', async()=>{const r=await D.comprimirAteCaber(PDFLib,base,async()=>{throw new Error('nao deveria')});assert.equal(r.nivel,null);assert.equal(r.excedeu,false);});
test('desce os niveis ate caber', async()=>{const niveis=[];const r=await D.comprimirAteCaber(PDFLib,baseGrandeImagem(11*1048576),async(p,n)=>{niveis.push(n);return jpegDeTamanho(n===1?1000:11*1048576);});assert.equal(r.nivel,1);assert.equal(r.excedeu,false);});
test('avisa quando nem o ultimo nivel cabe', async()=>{const r=await D.comprimirAteCaber(PDFLib,baseGrandeImagem(11*1048576),async()=>jpegDeTamanho(11*1048576));assert.equal(r.excedeu,true);assert.equal(r.nivel,2);assert.ok(r.bytes.length>D.LIMITE_BYTES);});
test('so recomprime paginas de imagem', async()=>{const vistos=[];await D.comprimirAteCaber(PDFLib,baseMistaGrande,async p=>{vistos.push(p);return jpegPequeno});assert.ok(vistos.every(p=>p.somenteImagem));});
test('formatarMB', ()=>assert.equal(D.formatarMB(7130316),'6,8 MB'));
```

- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL nos novos testes.

- [ ] **Step 3: Implementar**

Mapa em `catalog.set(PDFName.of('PortalDocCliente'), PDFHexString.fromText(json))`, com `{v:1, estado, paginas:[{docId, indiceDoc}]}`; só campos de `Estado` entram, nunca texto bruto. Em `restaurar`, as páginas passam a `{arquivo:'restaurado', formato:'pdf', indice, envolvida:true}`. Em `montar`, página `envolvida` usa `copyPages`, tira o rodapé antigo e desenha o novo, sem encolher de novo.

Remoção do rodapé, segura porque a página envolvida só contém o `Do` do conteúdo e o texto do rodapé: decodificar os streams de `Contents`, juntar, tirar `/BT[\s\S]*?ET/g`, gravar um stream único com `context.flateStream` em `page.node.set(PDFName.of('Contents'), ref)`.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/documentacao-pdf.js tests/documentacao-pdf.test.js
git commit -m "feat(documentacao): retomar pasta parcial e limite de 10 MB"
```

---

### Task 7: Conversão de Word, Excel e PowerPoint

**Files:** Create `assets/documentacao-conversao.js`; Test `tests/documentacao-conversao.test.js`

**Interfaces:**
- Consumes: `DocPdf.seguroWinAnsi`
- Produces: `DocConversao`: `Bloco = {tipo:'titulo'|'paragrafo'|'linha'|'imagem', texto?, celulas?, dados?, formato?}`; `htmlParaBlocos(html) -> Bloco[]`; `planilhaParaBlocos(linhas) -> Bloco[]`; `pptxParaBlocos(JSZip, bytes) -> Promise<Bloco[]>`; `blocosParaPdf(PDFLib, blocos) -> Promise<Uint8Array>`

- [ ] **Step 1: Escrever os testes**

```js
test('html do mammoth vira blocos na ordem', ()=>assert.deepEqual(C.htmlParaBlocos('<h1>A &amp; B</h1><p>Texto <strong>x</strong></p><ul><li>Item</li></ul>').map(b=>[b.tipo,b.texto]),[['titulo','A & B'],['paragrafo','Texto x'],['paragrafo','Item']]));
test('imagem embutida no Word nao se perde', ()=>{const b=C.htmlParaBlocos('<p><img src="data:image/png;base64,iVBOR" /></p>');assert.equal(b[0].tipo,'imagem');assert.equal(b[0].formato,'png');});
test('planilha ignora linhas vazias', ()=>assert.equal(C.planilhaParaBlocos([['a','b'],[],[null,''],['c']]).length,2));
test('slides em ordem numerica', async()=>{const b=await C.pptxParaBlocos(JSZip,await pptx({'slide10.xml':'DEZ','slide2.xml':'DOIS'}));assert.deepEqual(b.filter(x=>x.tipo==='paragrafo').map(x=>x.texto),['DOIS','DEZ']);});
test('texto longo pagina', async()=>assert.ok((await carregar(await C.blocosParaPdf(PDFLib,Array(200).fill({tipo:'paragrafo',texto:'linha de texto'})))).getPageCount()>1));
test('planilha larga cabe na pagina', async()=>{const d=await carregar(await C.blocosParaPdf(PDFLib,[{tipo:'linha',celulas:Array(30).fill('valor longo da coluna')}]));assert.ok(d.getPage(0).getWidth()>d.getPage(0).getHeight());});
test('documento vazio gera pagina com aviso em vez de quebrar', async()=>assert.equal((await carregar(await C.blocosParaPdf(PDFLib,[]))).getPageCount(),1));
test('caractere fora do WinAnsi nao quebra', async()=>assert.ok(await C.blocosParaPdf(PDFLib,[{tipo:'paragrafo',texto:'→ 日本'}])));
```

- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.

- [ ] **Step 3: Implementar**

A saída do mammoth é HTML simples: tokenizar com regex sem DOM, para testar no Node. Slides: `a:t` agrupados por `a:p`; imagens via `slideN.xml.rels` em jpg/png. Tabela deitada quando passar de 8 colunas; fonte mínima 7; o que não couber quebra na própria célula.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/documentacao-conversao.js tests/documentacao-conversao.test.js
git commit -m "feat(documentacao): conversao simplificada de Word, Excel e PowerPoint"
```

---

### Task 8: Entrada de arquivos, qualidade e fila

**Files:** Create `assets/documentacao-arquivos.js` (puro), `assets/documentacao-navegador.js` (DOM); Test `tests/documentacao-arquivos.test.js`

**Interfaces:**
- Consumes: `DocLeitura.classificar`, `DocLeitura.extrairCampos`
- Produces:
  - `DocArquivos.LIMITES = {arquivoBytes: 41943040, paginasPorPasta: 150}`
  - `detectarTipo(nome, bytes) -> 'pdf'|'jpg'|'png'|'webp'|'heic'|'docx'|'xlsx'|'pptx'|'antigo'|'vazio'|'desconhecido'`
  - `criarFila() -> {adicionar(id, fn):Promise, cancelar(id), tamanho()}`: um trabalho por vez, erro não para a fila
  - `avaliarQualidade({cinza,largura,altura}) -> string[]` entre `escura|estourada|borrada|pequena`; `mensagemQualidade(problemas, nome, corteProvavel) -> {titulo, texto}`
  - `camposEsperados(tipo, campos) -> bool` (false sugere corte)
  - `processar(entrada, deps, hojeISO) -> Promise<{paginas, leitura, qualidade, erro:null|'senha'|'antigo'|'vazio'|'desconhecido'|'heic'|'grande'|'corrompido'}>`; `entrada = {id,nome,bytes,senha?}`; `deps = {normalizarImagem, abrirPdf, converter, ocr, registrarArquivo}`
  - `DocNavegador`: `normalizarImagem`, `abrirPdf(bytes, senha) -> {paginas, texto(i), renderizar(i, maxLado, q), cinza(i)}` , `converter(tipo, bytes)`, `ocr(jpegBytes)`, `carregarScript(src)`, `baixar(bytes, nome)`, `recomprimir(pagina, nivel, arquivos)`

- [ ] **Step 1: Escrever os testes**

```js
const b=(...x)=>Uint8Array.from(x);
test('bytes valem mais que a extensao', ()=>{assert.equal(A.detectarTipo('foto.pdf',b(0xFF,0xD8,0xFF,0xE0)),'jpg');assert.equal(A.detectarTipo('a.jpg',new TextEncoder().encode('%PDF-1.7')),'pdf');});
test('HEIC, formatos antigos e vazio', ()=>{assert.equal(A.detectarTipo('x.heic',heicHeader),'heic');assert.equal(A.detectarTipo('x.doc',b(0xD0,0xCF,0x11,0xE0)),'antigo');assert.equal(A.detectarTipo('x.jpg',b()),'vazio');assert.equal(A.detectarTipo('x.exe',b(1,2,3,4)),'desconhecido');});
test('zip do Office pela extensao', ()=>{for(const [n,t] of [['a.docx','docx'],['a.xlsx','xlsx'],['a.pptx','pptx']])assert.equal(A.detectarTipo(n,b(0x50,0x4B,3,4)),t);});
test('fila roda em ordem e continua apos erro', async()=>{const f=A.criarFila(),o=[];const p=[f.adicionar('1',async()=>{o.push(1);throw new Error('x')}).catch(()=>{}),f.adicionar('2',async()=>o.push(2))];await Promise.all(p);assert.deepEqual(o,[1,2]);});
test('um trabalho por vez', async()=>{const f=A.criarFila();let ativos=0,max=0;const j=async()=>{ativos++;max=Math.max(max,ativos);await new Promise(r=>setTimeout(r,5));ativos--;};await Promise.all([f.adicionar('a',j),f.adicionar('b',j),f.adicionar('c',j)]);assert.equal(max,1);});
test('cancelar tira da fila', async()=>{const f=A.criarFila();let rodou=false;const p=f.adicionar('a',()=>new Promise(r=>setTimeout(r,5)));const q=f.adicionar('b',async()=>{rodou=true});f.cancelar('b');await p;await q.catch(()=>{});assert.equal(rodou,false);});
test('imagem escura', ()=>assert.ok(A.avaliarQualidade(img(30,'liso')).includes('escura')));
test('imagem lisa e borrada; com contraste nao', ()=>{assert.ok(A.avaliarQualidade(img(150,'liso')).includes('borrada'));assert.equal(A.avaliarQualidade(img(150,'xadrez')).includes('borrada'),false);});
test('imagem pequena', ()=>assert.ok(A.avaliarQualidade({...img(150,'xadrez'),largura:400,altura:300}).includes('pequena')));
test('campos esperados ausentes sugerem corte', ()=>{assert.equal(A.camposEsperados('holerite',{competencias:[]}),false);assert.equal(A.camposEsperados('holerite',{competencias:['2026-10'],rendaBruta:'R$ 1,00'}),true);});
test('mensagem de corte fala em pode estar cortado', ()=>assert.match(A.mensagemQualidade([],'a.jpg',true).titulo,/cortad/));
test('mensagem de foto escura ensina a refazer', ()=>assert.match(A.mensagemQualidade(['escura'],'a.jpg',false).texto,/janela/));
test('PDF com senha devolve erro proprio', async()=>assert.equal((await A.processar(entradaPdf,depsSenha,HOJE)).erro,'senha'));
test('com a senha, segue em imagem', async()=>{const r=await A.processar({...entradaPdf,senha:'x'},depsPdfAberto({criptografado:true}),HOJE);assert.equal(r.erro,null);assert.ok(r.paginas.every(p=>p.formato==='jpg'));});
test('PDF com texto nao chama OCR', async()=>{let ocr=0;await A.processar(entradaPdf,depsPdfAberto({texto:'CARTEIRA NACIONAL DE HABILITACAO',ocr:()=>ocr++}),HOJE);assert.equal(ocr,0);});
test('falha do OCR nao derruba o documento', async()=>{const r=await A.processar(entradaJpg,depsImagem({ocr:async()=>{throw new Error('sem memoria')}}),HOJE);assert.equal(r.erro,null);assert.equal(r.leitura.tipo,null);assert.ok(r.paginas.length);});
test('formatos recusados nao chamam nada', async()=>{for(const [e,t] of [[entradaDoc,'antigo'],[entradaVazia,'vazio'],[entradaGrande,'grande']])assert.equal((await A.processar(e,depsQueFalham,HOJE)).erro,t);});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `node --test tests/documentacao-arquivos.test.js`. Expected: FAIL.

- [ ] **Step 3: Implementar `documentacao-arquivos.js`**

Qualidade: média `< 70` escura, `> 235` estourada; variância do Laplaciano `< 60` borrada; menor lado `< 700` pequena. OCR só nas 2 primeiras páginas, 60 s por página. Corte é sinal fraco: `camposEsperados` falso em leitura de boa confiança vira "pode estar cortado".

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Implementar `documentacao-navegador.js`**

Imagem: `createImageBitmap(blob, {imageOrientation:'from-image'})`, máximo 2000 px, JPEG 0,85. Pdf.js via `import('assets/vendor/pdfjs/pdf.min.mjs')`, `GlobalWorkerOptions.workerSrc` e `wasmUrl` locais; erro de senha por `PasswordException`. PDF que o pdf-lib não abre (protegido) vira JPEG por página. Tesseract: `createWorker('por', 1, {workerPath, corePath:'assets/vendor/tesseract/core', langPath:'assets/vendor/tesseract/lang', workerBlobURL:false, cacheMethod:'none'})`, encerrado ao ficar ocioso. Mammoth, SheetJS, JSZip e Tesseract só carregam quando usados. HEIC: tentar `createImageBitmap`; falhando, erro `heic`.

- [ ] **Step 6: Commit**

```bash
git add assets/documentacao-arquivos.js assets/documentacao-navegador.js tests/documentacao-arquivos.test.js
git commit -m "feat(documentacao): entrada de arquivos, qualidade e fila de leitura"
```

---

### Task 9: Página, início, tabela e compradores

**Files:** Create `documentacao-cliente.html`, `assets/documentacao.css`, `assets/documentacao-ui.js`, `assets/documentacao-app.js`; Test `tests/documentacao-paginas.test.js`, `tests/documentacao-ui.test.js`

**Interfaces:**
- Consumes: `DocRegras`, `DocPasta`, `FinanciamentoUI.morph` (de `assets/financiamento-ui.js`)
- Produces: `DocUi` (funções puras que devolvem HTML): `esc(s)`, `telaInicio()`, `telaTabela(estado)`, `telaCompradores(estado)`; `DocApp` com `estado`, `arquivos` (em memória) e `ir(tela)`; telas `inicio|tabela|compradores|documentos|resumo|baixar|ferramentas`. Ações em `data-a`, delegadas no `<main>`.

- [ ] **Step 1: Escrever os testes**

```js
test('pagina declara a politica que impede envio', ()=>{const h=ler('documentacao-cliente.html');assert.match(h,/http-equiv="Content-Security-Policy"/);assert.match(h,/connect-src 'self'/);assert.match(h,/script-src 'self' 'wasm-unsafe-eval'/);assert.equal(/<script(?![^>]*src=)[^>]*>/.test(h),false);});
test('scripts so locais', ()=>{for(const m of ler('documentacao-cliente.html').matchAll(/<script[^>]+src="([^"]+)"/g))assert.ok(m[1].startsWith('assets/'),m[1]);});
test('nada persiste nem sai', ()=>{for(const f of ['regras','leitura','pasta','pdf','conversao','arquivos','navegador','ui','app']){const s=ler(`assets/documentacao-${f}.js`);assert.equal(/localStorage|sessionStorage|indexedDB|caches\.open|sendBeacon|XMLHttpRequest/.test(s),false,f);assert.equal(/fetch\(\s*['"`]http/.test(s),false,f);}});
test('nao aponta na home ainda', ()=>assert.equal(ler('index.html').includes('href="documentacao-cliente.html"'),false));
test('esc neutraliza HTML', ()=>assert.equal(U.esc('<img src=x onerror="a">'),'&lt;img src=x onerror=&quot;a&quot;&gt;'));
test('tabela marca a escolhida', ()=>{const h=U.telaTabela(P.novaPasta(CFG));assert.match(h,/class="tile on"[^>]*aria-pressed="true"[\s\S]*Tabela Direta/);});
test('compradores mostra 5 perfis por comprador', ()=>assert.equal((U.telaCompradores(P.novaPasta(DOIS)).match(/data-a="perfil"/g)||[]).length,10));
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `node --test tests/documentacao-paginas.test.js tests/documentacao-ui.test.js`. Expected: FAIL.

- [ ] **Step 3: Implementar**

CSP em `<meta>`: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'`. Cabeçalho real com logo e passos, como `simulador-financiamento.html:19-36`. `assets/documentacao.css` parte de `docs/design/documentacao-cliente/fonte` (estilos do canvas, `doc.css`), escopado em `body.dc`. Telas `M1`, `M2`, `M3` no celular; `Desktop-Inicio` e `Desktop-Configurar` a partir de 900 px. Todo valor dinâmico passa por `DocUi.esc`. `beforeunload` ativo enquanto houver documento e alteração sem download. Reconfigurar usa `DocPasta.reconfigurar`.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Verificar no navegador**

`preview_start` `portal-do-corretor`; abrir `/documentacao-cliente`; navegar até Compradores em 390 px e em desktop. Expected: sem erro no console e sem violação de CSP; igual a M1-M3.

- [ ] **Step 6: Commit**

```bash
git add documentacao-cliente.html assets/documentacao.css assets/documentacao-ui.js assets/documentacao-app.js tests/documentacao-paginas.test.js tests/documentacao-ui.test.js
git commit -m "feat(documentacao): pagina, inicio e configuracao da venda"
```

---

### Task 10: Tela de documentos e conferência

**Files:** Modify `assets/documentacao-ui.js`, `assets/documentacao-app.js`, `assets/documentacao.css`, `documentacao-cliente.html`; Test `tests/documentacao-ui.test.js`

**Interfaces:**
- Consumes: `DocPasta.checklist/progresso/aClassificar/mover/confirmar/remover`, `DocArquivos.processar/criarFila/mensagemQualidade`, `DocNavegador`, `DocPdf.estimarBytes/formatarMB`
- Produces: `DocUi.telaDocumentos(estado, {hojeISO, avisos, lendo, tamanhoBytes})`, `DocUi.conferir(doc, estado)`

- [ ] **Step 1: Escrever os testes**

```js
test('vazio lista o que pedir antes de anexar', ()=>{const h=U.telaDocumentos(P.novaPasta(CFG),opts);assert.match(h,/Comprovante de residência/);assert.match(h,/t-falta/);});
test('nome malicioso nao vira HTML', ()=>{const e=P.adicionarDocumento(P.novaPasta(CFG),{id:'d',nome:'<img src=x onerror=1>.jpg',paginas:[],qualidade:[]});const h=U.telaDocumentos(e,opts)+U.conferir(e.documentos[0],e);assert.equal(h.includes('<img src=x'),false);});
test('texto lido malicioso nao vira HTML', ()=>{const h=U.telaDocumentos(comLeitura({nome:'<b onclick=1>'}),opts);assert.equal(h.includes('<b onclick'),false);});
test('aviso de qualidade aparece com o nome do arquivo', ()=>assert.match(U.telaDocumentos(P.novaPasta(CFG),{...opts,avisos:[{nome:'a.jpg',titulo:'Foto escura',texto:'t'}]}),/Foto escura/));
test('Associativo mostra aviso provisorio', ()=>assert.match(U.telaDocumentos(P.novaPasta({modalidade:'assoc',compradores:[{perfil:'assal',civil:'solt'}]}),opts),/em validação/));
test('avisos gerais aparecem na tela', ()=>assert.match(U.telaDocumentos(P.novaPasta(CFG),opts),/FID/));
test('nao usa a palavra aprovado', ()=>assert.equal(/aprovad/i.test(U.telaDocumentos(P.novaPasta(CFG),opts)),false));
test('conferir com dois compradores oferece Dos dois', ()=>assert.match(U.conferir(docDe(DOIS),P.novaPasta(DOIS)),/Dos dois/));
```

- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.

- [ ] **Step 3: Implementar**

Telas `M4`, `M5`, `M6`, `Desktop-Pasta`, `Desktop-Conferir`. `<input type="file" multiple accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx">` e arrastar e soltar. Cada arquivo vai para a fila e a tela segue utilizável. Erros usam o texto de cada caso; `senha` abre `FinanciamentoUI.miniPopup` com o campo de senha. Conferir: prévia pelo pdf.js, girar, tirar página e dividir atualizam `paginas` do documento.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Verificar no navegador**

Com arquivos sintéticos criados na sessão (PDF com texto fictício de holerite, foto escura, PDF com senha, `.doc`): anexar em lote em 390 px. Expected: holerite vai ao item certo; foto gera aviso; senha abre popup; `.doc` traz mensagem própria; demais seguem; nenhuma requisição fora da origem em `read_network_requests`.

- [ ] **Step 6: Commit**

```bash
git add assets/documentacao-ui.js assets/documentacao-app.js assets/documentacao.css documentacao-cliente.html tests/documentacao-ui.test.js
git commit -m "feat(documentacao): checklist, anexos e conferencia de documentos"
```

---

### Task 11: Resumo, download e retomada

**Files:** Modify `assets/documentacao-ui.js`, `assets/documentacao-app.js`, `assets/documentacao.css`; Test `tests/documentacao-ui.test.js`

**Interfaces:**
- Consumes: `DocPasta.pendencias/editarCampo/editarVenda`, `DocPdf.comprimirAteCaber/restaurar/nomeArquivo`, `DocNavegador.baixar/recomprimir`
- Produces: `DocUi.telaResumo(estado)`, `DocUi.telaBaixar(estado, {hojeISO, tamanhoBytes, excedeu})`, `DocApp.decidirRetomada(temPastaEmAndamento, pastaRestaurada) -> 'restaurar'|'confirmar'|'documento-comum'` (exportada também em `DocUi` para teste)

- [ ] **Step 1: Escrever os testes**

```js
test('resumo mostra a origem de cada campo', ()=>assert.match(U.telaResumo(comLeitura({nome:'Marina Exemplo'})),/Lido da CNH/));
test('tabela no resumo e somente leitura', ()=>assert.match(U.telaResumo(P.novaPasta(CFG)),/id="r-tabela"[^>]*readonly/));
test('valor com aspas nao quebra o campo', ()=>assert.equal(U.telaResumo(P.editarCampo(P.novaPasta(CFG),0,'nome','a" onfocus="x')).includes('onfocus="x"'),false));
test('baixar lista pendencias e permite seguir', ()=>{const h=U.telaBaixar(P.novaPasta(CFG),{hojeISO:HOJE,tamanhoBytes:1});assert.match(h,/Baixar mesmo assim/);assert.match(h,/Voltar e resolver/);});
test('pasta completa nao fala em pendencia', ()=>assert.equal(/pendência/.test(U.telaBaixar(pastaCompleta,{hojeISO:HOJE,tamanhoBytes:1})),false));
test('acima do limite avisa', ()=>assert.match(U.telaBaixar(P.novaPasta(CFG),{hojeISO:HOJE,tamanhoBytes:11e6,excedeu:true}),/não coube em 10 MB/));
test('reanexar parcial nunca substitui sem perguntar', ()=>{assert.equal(U.decidirRetomada(false,true),'restaurar');assert.equal(U.decidirRetomada(true,true),'confirmar');assert.equal(U.decidirRetomada(true,false),'documento-comum');assert.equal(U.decidirRetomada(false,false),'documento-comum');});
```

- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.

- [ ] **Step 3: Implementar**

Telas `M7`, `M8`, `Desktop-Resumo`, `Desktop-Baixar`. `incluirMapa = pendencias.length > 0`. Sucesso desativa o aviso de saída até a próxima alteração. Excedendo o limite: mostra o tamanho real, avisa e deixa baixar. "Continuar uma pasta baixada" e o anexo usam `decidirRetomada`.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Verificar no navegador**

Montar pasta com pendência, baixar, recarregar, usar "Continuar uma pasta baixada" com esse PDF. Expected: pasta volta com resumo e estados; novo anexo funciona; PDF final abre com resumo, índice certo e rodapé único; nome sem CPF.

- [ ] **Step 6: Commit**

```bash
git add assets/documentacao-ui.js assets/documentacao-app.js assets/documentacao.css tests/documentacao-ui.test.js
git commit -m "feat(documentacao): resumo, download com pendencias e retomada"
```

---

### Task 12: Ferramentas avulsas

**Files:** Create `assets/documentacao-ferramentas.js`; Modify `assets/documentacao-ui.js`, `assets/documentacao-app.js`, `assets/documentacao.css`, `documentacao-cliente.html`; Test `tests/documentacao-ferramentas.test.js`

**Interfaces:**
- Consumes: `PDFLib`, `DocConversao`, `DocNavegador`, `DocPdf.formatarMB`
- Produces: `DocFerramentas`: `juntar(PDFLib, itens:[{bytes,formato}]) -> Uint8Array`, `dividir(PDFLib, bytes, cortes:number[]) -> Uint8Array[]`, `gruposDeCorte(total, cortes) -> [[inicio,fim]]`, `comprimir(PDFLib, bytes, nivel, recomprimir) -> {bytes, antes, depois}`; nível `Máxima|Equilibrada|Menor arquivo` = `DocPdf.NIVEIS[0|1|2]`

- [ ] **Step 1: Escrever os testes**

```js
test('juntar mantem a ordem e soma paginas', async()=>assert.equal((await carregar(await F.juntar(PDFLib,[{bytes:await pdf(2),formato:'pdf'},{bytes:await pdf(1),formato:'pdf'}]))).getPageCount(),3));
test('dividir gera um arquivo por trecho', async()=>{const a=await F.dividir(PDFLib,await pdf(4),[2]);assert.equal(a.length,2);assert.equal((await carregar(a[1])).getPageCount(),2);});
test('cortes fora de ordem, repetidos e invalidos', ()=>assert.deepEqual(F.gruposDeCorte(5,[3,1,3,0,9]),[[0,1],[1,3],[3,5]]));
test('sem cortes devolve um grupo', ()=>assert.deepEqual(F.gruposDeCorte(3,[]),[[0,3]]));
test('comprimir nunca entrega arquivo maior', async()=>{const b=await pdf(1);const r=await F.comprimir(PDFLib,b,1,async()=>new Uint8Array(b.length*5));assert.equal(r.depois,r.antes);});
```

- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.

- [ ] **Step 3: Implementar**

Tela `Desktop-Ferramentas`, responsiva; acessível por `#ferramentas`. Usar a mesma entrada de arquivos e o aviso de layout simplificado na conversão. Resultado baixado direto; nada retido depois do download.

- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.

- [ ] **Step 5: Verificar no navegador**

Executar as quatro ferramentas com arquivos sintéticos. Expected: arquivos baixados abrem; conversão de `.docx`, `.xlsx` e `.pptx` sem erro de CSP.

- [ ] **Step 6: Commit**

```bash
git add assets/documentacao-ferramentas.js assets/documentacao-ui.js assets/documentacao-app.js assets/documentacao.css documentacao-cliente.html tests/documentacao-ferramentas.test.js
git commit -m "feat(documentacao): ferramentas avulsas de PDF"
```

---

### Task 13: Verificação completa

**Files:** Ajustes em arquivos `assets/documentacao-*` que a verificação apontar; atualizar `docs/design/documentacao-cliente/README.md`

- [ ] **Step 1: Suíte inteira**

Run: `node --test tests/*.test.js`. Expected: só a falha pré-existente de `home-paginas`.

- [ ] **Step 2: Percorrer as 4 modalidades e os 5 perfis no navegador**

Conferir os títulos do checklist contra a spec §5.2, incluindo 2 compradores e FGTS em um só. Expected: todos batem.

- [ ] **Step 3: Teste de carga no celular emulado**

20 fotos sintéticas de 4000 px em 390 px. Expected: tela responde durante a leitura, sem aba travada; PDF final até 10 MB ou aviso de excesso.

- [ ] **Step 4: Privacidade**

`read_network_requests` durante um fluxo completo. Expected: só a própria origem e Google Fonts, nenhum POST. No console: `localStorage.length` e `indexedDB.databases()` sem nada desta ferramenta.

- [ ] **Step 5: Teste com documentos reais, pelo usuário**

Pedir ao usuário para testar com documentos reais no próprio aparelho, sem compartilhar nada, e ajustar limiares de `documentacao-leitura.js` e `documentacao-arquivos.js` conforme o resultado.

- [ ] **Step 6: Commit dos ajustes**

```bash
git add assets/documentacao-leitura.js assets/documentacao-arquivos.js assets/documentacao-ui.js assets/documentacao-app.js assets/documentacao.css docs/design/documentacao-cliente/README.md
git commit -m "fix(documentacao): ajustes da verificacao completa"
```

---

### Task 14: Liberação (BLOQUEADA)

**Não executar até o usuário confirmar por escrito as regras do Associativo por perfil (spec §5.2) e os demais pontos marcados na spec §11.**

**Files:** Modify `assets/documentacao-regras.js`, `tests/documentacao-regras.test.js`, `index.html`, `tests/documentacao-paginas.test.js`; Delete `em-breve-documentacao.html`

- [ ] **Step 1: Aplicar as regras confirmadas**

Atualizar o Associativo, trocar os testes de `provisorio` para a regra confirmada, `ASSOCIATIVO_PROVISORIO = false`. Remover o aviso "em validação" da interface.

- [ ] **Step 2: Escrever o teste do card da home**

```js
test('home aponta para a ferramenta', ()=>{const h=ler('index.html');assert.ok(h.includes('href="documentacao-cliente.html"'));assert.equal(h.includes('em-breve-documentacao.html'),false);});
```

Remover o teste "nao aponta na home ainda" da Task 9.

- [ ] **Step 3: Trocar o card "Em breve" por link real e remover `em-breve-documentacao.html`**, com ícone `pasta.svg`.

- [ ] **Step 4: Rodar a suíte.** Run: `node --test tests/*.test.js`. Expected: PASS, exceto falhas já conhecidas.

- [ ] **Step 5: Commit, PR e deploy seguindo `WORKFLOW.md`**

```bash
git add assets/documentacao-regras.js tests/documentacao-regras.test.js index.html tests/documentacao-paginas.test.js em-breve-documentacao.html
git commit -m "feat(documentacao): regras do Associativo validadas e liberacao na home"
```
