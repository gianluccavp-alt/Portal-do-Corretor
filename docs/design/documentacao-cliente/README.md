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
