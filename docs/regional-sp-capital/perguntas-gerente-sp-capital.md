# Resultado do mês · SP Capital: o que precisamos de vocês

Vamos montar para a regional o mesmo painel de vendas que o Interior usa, com relatórios, planilha, senha e site separados. Para começar, precisamos do abaixo.

## 1. Acessos (sem isso o projeto não começa)

1. **Um usuário do Salesforce** que enxergue todas as vendas da regional e possa criar relatórios, com acesso à API (token de segurança). A senha é digitada pela própria pessoa, nunca enviada por mensagem.
2. **Uma conta Google** para guardar a planilha e a atualização automática. Ela terá nomes de clientes, então precisa ser de alguém responsável.
3. **Uma conta Vercel** (onde o site fica) e uma conta GitHub (onde o código fica).
4. **Quem vai ver o painel.** A senha é única para todos, e quem entra também consegue marcar vendas.

## 2. Como a regional aparece no Salesforce

5. Confirmem que a regional de vocês é a **"SP CAPITAL"** do Salesforce, e só ela.
6. Vimos equipes "DIRECIONAL VENDAS SPC", "RIVA VENDAS SPC", "SPC - CANAL IMOB PJ" e **"DDS SPC"**. Contamos Direcional e Riva como House e o Canal Imob à parte. **A DDS entra onde?**
7. Quase tudo é na cidade de São Paulo, então o filtro por cidade perde o sentido. Querem **filtrar por zona**? Se sim, mandem a zona de cada empreendimento.
8. Os campos **Gerente regional** e **Diretor de vendas** estão preenchidos nas oportunidades?

## 3. Regras de contagem (confirmem ou corrijam o que usamos)

9. A venda conta no mês da **Data Confirmação 2.0**; sem ela, no mês da **Data da venda**.
10. Contam as fases de **Proposta Aprovada** em diante. Canceladas, reprovadas, perdidas e distratadas ficam fora.
11. Venda com os dois checks (comercial e facilitada) conta como **comercial**.
12. Vocês usam **venda facilitada**?
13. Assinatura do contrato vem do **D4Sign**. Usam? Desde quando?
14. FID preenchido é **aprovado**. Sinal pago é **boleto/PIX ou cartão**.
15. Usam as marcações **"ato pago, não vinculado"** e **RTC** (venda refeita, que já contou antes)?

## 4. Conferência e apresentação

16. O **número oficial de um mês fechado** (quantidade e VGV), para conferirmos o painel.
17. O **nome que aparece no topo** do painel e o endereço desejado do site.
18. Há algo que vocês acompanham e que **não está na lista** acima?
