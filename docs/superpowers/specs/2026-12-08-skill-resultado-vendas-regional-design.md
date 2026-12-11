# Skill "resultado-vendas-regional": desenho

## Para quê

Montar, em outra pasta e outra conversa, o "Resultado do mês" de outra regional, começando por SP Capital: igual ao nosso, com dados, relatórios, planilha, senha e Vercel separados. Mexer nos relatórios deles nunca pode afetar o nosso projeto.

## Caminhos considerados

1. **Copiar o nosso código atual na hora de criar o projeto (escolhido por você).** Eles começam com a versão mais nova. Depende de o nosso projeto estar no computador.
2. Cópia congelada dentro da skill: funciona em qualquer máquina, mas envelhece.
3. Código único para as duas regionais: um erro nosso afetaria os dois painéis.

## Decisões

- Atualização do Salesforce com um **usuário de SP Capital**.
- Relatórios criados **pelo Claude no seu Chrome**, como cópias ("Salvar como") numa pasta separada, compartilhada com o usuário deles. Os nossos não são editados.
- Primeira versão **igual ao nosso painel**, inclusive gráfico do ano, marcações e botão de atualizar.

## O que a skill contém

Fica em `~/.claude/skills/resultado-vendas-regional/`, disponível em qualquer pasta.

| Parte | Conteúdo |
|---|---|
| Passo a passo | Ordem: respostas do gerente, relatórios, cópia do código, ajustes, planilha e Apps Script, GitHub e Vercel, conferência com um mês fechado |
| Salesforce | Login, o que o usuário precisa ter, colunas e filtros exatos dos 3 relatórios lidos hoje, consulta das cotações, limites (2.000 linhas, 500 execuções/hora da empresa) |
| Regras do painel | As regras de contagem, para o gerente de lá confirmar |
| Ajustes por regional | Cada ponto do código que cita o Interior: IDs, planilha, filtros das consultas, nomes de equipe, cidades, títulos, endereço do Apps Script |
| Armadilhas | O que já nos custou tempo (acentos ao colar no Apps Script, limite de relatórios, data do D4Sign, gravação de abas grandes, testar sem expor senha) |
| Script de cópia | Copia só os arquivos do Resultado do mês; nunca `.env`, dados de clientes ou o resto do portal |
| Script de verificação | Reprova o projeto novo se sobrar ID, planilha, endereço ou nome do Interior |
| Perguntas ao gerente | A lista já entregue, em versão reutilizável |

## O que já sabemos sobre SP Capital (08/12/2026)

- No Salesforce é `SP CAPITAL`. Cerca de 18 mil vendas no histórico (nós: 11 mil), 3.500 confirmadas no ano (nós: 1.200).
- Equipes "DIRECIONAL VENDAS SPC", "RIVA VENDAS SPC", "SPC - CANAL IMOB PJ" e "DDS SPC".
- Quase tudo na cidade de São Paulo.

## Fica em aberto para o gerente de lá

- Onde entram as equipes DDS. Até responderem, aparecem só em "Todas".
- Filtro por zona no lugar de cidade. Sem a lista de zonas, o filtro de cidade sai.
- Confirmação das regras de contagem.

## Minhas escolhas

- A skill serve para qualquer regional, com SP Capital como primeiro exemplo.
- Código no GitHub em repositório **privado** (o nosso é público).
- O login por senha que usamos será aposentado pela Salesforce em 2027; a skill avisa, sem resolver agora.

## Como sei que está pronta

Faço um ensaio numa pasta temporária: copio o código, confiro que os testes copiados passam e que a verificação acusa os restos do Interior. O nosso projeto não muda.

## Fora do escopo

Criar o projeto deles, os relatórios, a planilha ou o site. Isso é a próxima conversa.
