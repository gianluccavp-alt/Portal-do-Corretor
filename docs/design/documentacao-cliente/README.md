# Documentação do Cliente — referência visual

Telas aprovadas em 08/11/2026: ferramenta "Documentação do Cliente" (celular, desktop e primeira página do PDF) e
a vitrine de ferramentas. Segue o Padrão visual 2.0 do Match de Unidades (`docs/design/match-unidades-nova-ux/README.md`).

Canvas original (editável, privado): https://claude.ai/artifact/JAdPaLHFLhftKGhXdQbv77
Spec: `docs/superpowers/specs/2026-11-08-documentacao-cliente-design.md`
Plano: `docs/superpowers/plans/2026-11-08-documentacao-cliente.md`

Todos os dados das telas são fictícios.

## Pastas

| Pasta | O que tem |
|---|---|
| `fonte/` | Código-fonte do canvas (`.dc.html`, `canvas.json` e `doc.css`). Só renderiza dentro do editor de Design (as imagens apontam para `/_blob/...`); guardado para consultar medidas, cores, CSS e animações. |

## Telas (arquivos em `fonte/`)

| Arquivo | Tela |
|---|---|
| `Main` | Protótipo clicável do celular. |
| `M1-Abertura` | Celular · abertura. |
| `M2-Tabela` | Celular · tabela. |
| `M3-Compradores` | Celular · compradores. |
| `M4-Documentos` | Celular · documentos. |
| `M5-Conferindo` | Celular · conferindo os arquivos. |
| `M6-Conferir` | Celular · conferência do resultado. |
| `M7-Resumo` | Celular · resumo. |
| `M8-Baixar` | Celular · baixar. |
| `Desktop-Inicio` | Desktop · início. |
| `Desktop-Configurar` | Desktop · configurar. |
| `Desktop-Pasta` | Desktop · pasta do cliente. |
| `Desktop-Conferir` | Desktop · conferir. |
| `Desktop-Resumo` | Desktop · resumo. |
| `Desktop-Baixar` | Desktop · baixar. |
| `Desktop-Ferramentas` | Desktop · vitrine de ferramentas. |
| `PDF-Resumo` | Primeira página do PDF de resumo. |
| `Icones` | Os 16 ícones novos (fonte dos SVGs em `assets/img/icones-3d/`). |
| `doc.css` | Folha de estilo compartilhada do canvas. |

M1 a M8 são o protótipo `Main` congelado em cada etapa.

## Ícones novos

`pasta`, `identidade`, `alianca`, `holerite`, `extrato`, `imposto`, `contrato`, `anexar`, `juntar`, `dividir`,
`comprimir`, `converter`, `camera`, `lupa`, `alerta` e `cadeado` (`.svg`), mesma regra de construção dos
anteriores: luz de cima à esquerda, extrusão de 3px na cor escura, sombra de contato elíptica.

## Como foi verificado

Verificação completa em 08/11/2026, com arquivos sintéticos e dados fictícios (nada de documento real).

- **Regras:** as 4 modalidades x 5 perfis, mais 2 compradores com FGTS em um só, conferidos contra a spec §5.2 e §5.3. Todos os títulos batem.
- **Carga no celular (390 px):** 20 fotos de 4000 px leram em ~38 s, com a tela respondendo (maior pausa medida: 83 ms). PDF final de 1,9 MB.
- **Limite de 10 MB:** pasta de 17 MB estimados comprimiu para 6,7 MB e baixou; pasta que não cabe mostra "O PDF não coube em 10 MB" e ainda baixa por "Baixar mesmo assim".
- **PDF final:** aberto e renderizado. Resumo na página 1, índice com os números de página certos, um rodapé por página, página paisagem e página girada preservadas, documento compartilhado uma vez só.
- **Formatos:** PDF com senha (senha errada e depois certa), docx, xlsx, pptx, PDF só de gráficos, PDF escaneado de 4 páginas recomprimido e HEIC recusado com a mensagem própria.
- **Privacidade:** só a própria origem e Google Fonts, nenhum POST; sem `localStorage`, `sessionStorage`, IndexedDB, Cache API nem service worker criados pela ferramenta.
- **Layout:** 390 px e 1280 px em todas as telas, sem rolagem horizontal e com alvos de toque de pelo menos 44 px no celular. `financiamento.css` junto de `documentacao.css` não altera nenhum estilo calculado da ferramenta; o `miniPopup` (senha e substituir pasta) aparece estilizado.
- **Pasta parcial:** baixar, reanexar pelo "Continuar uma pasta baixada" e pela tela de documentos restaura configuração, dados e documentos. `beforeunload` dispara com trabalho não baixado e não dispara logo após baixar.
- **Voltar:** percorrido em todas as telas, no celular e no desktop, inclusive troca de layout no meio do fluxo.

Fica para o teste com documentos reais, feito pelo usuário no próprio aparelho: os limiares de qualidade (brilho, escuridão, nitidez) e de leitura em `documentacao-arquivos.js` e `documentacao-leitura.js`.
