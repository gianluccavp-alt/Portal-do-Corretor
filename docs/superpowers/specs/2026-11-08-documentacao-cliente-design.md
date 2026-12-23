# Documentação do Cliente — design

**Data:** 08/11/2026
**Status:** aprovado em 08/11/2026, telas aprovadas; publicação bloqueada até validar o Associativo (§5.2)
**Telas (canvas, privado):** https://claude.ai/artifact/JAdPaLHFLhftKGhXdQbv77
**Substitui:** a página `em-breve-documentacao.html` e o card "Em breve" da home
**Fontes das regras:** `Apresentacao Tabela Direta.pptx` (Financiamento Direto / Grupo Direcional), lista do usuário para o Associativo, FAQ e "Documentação básica" da CAIXA (§5)

## 1. Objetivo

O corretor monta a pasta do cliente **certa na primeira tentativa**. Hoje os documentos chegam de todo jeito (foto de WhatsApp, PDF baixado, papel escaneado, Word/Excel) e o CCA devolve pastas pelos quatro motivos: documento faltando, documento vencido, ilegível ou cortado, e pasta bagunçada.

A ferramenta faz três coisas:

1. **Diz o que é preciso** para aquela venda: modalidade + perfil de renda + comprador(es).
2. **Confere enquanto o corretor anexa:** categoriza, marca o checklist, avisa o que falta, o que venceu e o que está ilegível.
3. **Entrega um PDF único:** primeira página com o resumo do cliente para o CCA, depois os documentos em ordem.

Além disso, oferece as ferramentas de PDF (juntar, dividir, comprimir, converter) soltas, como um iLovePDF.

Sucesso: o CCA recebe um PDF só, encontra os dados na primeira página, os documentos em ordem, e não devolve a pasta por falta, vencimento ou legibilidade.

### Fora de escopo

- Guardar pastas ou documentos em servidor ou no navegador. Sem login e sem histórico. Retomar só é possível reanexando o PDF parcial que o próprio corretor baixou (§3).
- Enviar a pasta direto ao CCA ou à CAIXA. O corretor baixa o PDF e envia como já faz.
- Dizer se o crédito será aprovado. Comprometimento de 40%, restrições e idade + prazo não são calculados.
- Documentos do imóvel e do vendedor. O imóvel é da própria Direcional e a pasta é do comprador.
- Mais de 2 compradores.

### O que tornaria isto um fracasso

- Qualquer documento sair do aparelho do corretor.
- Custo por uso.
- A ferramenta afirmar com certeza algo que apenas sugeriu. Leitura automática é sempre sugestão que o corretor pode corrigir.
- Apresentar checklist completo como garantia de aprovação.
- Regra errada de modalidade ou perfil levando o corretor a montar a pasta errada com confiança.
- Travar o celular do corretor no meio do atendimento.

## 2. Decisões do usuário (08/11/2026)

| Tema | Decisão |
|---|---|
| Guardar a pasta | **Não guardar.** Montou, baixou, acabou. |
| Leitura dos documentos | **Script próprio no aparelho, sem IA paga.** PDF com texto + OCR gratuito nas fotos. |
| Conversão de Word, Excel, PowerPoint | **No navegador**, aceitando layout simplificado. |
| Compradores por pasta | **Até 2**, cada um com seu checklist e seu perfil de renda. |
| Baixar com pendências | **Permitido, com aviso.** As pendências aparecem listadas no cabeçalho do PDF. |
| Lista enviada no pedido | **É a regra do Associativo.** |
| Ferramentas de PDF | **Pasta guiada como caminho principal + ferramentas avulsas** disponíveis. |
| Cabeçalho para o CCA | **Dados pessoais, contato e endereço, renda, dados da venda.** |
| Parte educativa prioritária | **Alerta de qualidade:** aponta foto escura, cortada ou ilegível na hora e explica como refazer. |
| Telas | Serão desenhadas depois deste documento, com `/design`. O plano de construção vem depois das telas. |
| Lançamento | **Nada é publicado até o Associativo estar validado** (§5.2). |
| Pasta parcial reanexada | **Retoma tudo:** o PDF leva o mapa da pasta e o resumo digitado (§3). |
| Conferido | **Leitura segura já conta.** Só os duvidosos pedem confirmação; os não resolvidos viram pendência. |
| Tamanho do PDF final | **Até 10 MB**, sem sacrificar a legibilidade (§6). |

Motivo para não usar API gratuita: os termos do Gemini gratuito dizem que o conteúdo é usado para melhorar produtos, que revisores humanos podem ler e pedem para não enviar dados pessoais. O OCR.space gratuito tem limite de 1 MB e 3 páginas de PDF e também enviaria os documentos a terceiros.

## 3. Fluxo da pasta guiada

Ajuste das telas aprovadas: no celular o fluxo tem 5 passos (Tabela, Compradores, Documentos, Resumo, Baixar). "Ver o que é preciso" e "Anexar" são a mesma tela, e os dados da venda são preenchidos no Resumo.

1. **Configurar a venda:** modalidade (Associativo, Tabela Direta, Tabela Investidor, À vista), número de compradores (1 ou 2) e, para cada um, perfil de renda e estado civil. "Vai usar FGTS?" é perguntado por comprador e acrescenta os documentos do §5.3 só a quem usar.
2. **Ver o que é preciso:** o checklist aparece antes de qualquer anexo, agrupado em Documentos pessoais e Documentos financeiros, por comprador.
3. **Anexar:** um único lugar recebe vários arquivos de uma vez, de qualquer formato. Cada arquivo é processado em segundo plano, sem bloquear a tela, e passa por: conversão → análise de qualidade → leitura → sugestão de categoria e de comprador.
4. **Conferir:** o arquivo aparece no item do checklist sugerido, com indicação de quando a sugestão é incerta. O corretor pode mover, renomear a categoria, girar, remover páginas e dividir um PDF que tenha vários documentos juntos. Arquivo que não foi reconhecido vai para "A classificar".
5. **Resumo:** formulário com os dados lidos preenchidos e os demais em branco. O corretor confere e digita o que faltar. Cada campo lido mostra de qual documento veio.
6. **Baixar:** se houver pendência, aviso antes listando o que falta ou venceu, com "Baixar mesmo assim".

### Como o "não guardar" se resolve na prática

Os documentos costumam chegar aos poucos e a pasta não fica salva. Por isso:

- O navegador avisa antes de fechar ou recarregar a página com a pasta em andamento.
- O corretor pode baixar a pasta parcial a qualquer momento. O PDF leva dentro dele um mapa da pasta: configuração da venda, resumo digitado, qual página pertence a qual documento e o estado de cada item.
- Ao reanexar esse PDF, a pasta volta como estava, sem reler nem redigitar, e o corretor segue anexando. A página de resumo é refeita, não duplicada, e os rodapés não se acumulam.
- O PDF final enviado ao CCA não precisa carregar esse mapa. Quem construir deve removê-lo quando a pasta estiver completa ou justificar mantê-lo; o conteúdo do mapa nunca vai além do que já está visível na página de resumo e nos documentos.

## 4. Conferência automática

Tudo roda no navegador. A leitura acontece em camadas, da mais confiável para a menos:

1. **PDF com texto embutido** (holerite, extrato, IR, FGTS baixados): extrai o texto diretamente.
2. **Foto ou PDF escaneado:** OCR em português no próprio aparelho, em fila, um arquivo por vez. Arquivos de idioma e motor servidos pelo próprio portal, sem chamadas a serviços externos com conteúdo do cliente.
3. **Classificação por regras próprias:** palavras-chave e padrões por tipo de documento (ex.: "Carteira Nacional de Habilitação", "Contracheque", "Fundo de Garantia", "Declaração de Ajuste Anual"), com pontuação de confiança.
4. **Extração por padrões:** CPF (validando o dígito), datas, nome, valores e competência.

O comprador é sugerido comparando CPF ou nome lidos com o que já se sabe de cada comprador. Sem confiança, o corretor escolhe.

**Calibração:** sem amostras reais no início, a primeira versão é conservadora: na dúvida, marca "anexado com dúvida". Os limiares são ajustados no uso. Documentos reais de clientes nunca entram no repositório, nem em `tests/fixtures`, que é publicada no deploy.

**Alerta de qualidade** (a parte educativa escolhida): na hora em que o arquivo entra, medir nitidez, brilho e aproveitamento do OCR. Possível corte é indicado de forma simples, quando os campos esperados daquele tipo de documento não aparecem na leitura ou o conteúdo encosta na borda da foto, sempre como "pode estar cortado". Se ruim, mostrar o problema e como refazer, em linguagem simples, por exemplo: "Foto escura. Peça ao cliente para fotografar perto da janela, com o documento inteiro aparecendo". O alerta não impede usar o arquivo.

**Validade:** comparar a data lida com a data de hoje, seguindo o §5.4. Sem data legível, o item fica como "confirme a data" em vez de aprovado.

**Checklist honesto:** cada item fica em um dos estados: faltando, conferido, anexado com dúvida, vencido. "Conferido" significa leitura com alta confiança ou confirmação do corretor, e continua corrigível. A tela nunca chama isso de aprovado. Itens com dúvida não resolvida e "confirme a data" contam como **pendência** no aviso de download e no cabeçalho do PDF.

## 5. Regras de documentos

Devem ficar **em um único arquivo de configuração**, separado da interface, porque mudam e serão revisadas pelo time.

### 5.1 Base pessoal (todas as modalidades, por comprador)

- **Identificação:** RG, CPF, CNH, Carteira Profissional, Passaporte ou RNE. A CNH cobre identificação e CPF; RG sem CPF exige o CPF separado.
- **Estado civil:** certidão de nascimento ou casamento (com averbação de divórcio ou certidão de óbito, quando aplicável). Documentos emitidos no exterior precisam de tradução juramentada.
  - União estável: declarar como solteiro e anexar a certidão de união estável (CAIXA).
  - Regime diferente da comunhão parcial: pacto antenupcial (CAIXA).
- **Residência:** em nome do titular, emitido nos últimos 90 dias. Comprovante sem vínculo exige declaração simples do cliente atestando o endereço.
- **Associativo:** soma Carteira de Trabalho à base pessoal (lista do usuário).
- Estrangeiro: CPF válido é obrigatório.

### 5.2 Renda por modalidade e perfil

Em **todas** as modalidades, inclusive À vista, é obrigatório ao menos um tipo de comprovante de renda.

| Perfil | Tabela Direta | Tabela Investidor / À vista |
|---|---|---|
| Assalariado | 2 últimos holerites + CTPS, extrato bancário, IRPF ou extrato FGTS | Último contracheque e/ou 3 meses de extratos bancários |
| Servidor público | Último holerite | Último holerite |
| Empresário | Contrato Social + última alteração + 6 meses de extratos PF ou IR | Contrato Social + última alteração + IR ou 3 meses de extratos PF |
| Autônomo | IR + 6 meses de extratos PF (ou 6 meses de extrato para renda 100% informal) | IR ou 3 meses de extratos PF |
| Pessoa Jurídica | Contrato Social + última alteração + 6 meses de extratos PJ, IR ou Declaração do Simples | Contrato Social + última alteração + 3 meses de extratos PJ, IR ou Declaração do Simples |

**Associativo (lista do usuário):** 3 últimos holerites e/ou 6 meses de movimentação bancária, Extrato do FGTS, Imposto de Renda. O usuário indicou que a exigência muda se a renda é comprovada por holerite, IR ou pró-labore (quem tem empresa).

> **Bloqueia o lançamento:** por decisão do usuário, a ferramenta inteira só é publicada depois de confirmada a regra exata de Associativo por perfil. As fontes públicas da CAIXA consultadas não detalham esse nível. Proposta inicial para revisar: **Assalariado e Servidor (holerite)** = lista acima; **Empresário e PJ (pró-labore)** = Contrato Social + última alteração + 3 últimos pró-labores + IR; **Autônomo (IR)** = declaração completa com recibo; **Autônomo informal** = 6 meses de movimentação bancária.
>
> Falta confirmar também: se FGTS e IR são exigidos além de "3 holerites e/ou 6 meses", e se Carteira de Trabalho vale para quem não tem emprego formal.

O passo 1 usa a mesma lista de perfis em todas as modalidades (Assalariado, Servidor, Empresário, Autônomo, Pessoa Jurídica). O Associativo traduz cada perfil para o tipo de comprovação acima.

Leitura adotada para "2 últimos holerites + CTPS, extrato bancário, IRPF ou extrato FGTS": os 2 holerites são obrigatórios e mais **um** dos quatro. A validar com o time de Financiamento Direto.

### 5.3 Uso de FGTS (CAIXA)

Quando marcado: Carteira de Trabalho, extrato do FGTS e última declaração de IR com recibo de entrega.

### 5.4 Prazos

| Documento | Regra | Origem | Comportamento |
|---|---|---|---|
| Comprovante de residência | Até 90 dias | PPTX | Vencido se passar |
| Holerites | Os "últimos" em relação ao mês atual | PPTX | Alerta se a competência parecer antiga |
| Extratos | 3 ou 6 meses conforme a modalidade | PPTX | Alerta se o período não cobrir |
| Certidão de estado civil | Sites de terceiros citam 90 dias; a CAIXA e o PPTX não confirmam | Não confirmado | Só alerta "confirme se está atualizada" até o usuário validar |

### 5.5 Avisos gerais do PPTX para mostrar

- Sempre indicar a tabela ao enviar o FID (por isso a modalidade é obrigatória e vai no cabeçalho).
- Renda de brasileiro no exterior: original e traduzida, sem exigir tradução juramentada.

## 6. PDF final

**Página 1 — resumo para o CCA**

- Dados da venda: tabela (em destaque), empreendimento, unidade, corretor.
- Por comprador: nome, CPF, RG, nascimento, estado civil; telefone, e-mail, endereço; perfil de renda, empregador ou empresa, renda bruta, data de admissão.
- **Pendências**, quando houver: o que falta ou venceu.
- **Índice** com documento e página, para o CCA ir direto ao ponto.

**Páginas seguintes:** comprador 1 (Documentos pessoais, depois Financeiros), depois comprador 2, na ordem do checklist. Cada página traz um rodapé discreto com a identificação do documento e a numeração, sem cobrir conteúdo.

**Documentos compartilhados:** um arquivo pode atender aos dois compradores (certidão de casamento, comprovante de residência). Ele aparece uma única vez no PDF, no primeiro comprador, e o índice aponta a mesma página para os dois.

**Tamanho:** o PDF final deve ficar em até 10 MB. A tela mostra o tamanho durante a montagem e, ao baixar, comprime as imagens até caber. Se não for possível caber sem prejudicar a leitura, avisa o corretor em vez de degradar em silêncio.

O nome do arquivo não deve conter CPF.

## 7. Ferramentas avulsas

Juntar, dividir, comprimir e converter para PDF (imagens, Word, Excel, PowerPoint), usando as mesmas funções da pasta guiada e também sem enviar nada para fora. O arquivo gerado é baixado e descartado.

Conversões de Word, Excel e PowerPoint têm layout simplificado (decisão do usuário). A tela deve avisar isso e orientar a salvar como PDF no programa de origem quando o layout importar. Compressão é por recompressão de imagens das páginas, indicando o tamanho antes e depois.

## 8. Encaixe no portal

- Site estático atual: HTML, CSS e JS puro, sem build, deploy na Vercel. Sem backend novo.
- Nova página substituindo `em-breve-documentacao.html`; card da home deixa de ser "Em breve".
- Seguir `DESIGN.md`, `PRODUCT.md` e o padrão visual das ferramentas recentes (Match, Simulador de Financiamento).
- Uso típico inclui celular ao lado do cliente.
- Regras, classificação e validade como módulos puros, testados com `node --test` em `tests/`, como nas ferramentas atuais.

## 9. Privacidade

- Nenhum conteúdo de documento ou dado de cliente sai do navegador: sem backend, sem analytics com dados, sem API externa. A página declara uma Content-Security-Policy com `connect-src 'self'`, para o próprio navegador impedir qualquer envio.
- Bibliotecas carregadas não recebem conteúdo do cliente.
- Nada é gravado no navegador: sem `localStorage`, `IndexedDB` ou cache de documentos. A única forma de continuar depois é o PDF parcial que o corretor baixou.
- A tela diz isso ao corretor em linguagem simples: os documentos não saem do aparelho.

## 10. Deixado para quem construir

- Bibliotecas específicas de PDF, OCR e conversão, e se ficam em CDN ou no repositório.
- Limites de quantidade e tamanho de arquivos no celular e como degradar quando a memória apertar.
- Regras e pesos de classificação, limiares de qualidade.
- Ordem exata dos documentos dentro de cada grupo.

## 11. Decisões de quem escreveu (para o usuário conferir)

- Mesma lista de perfis em todas as modalidades, com o Associativo traduzindo para tipo de comprovação.
- FGTS perguntado por comprador.
- Documento compartilhado aparece uma vez no PDF, no primeiro comprador.
- Corte de foto detectado de forma simples, como "pode estar cortado".
- Primeira versão conservadora, marcando dúvida até calibrar com o uso.
- Validade da certidão de estado civil como alerta, não como vencimento.
- Leitura de "2 holerites + um dos quatro" na Tabela Direta.
- Proposta de Associativo por perfil em §5.2, a validar.
- Aviso ao fechar a página e pasta parcial reanexável.
- Índice na primeira página.
- Documentos do imóvel e do vendedor fora da pasta.
- Sem cálculo de crédito (40%, restrições, idade + prazo).
