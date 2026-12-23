# Documentação do Cliente: correções antes da separação automática

**Origem:** rodada de testes de 23/12/2026 em produção, no computador, só com documentos fictícios.
**Ordem:** estas correções entram antes da separação automática, porque ela vai usar a mesma leitura, a mesma distribuição por comprador e os mesmos avisos.
**Regras:** teste que falha antes de cada correção, suíte inteira no fim, nenhum dado real no repositório, nada sai do aparelho.

## Graves

- [ ] **1. Documento de outra pessoa passa como "Conferido".** CNH e holerites de um segundo nome, anexados no item do cliente, contam como prontos. Só o comprovante de residência compara nomes (`documentacao-pasta.js`, `avaliar`, regra 11).
  Esperado: identificação, holerite, pró-labore, extrato, IR, FGTS e CTPS com nome lido diferente do comprador viram "Confirme": "Este documento está no nome de outra pessoa." Confirmar o documento resolve. CPF igual vale mais que nome diferente.
- [ ] **2. Com dois compradores, a ferramenta não reparte o que já sabe.** Soltando tudo junto, cada arquivo pede "de quem é". Depois de dizer de quem é cada CNH, os holerites e as contas com o nome lido continuam sem dono (`aplicarLeitura` só procura o dono na hora da leitura).
  Esperado: ao definir o dono de uma identificação, as sugestões sem dono são reavaliadas por CPF e nome. Sem dono definido, dois documentos de identificação com nomes diferentes já propõem comprador 1 e comprador 2, para o corretor confirmar.
- [ ] **3. CPF errado na CNH.** `acharCpf` pega o primeiro número de 11 dígitos que passa na conta, e o número de registro da CNH pode passar.
  Esperado: preferir o número com o rótulo CPF, depois o pontuado, e só então o solto. Nunca o que vem após "REGISTRO".

## Médios

- [ ] **4. Aviso continua depois de remover o arquivo.** "Este PDF tem vários documentos juntos" fica na tela, e "Separar agora" não faz nada (`App.avisos` não guarda o documento).
  Esperado: o aviso sai junto com o documento.
- [ ] **5. Arquivo repetido não é avisado.** O mesmo arquivo entra duas vezes no PDF.
  Esperado: comparar o conteúdo e avisar "Este arquivo já está na pasta", com opção de manter. A separação automática precisa da mesma checagem.
- [ ] **6. Renda bruta vem do holerite mais antigo.** No resumo vale a primeira leitura (`preencherDados`).
  Esperado: usar o holerite de competência mais recente; o que foi digitado à mão nunca muda.

## Leves

- [ ] **7. Nome da empresa perde a palavra "EMPRESA"** quando ela faz parte do nome ("EMPRESA FICTICIA LTDA" vira "FICTICIA LTDA").
- [ ] **8. PDF danificado diz "Tipo de arquivo não aceito. Envie PDF".** Quando o nome termina em .pdf, dizer que o arquivo está com defeito e pedir outro.
- [ ] **9. Dividir, Comprimir e Converter ignoram sem avisar** os arquivos além do primeiro quando se soltam vários.
- [ ] **10. Índice do PDF repete "2 últimos holerites"** em cada linha. Mostrar o mês: "Holerite de 10/2026".

## O que passou

Associativo (assalariado, autônomo, empresário), Direta (servidor, autônomo, PJ, assalariado com dois compradores), Investidor (assalariado, autônomo) e À vista (empresário); foto de RG reta e deitada; PDF escaneado; Word; Excel; arquivo vazio; retomada da pasta pelo PDF baixado; Juntar, Dividir, Comprimir e Converter; sem erro no console.

Não testado: celular, PDF com senha, HEIC, PowerPoint, União estável e Viúvo, FGTS marcado como "Sim".

## Depois

1. Desenhar a separação automática (onde entra: montagem da pasta, Dividir ou ambos).
2. Onboarding curto para corretor novato, pedido em 23/12/2026, quando o fluxo estiver definitivo.
