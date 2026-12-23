# Documentação do Cliente: anexar por item e nova leitura

**Data:** 23/12/2026
**Status:** aprovado em 23/12/2026
**Complementa:** `2026-11-08-documentacao-cliente-design.md`, na branch `feat/documentacao-cliente`. O que não é citado aqui continua como lá.
**Branch de trabalho:** `feat/documentacao-cliente` (29 commits próprios, 136 atrás da `main`; a junção simulada em 23/12 não teve conflito)

## 1. Por que

O corretor novato precisa montar a pasta certa na primeira tentativa: sem documento faltando e num PDF organizado, que o correspondente bancário não devolva.

A ferramenta está quase toda construída, mas a leitura foi ruim nos testes do usuário em três pontos: foto de RG e CNH, PDF ou papel escaneado, e categoria ou dado errado.

Causas encontradas no código:

| Causa | Onde |
|---|---|
| Um único botão de anexar: tipo e comprador dependem só da leitura | `documentacao-ui.js`, `telaDocumentos` |
| A foto vai ao OCR sem endireitar nem tratar contraste (só aplica a orientação gravada no arquivo) | `documentacao-navegador.js`, `normalizarImagem` e `ocr` |
| Palavra-chave só vale se estiver idêntica; uma letra trocada anula | `documentacao-leitura.js`, `contar` |
| Só as 2 primeiras páginas de um PDF passam por OCR | `documentacao-arquivos.js`, `OCR_PAGINAS` |
| A nota de confiança do OCR é descartada | `documentacao-navegador.js`, `ocr` devolve só o texto |

## 2. Objetivos

1. Leitura ruim deixa de virar pasta errada.
2. Leitura melhor em foto e escaneado, comprovada com números.
3. Publicar a ferramenta.

**Fora de escopo:** mudar o PDF final, as ferramentas avulsas ou o limite de 2 compradores; guardar pastas; enviar ao correspondente; calcular crédito.

**Seria um fracasso se:**
- algum documento ou dado de cliente saísse do aparelho;
- houvesse custo por uso;
- um dado lido errado chegasse ao correspondente como se fosse certo;
- o celular do corretor travasse no atendimento;
- um documento real fosse parar no repositório ou no deploy.

## 3. Decisões do usuário (23/12/2026)

| Tema | Decisão |
|---|---|
| Anexar | Item por item como caminho principal; soltar vários de uma vez como atalho, com sugestão a confirmar |
| Leitor (OCR) | Medir Tesseract e PaddleOCR com 20 a 30 documentos reais e ficar com o melhor |
| Associativo | A regra proposta no §5.2 do desenho anterior está certa e deixa de bloquear a publicação |
| Ordem | Medir, atualizar a branch, anexar por item, nova leitura, teste no celular e publicação |

## 4. Abordagens consideradas

| Abordagem | A favor | Contra |
|---|---|---|
| A. Só melhorar o uso do Tesseract | Entrega mais rápida, nada sai do aparelho | Pode seguir fraco em RG e CNH |
| **B. Medir os dois e ficar com o melhor (escolhida)** | Decisão com números, grátis, nada sai do aparelho | Uma etapa a mais; o PaddleOCR pode pesar no celular |
| C. Google Cloud Vision | Pode ler melhor fotos difíceis | Documentos vão ao Google, exige servidor, cobrança e avaliação de LGPD |

O Gemini gratuito ficou fora: os termos proíbem enviar dados pessoais.

## 5. Etapa 1: medição (descartável)

Uma página local, fora do repositório, que passa os mesmos arquivos por quatro combinações: Tesseract e PaddleOCR, cada um com e sem tratamento da imagem. No PaddleOCR, usar o SDK oficial `@paddleocr/paddleocr-js` com o reconhecedor `latin_PP-OCRv5_mobile_rec`, que cobre português. Se não houver esse modelo pronto no formato do SDK, convertê-lo faz parte do teste.

**Amostra:** o usuário separa 20 a 30 arquivos numa pasta fora do projeto, com prioridade para foto de RG e CNH (cerca de 10), holerite, extrato, comprovante de residência, certidão e IR escaneados. Ao lado, um gabarito local com tipo, CPF, nome e, quando houver, mês ou data de emissão.

**Privacidade da medição:** modelos e bibliotecas são baixados antes; durante a leitura, a página só acessa o próprio computador. O resultado guarda apenas contagens e tempos, sem nome, CPF, imagem ou texto lido. Quem constrói não abre os documentos nem o gabarito, para o conteúdo não entrar na conversa com a IA; a página faz a comparação e mostra só os totais.

**Mede:** acerto de tipo, CPF e nome; dado errado aceito como certo; tempo por página; tamanho do download. O tempo no celular é medido com um documento fictício.

**Critério de escolha:** o PaddleOCR entra se acertar pelo menos 10 pontos percentuais a mais em CPF e nome nas fotos de RG e CNH, sem piorar os escaneados, levar até 15 s por página no celular do usuário e baixar até 30 MB. Caso contrário, fica o Tesseract. Só um leitor vai para a ferramenta. Com 20 a 30 arquivos, a medição indica uma direção, não uma taxa exata.

Se o melhor dos dois acertar o tipo em menos de 60% das fotos, a etapa 4 para e o resultado volta ao usuário. As etapas 2 e 3 seguem, pois não dependem do leitor.

## 6. Etapa 2: atualizar a branch

Trazer a `main` para `feat/documentacao-cliente` e alinhar a tela ao visual atual do portal (Liquid Glass, modo claro e escuro). Todos os testes da `main` e da ferramenta precisam passar.

## 7. Etapa 3: anexar por item

```
Documentos pessoais                         1 de 4
 RG ou CNH            RG e CPF, CNH...   [Anexar]
 Certidão de nasc.    Atualizada         [Anexar]
 Residência           Conta de luz       conferido
Documentos financeiros                      0 de 3
 3 últimos holerites  1 de 3             [Anexar mais]

Recebeu tudo junto?   [Soltar vários arquivos]
```

**Pelo item**
- Tocar em "Anexar" abre câmera, galeria ou arquivos, e aceita mais de um arquivo.
- O item define o comprador e o lugar na pasta. A leitura nunca tira o documento dali sozinha.
- Quando o item aceita um só tipo, o tipo fica definido. Quando aceita vários (identificação, comprovante de renda), a leitura segura define; sem ela, a tela pergunta "Que documento é este?" com os tipos do item.
- Se a leitura segura indicar outro tipo, aparece um aviso com duas saídas: "Isto parece um CPF, não um RG", **Manter aqui** ou **Mover**.
- O item continua exigindo o conteúdo certo: RG sem CPF, holerite sem mês, residência sem data e nome diferente seguem como dúvida ou pendência.
- Anexar pelo item equivale a confirmar o **tipo e o comprador**, não o conteúdo. A tela deixa de pedir "confira e confirme" só porque a leitura foi fraca, mas não marca o documento como todo confirmado: o campo `confirmado` atual libera também mês e período, então os dois casos precisam ficar separados.
- Mês do holerite, período do extrato ou data que não foram lidos são perguntados ali mesmo, num campo curto. Sem resposta, viram pendência.
- Documento pedido em dois itens do mesmo comprador (CTPS, extrato do FGTS e IR no item do FGTS e em outro) é anexado uma vez, conta nos dois e aparece uma vez no PDF.
- Itens incompletos mantêm "Anexar mais". Tocar no restante da linha abre a conferência.
- PDF que é uma pasta salva continua oferecendo a retomada, por qualquer caminho.

**Soltando vários**
- Cada arquivo recebe uma sugestão de item e comprador. Uma lista única mostra as sugestões, com **Confirmar todas** para as de leitura segura e escolha manual para as demais.
- Arquivo não confirmado aparece como dúvida e conta como pendência no aviso de download e no PDF. Isto substitui, só neste atalho, a decisão de novembro de que "leitura segura já conta".

O tipo e o lugar definidos pelo corretor são preservados na pasta parcial. Pastas baixadas em versão anterior, se existirem, continuam abrindo.

## 8. Etapa 4: nova leitura

1. **Tratar a imagem só para a leitura:** corrigir rotação de 90/180/270 graus e pequena inclinação, e equilibrar contraste. A imagem que vai para o PDF não muda. Se a página foi lida girada com segurança, oferecer "Girar no PDF".
2. **Leitor vencedor** da etapa 1, servido pelo próprio portal, carregado só quando houver imagem para ler.
3. **Tolerar erro de letra** nas palavras-chave longas e confusões comuns (0/O, 1/I, 5/S). Siglas curtas, como CNH e RNE, continuam exatas.
4. **Ler mais páginas:** até 6 páginas escaneadas por arquivo, parando antes quando tipo e campos esperados já foram encontrados. Extratos e holerites não param antes, porque cada página pode trazer outro mês. Se sobrarem páginas sem leitura, a tela diz.
5. **Usar a confiança do leitor** por linha.

**Quando um dado é preenchido**

| Dado | Regra |
|---|---|
| CPF | Só se o dígito verificador bater |
| Nome e endereço | Só com leitura segura; senão, em branco para digitar |
| Datas e meses | Só se a data existir, fizer sentido para o documento e a leitura for segura |
| Valores | Só com leitura segura e ao lado do rótulo esperado |

Campo vazio é melhor que dado errado. Todo campo lido continua mostrando de qual documento veio e pode ser corrigido.

O limite de "leitura segura" sai da medição: o menor valor em que nenhum dado errado da amostra foi aceito.

Falha, demora ou falta de memória no leitor nunca impede anexar: o documento entra no item e a conferência fica com o corretor.

## 9. Etapa 5: teste e publicação

O usuário monta uma pasta real no próprio celular, dos dois jeitos, baixa uma parcial, continua depois e gera o PDF final. Não verificado até hoje: uso em iPhone real, inclusive "Continuar uma pasta baixada".

Com o ok dele: retirar o aviso "Regra do Associativo em validação" e os textos "Proposta a validar", trocar o card "Em breve" da home e publicar conforme o `WORKFLOW.md`.

## 10. Pronto quando

- Anexar pelo item coloca o documento no lugar e comprador certos mesmo sem nenhuma leitura.
- Na amostra, a nova leitura acerta mais que a atual em fotos e escaneados e não aceita nenhum CPF, nome ou data errados.
- Nenhuma requisição sai do portal com conteúdo de cliente, e a política de segurança da página continua com `connect-src 'self'`.
- A tela segue utilizável no celular durante a leitura.
- Os testes automáticos cobrem anexar por item, divergência de tipo, confirmação em lote, erro de letra, preenchimento seguro e retomada.

## 11. Em aberto, sem bloquear

- Tabela Direta: confirmar com o Financiamento Direto se são 2 holerites mais **um** entre CTPS, extrato, IR ou FGTS. Mantém-se essa leitura até lá.
- Prazo da certidão de estado civil: continua como alerta.

## 12. Decisões de quem escreveu, para conferir

- Critérios numéricos da medição (10 pontos, 15 s, 30 MB, 60%).
- Limite de 6 páginas lidas por arquivo.
- Documento pedido também no FGTS é anexado uma única vez.
- Arquivos soltos em lote só contam depois de confirmados.
- Nome, endereço, data e valor com leitura fraca ficam em branco.
- Quem constrói não abre os documentos reais.

## 13. Deixado para quem constrói

Algoritmos de tratamento da imagem, forma de empacotar o leitor sem etapa de build, distância aceita entre letras, textos finais e detalhes visuais dentro do `DESIGN.md`.
