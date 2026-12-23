# Resultado do mês: regional comercial inteira (SPC, SPI e RJ)

Data: 11/12/2026

## Para quê

Hoje o `/resultado-mes` mostra só o SP Interior. O painel passa a mostrar a regional comercial inteira: SP Capital, SP Interior e Rio de Janeiro. Quem abre a página escolhe no topo que pedaço quer ver.

## Decisões do usuário

- **Um painel só, com a mesma senha.** Todo mundo que entra vê as três regionais. O painel separado de SP Capital (skill `resultado-vendas-regional`, combinada em 08/12) deixa de ser necessário.
- **Filtro novo "Regional comercial" no topo**, com seis opções: SPC Direcional, SPC Riva, SPI Direcional, SPI Riva, RJ Direcional e RJ Riva.
- **Ao abrir, a página mostra a regional inteira.** O filtro funciona como os outros: vazio soma tudo, e dá para marcar várias opções.
- **Seletor de cidade com títulos por regional** (SP Capital, SP Interior, Rio de Janeiro).
- **Dados por consulta direta (SOQL)**, no lugar dos relatórios do Salesforce.

## O que não faz parte

- Senha ou acesso diferente por regional.
- Metas por regional.
- Mudar ou apagar os relatórios "VENDAS SPI XIMENES", "VENDAS SPI 2.0 XIMENES" e "D4Sign SPI" no Salesforce. Eles continuam lá; o painel só deixa de lê-los.

## Seria um fracasso se

- Os números do SP Interior mudarem sem explicação. Antes de publicar, o SPI do novo painel precisa bater com o painel de hoje, mês a mês. As únicas diferenças aceitas são as que estão listadas na seção "Diferenças esperadas no SPI".
- A carga gastar a cota de 500 relatórios por hora da empresa.

## O que o Salesforce mostrou (11/12/2026)

- **Marca.** Vem de `Empreendimento__r.UnidadeDeNegocio__c` (Riva ou Direcional). O campo da oportunidade, `Unidade_De_Neg_cio__c`, está vazio em cerca de 13,5 mil vendas desde 2025. Quando está preenchido, bate com o do empreendimento em todos os casos menos um. O "Unidade de negócio - Cliente" (`UnidadeNegocio__c`) é outra coisa e não deve ser usado.
- **Regional.** Vem de `Empreendimento__r.Regional_Comercial__c`, com os valores `SP CAPITAL`, `SP INTERIOR` e `RJ`. Os relatórios filtram também o estado (`Opportunity.Regional__c = SP`). Esse filtro passa a ser `SP` para SPC e SPI e `RJ` para o Rio. Desde 2025, as vendas fora dessa combinação somam menos de 10.
- **Cidade.** Vem de `Empreendimento__r.CidadeObra__c`, gravada ora em maiúsculas, ora não. Desde 2025 aparecem:
  - SP Capital: São Paulo, Poá, Cotia, São Bernardo do Campo.
  - SP Interior: as cidades de hoje.
  - Rio de Janeiro: Rio de Janeiro, Duque de Caxias, Nova Iguaçu, São Gonçalo, Macaé.
- **Equipes.** Seguem o padrão do Interior: "DIRECIONAL VENDAS SPC/RJ – EQUIPE …", "RIVA VENDAS SPC/RJ – EQUIPE …", "DDS SPC – EQUIPE …", "SPC - CANAL IMOB PJ - …", "RJ - CANAL IMOB PJ - …" e "RJGC - CANAL IMOB …".
- **Volume.** Vendas desde 2025: cerca de 5 mil no SPI, 15 mil em SPC e 10 mil no RJ. O histórico fica umas 4 a 5 vezes maior que o de hoje.
- **Filtros atuais dos relatórios de vendas.** São iguais nos dois relatórios, salvo onde indicado:
  1. A fase não é nenhuma destas: Aguardando aprovação comercial, Aguardando atendimento Corretor, Em atendimento, Visita Agendada, Visita Realizada, Em elaboração, Em Análise de Crédito, Análise de Crédito Realizada, Proposta, Proposta Reprovada, Cancelado, Fechado e perdido, Distratado ou Em cessão. O relatório 2.0 não exclui "Proposta Reprovada".
  2. Regional (UF) = SP.
  3. O nome da oportunidade não contém "taxa" nem "COMAP".
  4. A imobiliária não é "--".
  5. O status do contrato não é Cancelado.
  6. Venda comercial ou venda facilitada marcada.
  7. Regional Comercial do empreendimento = SP INTERIOR.

  O relatório 2.0 ainda tem o filtro de data "Data Confirmação 2.0 neste ano fiscal". As duas colunas calculadas ("Boleto/PIX Pago" e "Cartão Pago") valem "Sim" quando o total recebido da cotação da OP (`Cotacao__r.TotalRecebidoBoleto__c` e `Cotacao__r.Total_Recebido_Cartao__c`) é pelo menos 1.
- **D4Sign.** O relatório filtra o envio pelo nome da cotação, usando uma lista fixa de 27 empreendimentos do SPI, e por template "PCV".

## Caminhos considerados

1. **Ampliar os relatórios.** Criar cópias sem o filtro do Interior. As regras continuam no Salesforce, mas cada carga gastaria cerca de 70 execuções de relatório. Pelo gatilho de 30 minutos são umas 140 por hora, de um limite de 500 para a empresa toda, e o botão de atualizar pode estourar a cota.
2. **Consulta direta (SOQL), como as cotações já fazem. Escolhido.** Não gasta a cota de relatórios e não tem o limite de 2.000 linhas. Os filtros passam para o código. Custo: se o comercial mudar uma regra no relatório, o painel não acompanha sozinho.
3. **Misto.** Relatório para o mês e consulta para o histórico. Seriam duas fontes para manter iguais.

## Como fica

### Carga (Apps Script `docs/apps-script-vendas-salesforce.gs`)

- **Consultas no lugar dos relatórios.** As três puxadas por relatório viram consultas SOQL, no mesmo molde de `puxarCotacoes_`, `consultar_` e da conferência da contagem.
  - **Vendas (histórico):** uma linha por oportunidade, com os filtros 1 a 6 acima. O filtro 7 vira `Empreendimento__r.Regional_Comercial__c IN ('SP INTERIOR','SP CAPITAL')` com UF SP, OU `= 'RJ'` com UF RJ. O filtro 5 vira `Contract.Status != 'Cancelado'`, com contrato vazio permitido, como no relatório.
  - **Vendas 2.0:** a mesma consulta, sem excluir "Proposta Reprovada" e com Data Confirmação 2.0 no ano corrente.
  - **Envios D4Sign:** os envios com template PCV cuja oportunidade é de empreendimento das três regionais, no lugar da lista fixa de nomes. O objeto e os campos estão no relatório "D4Sign SPI" (Documento_Enviado__c → Envio_D4Sign__c); o builder confirma os nomes de API pelo describe. O ajuste de data e hora que existe hoje continua.
  - **Cotações:** o filtro `RegionalComercial__c = 'SP INTERIOR'` passa a cobrir as três regionais.
- **Mesmos cabeçalhos, três colunas a mais.** Cada aba mantém os cabeçalhos que a página já lê, inclusive "Boleto/PIX Pago" e "Cartão Pago", calculados pela regra de "pelo menos 1". Entram três colunas novas: **Regional comercial**, **Unidade de Negócio** (do empreendimento) e **Cidade** (do empreendimento).
- **Abas novas.** São "VENDAS REGIONAL", "VENDAS REGIONAL 2.0", "Envios D4Sign" e "Cotações" (hoje "Cotações SPI"). O `ResultadoMes.gs` passa a ler essas abas. As abas antigas da planilha ficam como estão e deixam de ser atualizadas (minha escolha: apagar depois que o painel novo estiver validado).
- **Conferência antes de gravar.** Continua igual: tudo é puxado antes de gravar qualquer aba, e se a contagem não fechar, a planilha fica como estava.

### Regras (`assets/resultado-mes.js`)

- **Regional comercial de cada venda.** SPC, SPI ou RJ, junto com Direcional ou Riva, lidos das colunas novas. Rótulos: "SPC Direcional", "SPC Riva" e assim por diante.
- **Cidade.** Vem da coluna do cadastro, escrita com as palavras em maiúscula (Title Case), com uma tabela pequena de exceções: as decisões do comercial (BNDU V = Ribeirão Preto, Reserva Antonieta = Campinas) e acentos que faltarem. O mapa fixo atual vira só essa tabela de exceções (minha escolha). Empreendimento sem cidade cai em "Outras".
- **Canal.** A regra vale para as três regionais:
  - **House:** nome com "VENDAS SPI/SPC/RJ" (Direcional ou Riva) ou "DDS SPI/SPC/RJ".
  - **Canal Imob:** nome com "CANAL IMOB", o que inclui "RJGC - CANAL IMOB …".
  - **Resto:** só aparece em "Todas".
- **Filtro.** Mais um campo no filtro geral (`g.regionais`), que se combina com empreendimento, cidade e imobiliária. O gráfico do ano e os rankings seguem o filtro, como já seguem os outros.

### Tela (`resultado-mes.html` e `assets/resultado-mes-app.js`)

- **Filtro "Regional comercial"** com múltipla escolha, no mesmo componente dos outros (`assets/seletor.js`). Ordem das opções: SPC Direcional, SPC Riva, SPI Direcional, SPI Riva, RJ Direcional, RJ Riva. Vazio mostra "Todas as regionais".
- **Barra de filtros com quatro campos.** No desktop ficam lado a lado. No celular, eles quebram como os três de hoje já quebram (o builder confere em 375 px).
- **Cidade com títulos.** Os títulos são SP Capital, SP Interior e Rio de Janeiro, com as cidades em ordem alfabética embaixo de cada um. Os títulos não são clicáveis. "Outras" fica no fim.
- **Filtros se restringem uns aos outros (minha escolha).** Com regionais marcadas, os seletores de cidade e de empreendimento mostram só o que pertence a elas. Uma cidade ou empreendimento já marcado que sair da lista é desmarcado.
- **Textos.** "Relatório de vendas · SPI" passa a "Relatório de vendas · Regional SP e RJ", e "Grupo Direcional · SPI" muda no mesmo tom. O título da aba passa a "Resultado do mês · Vendas". O aviso "a aba Cotações SPI ainda não tem dados" passa a citar "Cotações" (minha escolha nos textos).
- **Nomes das equipes.** `limparImob` encurta também os nomes de SPC e RJ. Por exemplo, "RIVA VENDAS SPC – EQUIPE X" vira "Riva Vendas SPC · X", e as siglas SPC, RJ e RJGC continuam em maiúsculas.

### Diferenças esperadas no SPI

- Nenhuma mudança de regra. Distratadas continuam contando (decisão de 11/12): a consulta **não** traz a coluna "Oportunidade: Status Contrato", para a página não excluí-las.
- Uma venda do SPI com UF diferente de SP, que hoje fica fora, continua fora.

## Decidido no fim

- **Distratadas continuam contando, como hoje.** A consulta direta não grava a coluna "Oportunidade: Status Contrato" nas abas de vendas. O filtro de contrato Cancelado continua igual ao dos relatórios.

## Para quem for construir

- **Testes.** Use os de `tests/resultado-mes*.test.js` e acrescente: a regional e a marca de cada venda, o filtro de regionais (vazio = tudo, várias marcadas = soma), a cidade padronizada e o canal de SPC e RJ. Para o `.gs`, siga o molde de `tests/resultado-mes-cotacoes-gs.test.js`.
- **Conferência.** Compare o SPI com o painel atual em três meses fechados antes de publicar.
- **Dados locais.** Regere `dados-locais/resultado-mes.json` e atualize `scripts/salesforce-relatorios.mjs` para as consultas, para que o `?demo` continue funcionando.
- **Publicação.** Colar os `.gs` no Apps Script e publicar uma nova versão do App da Web na mesma URL, seguindo a memória "salesforce-api". Nunca rodar `configurarSenhaResultado`.
- **Skill.** A `resultado-vendas-regional` fica obsoleta. Anote isso na skill, mas não a apague.
