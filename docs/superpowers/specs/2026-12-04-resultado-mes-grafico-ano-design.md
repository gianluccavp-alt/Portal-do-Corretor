# Resultado do mês: gráfico do ano por mês (colunas empilhadas)

Data: 04/12/2026 · Telas aprovadas: https://claude.ai/artifact/LybXV9Eg9TkgeJittnVTJs

## Por que

O comercial quer ver, no ano, quanto do resultado veio por venda facilitada e o que
aconteceu com elas: quanto já virou contrato comunicado, quanto ainda falta comunicar
e quanto caiu. Hoje a página só mostra o período filtrado e não sabe quais
facilitadas foram canceladas.

## O que é

Um card novo em `/resultado-mes`, logo antes do card "Comerciais × facilitadas"
(depois dos três cards de VGV). Gráfico de colunas empilhadas, uma coluna por mês,
de janeiro a dezembro do **ano do período filtrado** (mês, trimestre, ano ou vários
meses: vale o ano do primeiro mês do período). A altura é o **VGV**; a quantidade
de unidades aparece no detalhe.

### Fonte das cotações (atualizado em 04/12/2026)

A aba "Cotações SPI" vem de consulta direta (SOQL) das cotações com os campos da
OP, não mais do relatório. Os relatórios de vendas excluem as fases onde as OPs
canceladas ficam (Proposta, Fechado e perdido), então o Web App devolve essas
vendas em `cotacoes.canceladas`, com as mesmas exclusões dos relatórios (regional
SP, sem taxa/COMAP, com imobiliária).

### As quatro partes (cada OP cai em uma só)

Universo: as vendas que a página já monta (`cruzar` → sem distrato), mais as
facilitadas canceladas (abaixo). RTC fica fora, como no resto dos números. OP com
contrato distratado fica fora mesmo que tenha cotação cancelada (decisão do Claude:
o distrato já a tira da conta).

| Parte | Regra | Cor |
|---|---|---|
| Comerciais | `tipo === 'comercial'` e **não** convertida: toda comercial que a página já conta (fases `FASES_CONTAM`), comunicada ou não | vermelho `#E4032B` |
| Facilitadas convertidas | "Venda facilitada" marcado **e** fase comunicada (Contrato comunicado, Contrato com pendência comercial, Enviado para Aprovação, Repassado, Fechado e ganho ou Em cessão), com ou sem o check comercial | rosa `#F59AAA` |
| Facilitadas a comunicar | "Venda facilitada" marcado, fase em `FASES_CONTAM` mas não comunicada, e não cancelada; com ou sem Data Confirmação 2.0 | cinza `#9AA1A5` |
| Facilitadas canceladas | Nenhuma cotação com status Aprovada, pelo menos uma Cancelada, e "Venda facilitada" marcado na OP **ou** em uma cotação cancelada; em qualquer fase (decisão do usuário em 04/12/2026) | listrado cinza escuro |

Ordem das checagens: cancelada → convertida → a comunicar → comercial. Uma OP com
os dois checks (comercial + facilitada) em fase anterior às comunicadas fica
como **facilitada a comunicar** no gráfico, mesmo que a matriz atual a conte como
comercial.

- **Mês de cada OP**: a regra da página para todas as partes, incluindo as
  canceladas: mês da Data Confirmação 2.0; sem ela, mês da Data da venda.
- **Total em cima da coluna**: soma das quatro partes, canceladas incluídas (decisão
  do usuário em 05/12/2026). As canceladas aparecem empilhadas no topo, separadas por
  um respiro.
- **Canceladas sem Data Confirmação 2.0** não aparecem no gráfico (05/12/2026).
- **Convertidas**: o detalhe mostra a média de dias entre Data Confirmação 2.0 e
  Data 1º envio secretaria (só entre as que têm as duas datas).

### Filtros

- Valem os filtros gerais do topo: empreendimento, cidade e imobiliária (House/Canal).
  O período **não** vale: o gráfico mostra sempre o ano inteiro.
- O card tem um botão de filtro (ícone de funil) que abre um painel só dele:
  equipe/imobiliária, gerente regional e diretor de vendas (múltipla escolha, como os
  filtros avançados da lista). Com filtro ativo, o ícone ganha um ponto vermelho e
  aparece uma etiqueta roxa ao lado (ex.: "Gerente regional: 1"). Esse filtro não muda
  o resto da página.
- Os filtros da lista de OPs (tipo, confirmação, pendências, busca, filtros
  avançados da lista) não afetam o gráfico.

### Interação

- Passar o mouse numa coluna mostra o detalhe do mês: total, e para cada parte VGV e
  unidades; nas convertidas, a média de dias até comunicar.
- Clicar numa parte abre um popup com as OPs daquela parte e daquele mês: OP,
  cliente, empreendimento, imobiliária/equipe, fase, VGV, Confirmação 2.0, 1º envio
  secretaria e dias (mais de 30 dias em laranja). A coluna "dias" só existe no popup
das convertidas (decisão do Claude: as outras partes não têm as duas datas). Não muda o período nem a lista da
  página. Nas canceladas, as colunas de data mostram Data da venda e Confirmação 2.0.
- O mês corrente aparece mais apagado (ainda em andamento). Meses futuros ficam vazios.
- Celular: o gráfico rola para o lado; tocar numa coluna mostra o detalhe do mês num
  quadro abaixo, com o link "Ver as OPs do mês".

## Dados

### Aba nova "Cotações SPI"

Relatório Salesforce "Cotações SPI" (`00OU600000P5545MAB`), tabular, sobre o objeto
de Cotação. Colunas: Nome de Cotação, Número de Cotação, Condição de Pagamento Matriz
Selecionada, **Nome da oportunidade**, **Status**, Empreendimento, Produto Direcional.
Filtro fixo: Regional Comercial = SP INTERIOR; filtro de data padrão = data de criação
da cotação, este ano fiscal.

- Entra em `CONFIG.relatorios` de `docs/apps-script-vendas-salesforce.gs` como
  `{ aba: 'Cotações SPI', id: '00OU600000P5545MAB', cotacoes: true, particao: 'filtroDeData' }`.
  A partição por filtro de data troca o "este ano fiscal" pelo intervalo do
  carregador (2010–2100), então a aba guarda o histórico inteiro e não esvazia na
  virada do ano. O gatilho de 30 min cria e atualiza a aba sozinho.
- A OP é cruzada pelo `OP-nnn` do Nome da oportunidade (mesma extração de `lerLinha`).
- Status são comparados sem acento e em minúsculas (`aprovada`, `cancelada`).

### Busca do ano

- O card faz uma busca própria, `{ acao: 'mes', mes: '<ano>' }` (o Web App já aceita
  o ano), em paralelo com a do período e sem atrasar o resto da página. Enquanto
  carrega, o card mostra um esqueleto; se falhar, uma mensagem com "Tentar de novo".
- Se o período filtrado já for o ano inteiro, reaproveita a mesma resposta.
- A resposta do Web App passa a trazer `cotacoes: { cabecalho, linhas }`, só das OPs
  da resposta (como já faz com o D4Sign). Sem a aba, vem `null` e o gráfico mostra
  as três partes sem as canceladas, com um aviso discreto.
- Cache: a resposta do ano passa do limite de 95 KB do CacheService e não é guardada;
  fica guardada no navegador (memória da página) até o próximo "Atualizar".

### Onde fica a regra

- `assets/resultado-mes.js`: função pura `graficoAno(abas, ano, cotacoes, marcas,
  filtros)` que devolve 12 meses × 4 partes com `{ vgv, n, ops }` e a média de dias das
  convertidas. Ela **não** aplica `faseConta` às canceladas (a fase de uma OP que caiu
  pode ser qualquer uma) e aplica nas outras três. Testes em
  `tests/resultado-mes.test.js` cobrindo cada parte, a ordem das checagens, o mês, o
  total sem canceladas e os filtros.
- `assets/resultado-mes-app.js`: busca, estado do filtro do card, desenho, detalhe e
  popup.
- `resultado-mes.html`: marcação e CSS do card, no visual de vidro da página.
- Desenho em HTML/CSS (divs com altura proporcional) ou SVG à mão, sem biblioteca,
  seguindo as telas do canvas.

## Fora do escopo

- Mudar a matriz "Comerciais × facilitadas", os cards de VGV ou a lista de OPs.
- Mostrar a data em que a cotação foi cancelada (o relatório não traz).
- Gráfico de anos anteriores lado a lado.

## Riscos a checar na implementação

Ordem do trabalho: primeiro a aba Cotações SPI e o cruzamento com as OPs, para
responder o risco 1 cedo; o desenho do card vem depois.

1. **As canceladas estão nos relatórios de vendas?** A carga local de 25/11 não tem
   nenhuma OP na fase Cancelado; há poucas em Em atendimento, Visita Agendada e Em
   elaboração, que podem ser vendas que voltaram. Depois da primeira carga da aba
   Cotações SPI, cruzar as OPs canceladas com os relatórios de vendas. Se faltarem
   OPs, elas não têm VGV nem datas no gráfico: parar e levar ao usuário, que decide
   entre ajustar o relatório de vendas no Salesforce ou entregar sem essas OPs.
2. **Tempo da busca do ano**: medir. Se passar de ~15 s, pré-formatar no Apps Script
   só as colunas que o gráfico usa.
3. **Cota do Salesforce** (500 relatórios/h para a empresa toda): a aba nova soma
   algumas execuções a cada 30 min. Não rodar cargas de teste em massa.

## Abordagens consideradas

- **A (escolhida):** busca do ano pela ação que já existe, mais as cotações na
  resposta; regras em `resultado-mes.js` com testes; desenho à mão no visual da
  página. Escolhida porque as regras ficam num lugar só e o popup de OPs sai da
  mesma resposta.
- **B:** ação nova no Apps Script devolvendo totais prontos. Resposta leve, mas as
  regras de venda ficariam em dois lugares e o popup precisaria de outra busca.
- **C:** A com Chart.js. Mais rápido de desenhar, mas adiciona uma dependência e foge
  do visual de vidro.

## Passos fora do código

- Colar o `.gs` do carregador e o `ResultadoMes.gs` no projeto Apps Script e publicar
  uma nova versão do App da Web (mesma URL), como nas entregas anteriores.
- Nunca executar `configurarSenhaResultado` (tem o placeholder da senha).
