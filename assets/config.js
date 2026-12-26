/* ============================================================
   CONFIGURACAO CENTRAL - Site Produtos SPI
   ------------------------------------------------------------
   Para adicionar/editar empreendimentos, mexa somente aqui.
   ============================================================ */

/* URL da planilha publicada em CSV.
   Arquivo > Compartilhar > Publicar na web > CSV > Publicar.
   OBS: se voce usar o link /export?format=csv e ele falhar por CORS,
   o site tenta automaticamente proxies publicos (corsproxy / allorigins).
   O ideal e usar o link ".../pub?output=csv". */
window.SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1hXgz1AbzYeaP2xLbM5Vj9wcM-0CWd98FG4PY5ZusJac/export?format=csv&gid=0';

/* Empreendimentos com aba propria (abaGid) leem as unidades dela, que vem direto do Salesforce
   (docs/apps-script-unidades-salesforce.gs). Sem abaGid, continua a aba "base" (gid=0). */
window.csvUnidadesUrl = function (emp) {
  return emp && emp.abaGid ? window.SHEET_CSV_URL.replace(/gid=\d+/, 'gid=' + emp.abaGid) : window.SHEET_CSV_URL;
};

/* Nome EXATO (ou aproximado) da coluna que identifica o empreendimento */
window.EMP_COLUMN = 'Nome do Empreendimento';

/* ---------- Unidades promocionais (Ribeirao Preto) ----------
   A pagina /promocionais (uso interno do comercial) marca unidades como
   promocionais. A lista fica guardada numa aba "Promocionais" da planilha
   principal (ver docs/apps-script-promocionais.gs para o script completo).
   - LEITURA (site publico + a propria pagina /promocionais ao carregar):
     PROMO_CSV_URL = URL do CSV publicado dessa aba (Arquivo > Compartilhar >
     Publicar na Web > aba "Promocionais" > CSV > marcar "republicar
     automaticamente"). Mesmo mecanismo estavel usado por SHEET_CSV_URL.
     Vazio = modo dev: a lista e lida em localStorage['promo_dev_list'].
   - ESCRITA (so quando alguem salva em /promocionais, uso raro):
     PROMO_APPS_SCRIPT_URL = URL .../exec da implantacao do Web App, que
     grava as linhas na aba "Promocionais".
   - PROMO_SENHA: senha compartilhada para abrir a pagina /promocionais.
     OBS: e apenas uma barreira contra corretores no navegador, NAO e
     seguranca real (fica visivel neste arquivo). */
window.PROMO_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQKPXibEcKPcr8LyrMPahUiRHfTa2-xWf5EV76Te8b1dz9RhrDsHEAPU33YsKdyxFcpKuZHD1zwYcoC/pub?gid=602736806&single=true&output=csv';
window.PROMO_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzpxZHO9xVgbqFQk_AHZgyFLJGA7fidyraI-G365oJ_b0o760gYDsk2CZmkkh_JNg4/exec';
window.PROMO_SENHA = '3815Comercial!';

/* Empreendimentos.
   - id: slug usado na URL (empreendimento.html?e=<id>)
   - sheetName: valor que aparece na coluna "Nome do Empreendimento" na planilha.
     >>> AJUSTE se estiver escrito diferente na planilha. <<<
   - hero/pills/legenda/plantas/galeria: conteudo da pagina.
     imagens ficam null ate voce enviar; ai aparece placeholder. */
/* telaDividida: unidades de um lado, dados + resultado + simulador do outro (so de 1280px para cima).
   simId = id em assets/simuladores.js | tabela = true: o produto existe no simulador de Tabela Direta;
   'breve': o botao aparece travado (Campinas, ate definir as politicas).
   Fora: Seleto (100% vendido) e Universo (em breve), que nao tem unidades. */
window.CITIES = [
  {
    id: 'campinas',
    name: 'Campinas',
    uf: 'SP',
    foto: 'assets/img/cidades/campinas.webp',
    empreendimentos: [
      {
        id: 'alta-vista-mangara',
        telaDividida: { simId: 'alta-vista', cidade: 'Campinas', tabela: 'breve' },
        sheetName: 'Alta Vista Mangará',
        nome: 'Alta Vista Mangará',
        cidade: 'Campinas, SP',
        eyebrow: 'Alta Vista Mangará · Campinas, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/alta-vista-mangara.pdf',
        titleHtml: 'A <em>última oportunidade</em><br>de morar no Mangará',
        sub: 'Alta Vista Mangará é um empreendimento pensado para quem busca elevar o padrão de vida sem abrir mão da praticidade. Com renda familiar a partir de R$ 8 mil, oferece uma localização privilegiada, lazer completo com mais de 25 itens de comodidade e apartamentos modernos, proporcionando conforto, conveniência e um excelente potencial de valorização.',
        heroImg: 'assets/img/alta-vista/fachada.jpg',
        heroBlur: true,
        badges: ['2 min do Shopping Dom Pedro', '5 min da Lagoa do Taquaral'],
        pills: [
          { num: '300', lbl: 'Unidades<br>totais' },
          { num: '2', lbl: 'Torres<br>residenciais' },
          { num: '+25', lbl: 'Itens<br>de lazer' },
          { num: '18', lbl: 'Andares<br>por torre' }
        ],
        torres: 2,
        /* sol da manha na face +y das torres (finais 3 a 6), pela bussola da implantacao */
        solNascente: { default: [3, 4, 5, 6] },
        /* maquete 3D (maquete.html), gerada por assets/3d/alta-vista-mangara/scripts (Y para cima, metros, origem no
           centro do terreno). Etapa 2: lazer mobiliado e sem teto, portaria com marquise e o menu de ambientes; etapa 3: salas do terreo das torres. */
        maquete: {
          // true = botao "Maquete 3D" na pagina do empreendimento (false = so por link direto: maquete.html?e=alta-vista-mangara)
          botaoVisivel: true,
          simId: 'alta-vista',
          modelo: 'assets/3d/alta-vista-mangara/alta-vista.glb?v=7',
          contornos: 'assets/3d/alta-vista-mangara/alta-vista-contornos.json?v=1',
          /* FAQ: terreo ao 18o nas duas torres; no terreo o lugar dos finais 1 e 8 e o hall e o lazer */
          grade: { torres: [1, 2], andares: 19, finais: 8,
                   semUnidade: [{ andares: [0], finais: [1, 8] }] },
          /* norte da bussola da implantacao (~39 graus a oeste do "para cima" da planta) e varanda de 1,00 m */
          norte: [-0.63, -0.78],
          ateFachada: 1.05,
          /* torres com o eixo maior em x: T1 (29.1, 0, -13.0) e T2 (-29.2, 0, -12.1). Av. Graca Aranha ao sul
             (z positivo), Rua 2 a leste, portaria em (66, 2, 21) */
          cameras: {
            geral:     { pos: [95, 115, 150],  alvo: [0, 10, -2] },
            'torre-1': { pos: [62, 42, 70],    alvo: [29.1, 26, -13.0] },
            'torre-2': { pos: [-62, 42, 70],   alvo: [-29.2, 26, -12.1] },
            frente:    { pos: [10, 34, 128],   alvo: [0, 24, -10] },
            fundos:    { pos: [-6, 46, -125],  alvo: [0, 22, -10] },
            lazer:     { pos: [28, 36, 72],    alvo: [32, 0, 17] },
            portaria:  { pos: [80, 9, 9],      alvo: [66.4, 2.5, 20.6] }
          },
          /* menu do botao Lazer: um angulo por ambiente (mesmas coordenadas das cameras) */
          ambientes: [
            { id: 'piscina',       nome: 'Piscina',             pos: [36, 15, 9],     alvo: [44, 0, 23.3] },
            { id: 'salao',         nome: 'Salão de festas',     pos: [29.1, 15, 12.5], alvo: [29.1, 0, 21] },
            { id: 'academia',      nome: 'Academia',            pos: [23, 12, 13],    alvo: [23.5, 0, 21] },
            { id: 'wine',          nome: 'Wine lounge',         pos: [37, 10, 36],    alvo: [31, 0, 26.5] },
            { id: 'churrasqueira', nome: 'Churrasqueira',       pos: [3, 13, 6.5],    alvo: [3, 0, 16.1] },
            { id: 'piquenique',    nome: 'Piquenique',          pos: [-4, 9, 9],      alvo: [-1.5, 0, 16] },
            { id: 'quadra',        nome: 'Quadra de areia',     pos: [11.8, 11, 11],  alvo: [11.8, 0, 19.6] },
            { id: 'playground',    nome: 'Playground',          pos: [15, 12, 12.5],  alvo: [18.6, 0, 21.7] },
            { id: 'petplace',      nome: 'Pet place',           pos: [58, 8, 31],     alvo: [63.7, 0, 37.7] },
            { id: 'bikeshare',     nome: 'Bike sharing',        pos: [-33, 7, -5],    alvo: [-39.1, 1, 0.3] },
            { id: 'garagem',       nome: 'Deck da garagem',     pos: [10, 17, -15],   alvo: [-6, 3, -31] },
            /* terreo das torres, vistos pelo vidro da fachada sul */
            { id: 'brinquedoteca', nome: 'Brinquedoteca',       pos: [22.6, 1.8, -3.5],  alvo: [21.4, 0.9, -9.9] },
            { id: 'minimarket',    nome: 'Mini market',         pos: [25.4, 1.8, -3.6],  alvo: [27.6, 0.9, -9.6] },
            { id: 'coworking',     nome: 'Coworking',           pos: [-35.6, 1.8, -2.6], alvo: [-36.8, 0.9, -9.0] },
            { id: 'pilates',       nome: 'Espaço pilates',      pos: [-31.5, 1.8, -2.5], alvo: [-30.9, 0.9, -8.9] }
          ]
        },
        implantacao: { img: 'assets/img/alta-vista/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: '2q-meio', img: 'assets/img/alta-vista/plantas/planta-2q-meio.png', title: 'Planta-tipo Meio · 2 dormitórios', sub: 'Mangará Nativa · 48 m² · Finais 01, 04, 05 e 08' },
          { tipo: '2q-ponta', img: 'assets/img/alta-vista/plantas/planta-2q-ponta.png', title: 'Planta-tipo Ponta · 2 dormitórios', sub: 'Mangará Nativa · 46 m² · Finais 02, 03, 06 e 07' },
          { tipo: '1q', img: 'assets/img/alta-vista/plantas/planta-studio-1q.jpg', title: 'Studio · 1 dormitório', sub: 'Mangará Nativa · 48 m² · Torre 1 · 1º ao 9º andar' },
          { tipo: 'terreo-meio', img: 'assets/img/alta-vista/plantas/planta-garden-meio.png', title: 'Garden Meio · 2 dormitórios', sub: 'Mangará Jardim · 55 m² · Finais 04 e 05' },
          { tipo: 'terreo-ponta', img: 'assets/img/alta-vista/plantas/planta-garden-ponta.png', title: 'Garden Ponta · 2 dormitórios', sub: 'Mangará Jardim · 66 m² · Finais 02, 03, 06 e 07' }
        ],
        galeria: {
          heroImg: null, heroTitle: 'Fachada Principal', heroSub: 'Render arquitetônico',
          items: [
            { img: 'assets/img/alta-vista/fachada.jpg', title: 'Fachada', sub: 'Perspectiva das torres' },
            { img: 'assets/img/alta-vista/galeria/piscina.jpg', title: 'Piscina com Deck Molhado', sub: 'Área de lazer' },
            { img: 'assets/img/alta-vista/galeria/salao-festas.jpg', title: 'Salão de Festas', sub: 'Espaço para eventos' },
            { img: 'assets/img/alta-vista/galeria/churrasqueira.jpg', title: 'Churrasqueira', sub: 'Lazer' },
            { img: 'assets/img/alta-vista/galeria/academia.jpg', title: 'Academia', sub: 'Fitness equipado' },
            { img: 'assets/img/alta-vista/galeria/cowork.jpg', title: 'Coworking', sub: 'Espaço de trabalho' },
            { img: 'assets/img/alta-vista/galeria/brinquedoteca.jpg', title: 'Brinquedoteca', sub: 'Lazer infantil' },
            { img: 'assets/img/alta-vista/galeria/playground.jpg', title: 'Playground', sub: 'Lazer infantil' },
            { img: 'assets/img/alta-vista/galeria/wine-lounge.jpg', title: 'Wine Lounge', sub: 'Convívio' },
            { img: 'assets/img/alta-vista/galeria/mini-mercado.jpg', title: 'Mini Mercado', sub: 'Comodidade 24h' },
            { img: 'assets/img/alta-vista/galeria/pet-place.jpg', title: 'Pet Place', sub: 'Espaço para pets' },
            { img: 'assets/img/alta-vista/galeria/vaga-eletrica.jpg', title: 'Vaga com Carregador Elétrico', sub: 'Mobilidade sustentável' },
            { img: 'assets/img/alta-vista/galeria/espaco-pilates.jpg', title: 'Espaço Pilates', sub: 'Bem-estar' },
            { img: 'assets/img/alta-vista/galeria/bicicletario.jpg', title: 'Bicicletário', sub: 'Bike sharing' }
          ]
        },
        vagasImg: 'assets/img/alta-vista/mapa-vagas.jpg'
      },
      {
        id: 'cores-da-mata-mangara',
        telaDividida: { simId: 'cores-da-mata', cidade: 'Campinas', tabela: 'breve' },
        sheetName: 'Cores da Mata Mangará',
        sheetNamesExtra: ['Compra e Venda de Bens Imóveis III - SP'],
        // blocos informados manualmente para as unidades agregadas (por final+andar)
        blocoOverrides: [
          { final: 5, andar: 1,  bl: 'BL01-0015' },
          { final: 8, andar: 3,  bl: 'BL02-0038' },
          { final: 2, andar: 10, bl: 'BL02-0102' }
        ],
        nome: 'Cores da Mata Mangará',
        cidade: 'Campinas, SP',
        eyebrow: 'Cores da Mata Mangará · Campinas, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/cores-da-mata-mangara.pdf',
        titleHtml: 'Cores da Mata <em>Mangará</em>',
        sub: 'Segundo empreendimento do Complexo Mangará, ideal para quem busca qualidade de vida, conforto e excelente localização em Campinas. Com lazer completo e condições facilitadas de financiamento, oferece apartamentos para proporcionar bem-estar e praticidade, além de um grande potencial de valorização.',
        proximidades: [
          { icon: 'shopping', label: 'Shopping Dom Pedro' },
          { icon: 'lake', label: 'Lagoa do Taquaral' },
          { icon: 'road', label: 'Acesso à Rodovia' },
          { icon: 'school', label: 'Unicamp e Puccamp' },
          { icon: 'hospital', label: 'Hospital Madre Theodora' }
        ],
        heroImg: 'assets/img/cores-da-mata/f045-gua.jpg', badges: [], pills: [], torres: 2,
        hideVagas: true, heroBlur: true,
        implantacao: { img: 'assets/img/cores-da-mata/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: '2q-meio', img: 'assets/img/cores-da-mata/plantas/planta-2q-meio.jpg', title: 'Planta-tipo Meio · 2 dormitórios', sub: 'Mangará Nativa · 46,69 m² · Finais 01, 04, 05 e 08' },
          { tipo: '2q-ponta', img: 'assets/img/cores-da-mata/plantas/planta-2q-ponta.jpg', title: 'Planta-tipo Ponta · 2 dormitórios', sub: 'Mangará Nativa · 45,28 m² · Finais 02, 03, 06 e 07' },
          { tipo: 'terreo-meio', img: 'assets/img/cores-da-mata/plantas/planta-terreo-meio.jpg', title: 'Garden Meio · 2 dormitórios', sub: 'Mangará Jardim · 46,69 m² + garden · Finais 04 e 05' },
          { tipo: 'terreo-ponta', img: 'assets/img/cores-da-mata/plantas/planta-terreo-ponta.jpg', title: 'Garden Ponta · 2 dormitórios', sub: 'Mangará Jardim · 45,28 m² + garden · Finais 03 e 06' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/cores-da-mata/f026-pdo.jpg', title: 'Fachada', sub: 'Perspectiva da torre' },
            { img: 'assets/img/cores-da-mata/f045-gua.jpg', title: 'Portaria', sub: 'Acesso principal' },
            { img: 'assets/img/cores-da-mata/f030-ger.jpg', title: 'Vista Aérea do Lazer', sub: 'Área de lazer completa' },
            { img: 'assets/img/cores-da-mata/f022-pis.jpg', title: 'Piscina', sub: 'Solário e deck' },
            { img: 'assets/img/cores-da-mata/f046-fes.jpg', title: 'Salão de Festas', sub: 'Espaço para eventos' },
            { img: 'assets/img/cores-da-mata/f042-gou.jpg', title: 'Lounge Gourmet', sub: 'Convívio noturno' },
            { img: 'assets/img/cores-da-mata/f032-fit.jpg', title: 'Academia', sub: 'Fitness equipado' },
            { img: 'assets/img/cores-da-mata/f016-fit.jpg', title: 'Fitness ao Ar Livre', sub: 'Treino funcional' },
            { img: 'assets/img/cores-da-mata/f035-cow.jpg', title: 'Coworking', sub: 'Espaço de trabalho' },
            { img: 'assets/img/cores-da-mata/f039-lav.jpg', title: 'Lavanderia', sub: 'Lavanderia coletiva' }
          ]
        }, vagasImg: null
      },
      {
        id: 'casa-prado-residencial-riva',
        telaDividida: { simId: 'casa-prado', cidade: 'Campinas', tabela: 'breve' },
        sheetName: 'Casa Prado Residencial Riva',
        nome: 'Casa Prado Residencial Riva',
        cidade: 'Campinas, SP',
        eyebrow: 'Casa Prado Residencial Riva · Campinas, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/casa-prado-residencial-riva.pdf',
        titleHtml: 'Casa Prado <em>Residencial Riva</em>',
        sub: 'Mais do que um novo endereço, o Casa Prado nasce como um projeto que traduz o verdadeiro significado de morar em Campinas, SP com qualidade. Localizado em um dos bairros mais valorizados da cidade, o empreendimento reúne natureza, tradição e conveniência em um mesmo cenário. Com apartamentos amplos, conforto elevado e design atemporal, o Casa Prado entrega uma experiência marcada por sofisticação, privacidade e bem-estar no lugar e no momento certo.',
        heroImg: 'assets/img/casa-prado/portaria.jpg', badges: [], pills: [], torres: 1,
        heroBlur: true, theme: 'casa-prado',
        tipoRule: 'casa-prado',
        solNascente: { default: [1, 2, 6] },
        /* maquete 3D (maquete.html), gerada por assets/3d/casa-prado/scripts (Y para cima, metros, origem no centro
           da torre). Etapa 1 (liberada em 2026-11-14): torre (plantas de contrato), implantacao, edificio-garagem e lazer em volumes. */
        maquete: {
          // true = botao "Maquete 3D" na pagina do empreendimento (false = so por link direto: maquete.html?e=casa-prado-residencial-riva)
          botaoVisivel: true,
          simId: 'casa-prado',
          modelo: 'assets/3d/casa-prado/casa-prado.glb?v=5',
          /* fachada de cada unidade em planta (gerada com o modelo): o contorno da selecionada segue a parede */
          contornos: 'assets/3d/casa-prado/casa-prado-contornos.json?v=1',
          /* FAQ: terreo + 17; terreo so com os gardens 02 e 06 (o resto e hall e lazer); 17o com as coberturas
             02, 03, 05 e 06 (no lugar do 01 e do 04 ficam os terracos delas) */
          grade: { torres: [1], andares: 18, finais: 6,
                   semUnidade: [{ andares: [0], finais: [1, 3, 4, 5] }, { andares: [17], finais: [1, 4] }] },
          /* norte da rosa dos ventos do book (~9 graus a leste do "para cima" da implantacao) */
          norte: [0.156, -0.988],
          /* torre com o eixo maior em x, frente (finais 06 01 02) para o sul (z positivo); avenida a oeste (x ~ -32),
             edificio-garagem a leste (x 22..85), piscina em (12, 0, -19) e guarita em (-27, 0, 13) */
          cameras: {
            geral:     { pos: [-75, 105, 135], alvo: [18, 6, 0] },
            'torre-1': { pos: [-58, 48, 78],   alvo: [0, 24, 0] },
            frente:    { pos: [8, 32, 100],    alvo: [0, 22, 0] },
            fundos:    { pos: [12, 40, -100],  alvo: [0, 22, 0] },
            lazer:     { pos: [-20, 30, -48],  alvo: [-2, 0, -18] },
            portaria:  { pos: [-44, 11, 2],    alvo: [-26, 2, 16] }
          }
        },
        tipos: [
          { key: 'garden-ponta', label: '3Q C/S Garden - Ponta' },
          { key: 'tipo-meio',    label: '2Q C/S Tipo - Meio' },
          { key: 'tipo-ponta',   label: '3Q C/S Tipo - Ponta' },
          { key: 'cobertura',    label: '3Q C/S Cobertura' }
        ],
        implantacao: { img: 'assets/img/casa-prado/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'garden-ponta', img: 'assets/img/casa-prado/plantas/planta-garden-ponta.jpg', title: '3Q C/S Garden - Ponta', sub: '3 dorms · 123,52 a 123,77 m² · Térreo' },
          { tipo: 'tipo-meio',    img: 'assets/img/casa-prado/plantas/planta-tipo-meio.jpg',    title: '2Q C/S Tipo - Meio',   sub: '2 dorms · 69,23 m² · Finais 1 e 4 · Andar 1 a 16' },
          { tipo: 'tipo-ponta',   img: 'assets/img/casa-prado/plantas/planta-tipo-ponta.jpg',   title: '3Q C/S Tipo - Ponta',  sub: '3 dorms · 95,99 a 96,04 m² · Finais 2, 3, 5 e 6 · Andar 1 a 16' },
          { tipo: 'cobertura',    img: 'assets/img/casa-prado/plantas/planta-cobertura.jpg',    title: '3Q C/S Cobertura',     sub: '3 dorms · 127,62 a 132,86 m² · Cobertura' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/casa-prado/galeria/01-foto-empreendimento.jpg', title: 'Empreendimento',        sub: 'Perspectiva geral' },
            { img: 'assets/img/casa-prado/galeria/02-piscina.jpg',             title: 'Piscina',               sub: 'Área de lazer' },
            { img: 'assets/img/casa-prado/galeria/03-piscina-2.jpg',           title: 'Piscina',               sub: 'Área de lazer' },
            { img: 'assets/img/casa-prado/galeria/04-academia.jpg',            title: 'Academia',              sub: 'Bem-estar' },
            { img: 'assets/img/casa-prado/galeria/05-espaco-yoga.jpg',         title: 'Espaço Yoga',           sub: 'Bem-estar' },
            { img: 'assets/img/casa-prado/galeria/06-mini-quadra-areia.jpg',   title: 'Mini Quadra de Areia',  sub: 'Esporte' },
            { img: 'assets/img/casa-prado/galeria/07-guarita.jpg',             title: 'Guarita',               sub: 'Acesso e segurança' },
            { img: 'assets/img/casa-prado/galeria/08-hall.jpg',                title: 'Hall',                  sub: 'Ambientes comuns' },
            { img: 'assets/img/casa-prado/galeria/09-praca-chegada.jpg',       title: 'Praça de Chegada',      sub: 'Ambientes comuns' },
            { img: 'assets/img/casa-prado/galeria/10-salao-festas.jpg',        title: 'Salão de Festas',       sub: 'Convívio' },
            { img: 'assets/img/casa-prado/galeria/11-espaco-gourmet.jpg',      title: 'Espaço Gourmet',        sub: 'Convívio' },
            { img: 'assets/img/casa-prado/galeria/12-sala-estudos.jpg',        title: 'Sala de Estudos',       sub: 'Trabalho e estudo' },
            { img: 'assets/img/casa-prado/galeria/13-coworking.jpg',           title: 'Coworking',             sub: 'Trabalho e estudo' },
            { img: 'assets/img/casa-prado/galeria/14-espaco-influencer.jpg',   title: 'Espaço Influencer',     sub: 'Diferenciais' },
            { img: 'assets/img/casa-prado/galeria/15-mini-mercado.jpg',        title: 'Mini Mercado',          sub: 'Comodidade' },
            { img: 'assets/img/casa-prado/galeria/16-espaco-delivery.jpg',     title: 'Espaço Delivery',       sub: 'Comodidade' },
            { img: 'assets/img/casa-prado/galeria/17-fachada.jpg',             title: 'Fachada',               sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/casa-prado/galeria/18-vaga-eletrica.jpg',       title: 'Vaga Elétrica',         sub: 'Garagem' },
            { img: 'assets/img/casa-prado/galeria/19-vaga-deposito.jpg',       title: 'Vaga com Depósito',     sub: 'Garagem' },
            { img: 'assets/img/casa-prado/galeria/20-pub-cinema.jpg',          title: 'Pub e Cinema',          sub: 'Lazer' },
            { img: 'assets/img/casa-prado/galeria/21-sala-jogos.jpg',          title: 'Sala de Jogos',         sub: 'Lazer' },
            { img: 'assets/img/casa-prado/galeria/22-pet-place.jpg',           title: 'Pet Place',             sub: 'Espaço para pets' },
            { img: 'assets/img/casa-prado/galeria/23-playground.jpg',          title: 'Playground',            sub: 'Lazer infantil' }
          ]
        },
        vagasImgs: [
          'assets/img/casa-prado/vagas/mapa-vagas-1.jpg',
          'assets/img/casa-prado/vagas/mapa-vagas-2.jpg',
          'assets/img/casa-prado/vagas/mapa-vagas-3.jpg'
        ], vagasImg: null
      },
      {
        id: 'seleto-amoreiras',
        sheetName: 'Seleto Amoreiras',
        nome: 'Seleto Amoreiras',
        cidade: 'Campinas, SP',
        eyebrow: 'Seleto Amoreiras · Campinas, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/seleto-amoreiras.pdf',
        titleHtml: 'Seleto <em>Amoreiras</em>',
        sub: 'Na região das Amoreiras, em Campinas, mais um sucesso de Vendas Prix e Direcional. Apartamentos de 2 dormitórios com varanda, grill, lazer completo e vaga de garagem. Um condomínio moderno, seguro e cheio de diversão para toda a família, em uma região que está em constante crescimento.',
        heroImg: 'assets/img/seleto-amoreiras/galeria/08-portaria.jpg', badges: [], pills: [], torres: 3,
        hideVagas: true, heroBlur: true, theme: 'seleto', vendido: true,
        tipoRule: 'seleto',
        solNascente: { default: [2, 4, 6, 8], 3: [1, 3, 5, 7] },
        tipos: [
          { key: '2q-ponta',     label: '2Q Tipo - Ponta' },
          { key: '2q-meio',      label: '2Q Tipo - Meio' },
          { key: 'terreo-ponta', label: '2Q Garden - Ponta' },
          { key: 'terreo-meio',  label: '2Q Garden - Meio' }
        ],
        implantacao: { img: 'assets/img/seleto-amoreiras/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: '2q-ponta',     img: 'assets/img/seleto-amoreiras/plantas/planta-2q-ponta.jpg',     title: '2Q Tipo - Ponta',   sub: 'Torres 1, 2 e 3 · Finais 1, 2, 7 e 8' },
          { tipo: '2q-meio',      img: 'assets/img/seleto-amoreiras/plantas/planta-2q-meio.jpg',      title: '2Q Tipo - Meio',    sub: 'Torres 1, 2 e 3 · Finais 3, 4, 5 e 6' },
          { tipo: 'terreo-ponta', img: 'assets/img/seleto-amoreiras/plantas/planta-garden-ponta.jpg', title: '2Q Garden - Ponta', sub: 'Térreo · Finais 1, 2, 7 e 8' },
          { tipo: 'terreo-meio',  img: 'assets/img/seleto-amoreiras/plantas/planta-garden-meio.jpg',  title: '2Q Garden - Meio',  sub: 'Térreo · Finais 3, 4, 5 e 6' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/seleto-amoreiras/galeria/01-piscina.jpg',        title: 'Piscina',          sub: 'Área de lazer' },
            { img: 'assets/img/seleto-amoreiras/galeria/02-quadra.jpg',         title: 'Quadra',           sub: 'Esporte' },
            { img: 'assets/img/seleto-amoreiras/galeria/03-salao-festas.jpg',   title: 'Salão de Festas',  sub: 'Espaço para eventos' },
            { img: 'assets/img/seleto-amoreiras/galeria/04-espaco-gourmet.jpg', title: 'Espaço Gourmet',   sub: 'Convívio' },
            { img: 'assets/img/seleto-amoreiras/galeria/05-praca-multiuso.jpg', title: 'Praça Multiuso',   sub: 'Área comum' },
            { img: 'assets/img/seleto-amoreiras/galeria/06-praca-multiuso-2.jpg', title: 'Praça Multiuso', sub: 'Área comum' },
            { img: 'assets/img/seleto-amoreiras/galeria/07-car-wash.jpg',       title: 'Car Wash',         sub: 'Comodidade' },
            { img: 'assets/img/seleto-amoreiras/galeria/08-portaria.jpg',       title: 'Portaria',         sub: 'Acesso principal' },
            { img: 'assets/img/seleto-amoreiras/galeria/09-fachada.jpg',        title: 'Fachada',          sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/seleto-amoreiras/galeria/10-fitness.jpg',        title: 'Fitness',          sub: 'Academia' },
            { img: 'assets/img/seleto-amoreiras/galeria/11-pet-place.jpg',      title: 'Pet Place',        sub: 'Espaço para pets' },
            { img: 'assets/img/seleto-amoreiras/galeria/12-playground.jpg',     title: 'Playground',       sub: 'Lazer infantil' },
            { img: 'assets/img/seleto-amoreiras/galeria/13-bicicletario.jpg',   title: 'Bicicletário',     sub: 'Bike sharing' },
            { img: 'assets/img/seleto-amoreiras/galeria/14-bricolagem.jpg',     title: 'Bricolagem',       sub: 'Espaço maker' },
            { img: 'assets/img/seleto-amoreiras/galeria/15-insercao.jpg',       title: 'Inserção',         sub: 'Implantação no entorno' }
          ]
        }, vagasImg: null
      },
      {
        id: 'universo-parque-alphaville',
        sheetName: 'Universo - Parque Alphaville',
        nome: 'Universo - Parque Alphaville',
        cidade: 'Campinas, SP',
        eyebrow: 'Universo - Parque Alphaville · Campinas, SP',
        titleHtml: 'Universo - <em>Parque Alphaville</em>',
        sub: 'Em Breve',
        comingSoon: true,
        heroImg: 'assets/img/universo/logo-universo.jpg', badges: [], pills: [], torres: 1,
        implantacao: { img: null, legenda: [] }, plantas: [],
        galeria: { heroImg: null, heroTitle: '', heroSub: '', items: [] }, vagasImg: null
      }
    ]
  },
  {
    id: 'ribeirao-preto',
    name: 'Ribeirão Preto',
    uf: 'SP',
    foto: 'assets/img/cidades/ribeirao-preto.webp',
    empreendimentos: [
      {
        id: 'village-park',
        telaDividida: { simId: 'park', cidade: 'Ribeirão Preto', tabela: true },
        sheetName: 'Village Park',
        // unidades Mirror escondidas do site ate serem ajustadas; para liberar, tire o codigo da lista.
        unidadesOcultas: ['BL03-0206', 'BL02-0801', 'BL02-0702', 'BL02-0908'],
        nome: 'Village Park',
        cidade: 'Ribeirão Preto, SP',
        eyebrow: 'Village Park · Ribeirão Preto, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/village-park.pdf',
        titleHtml: 'Village <em>Park</em>',
        sub: 'O Guaporé ganha ainda mais destaque com o Village Park no Complexo Residencial Veredas de Ribeirão. Apartamentos de 2 e 3 dormitórios, com suíte, varanda gourmet, lazer completo e 1 ou 2 vagas de garagem. Um condomínio clube moderno, repleto de lazer e comodidade, em uma região em constante crescimento, ideal para quem busca qualidade de vida e valorização.',
        heroImg: 'assets/img/village-park/galeria/01-fachada.jpg',
        heroBlur: true, theme: 'village-park',
        entrega: '2028-01-31',
        badges: [], pills: [], torres: 3,
        hideVagas: true,
        tipoRule: 'village-park',
        solNascente: { 1: [2, 7, 8], 2: [3, 4, 5, 6], 3: [2, 7, 8] },
        /* maquete 3D (maquete.html), gerada por assets/3d/village-park/scripts (Y para cima, metros, origem no
           centro do terreno). Etapa 2: lazer mobiliado e sem teto, com o menu de ambientes. */
        maquete: {
          botaoVisivel: true,
          simId: 'park',
          modelo: 'assets/3d/village-park/park.glb?v=14',
          contornos: 'assets/3d/village-park/park-contornos.json?v=1',
          /* FAQ: T1 e T2 terreo ao 19o, T3 terreo ao 18o; no terreo o lugar do final 1 e o hall */
          grade: { torres: [1, 2, 3], andares: 20, finais: 8,
                   semUnidade: [{ andares: [0], finais: [1] }, { torres: [3], andarMin: 19 }] },
          /* norte da bussola da implantacao (~20 graus a oeste do "para cima" da planta) e varanda de 1,33 m */
          norte: [-0.34, -0.94],
          ateFachada: 1.35,
          /* torres: T1 (42.4, -26.7) e T2 (-42.4, -26.7) com o eixo maior em z; T3 (0.6, 11.9) com o eixo em x.
             Avenida em z = -94 (frente), portaria em (-5, -78) */
          cameras: {
            geral:     { pos: [118, 128, -196], alvo: [0, 8, -14] },
            'torre-1': { pos: [122, 46, -48],   alvo: [42.4, 28, -26.7] },
            'torre-2': { pos: [-122, 46, -48],  alvo: [-42.4, 28, -26.7] },
            'torre-3': { pos: [22, 44, 92],     alvo: [0.6, 26, 11.9] },
            frente:    { pos: [0, 32, -176],    alvo: [0, 28, -16] },
            fundos:    { pos: [-10, 42, 158],   alvo: [0, 25, 0] },
            lazer:     { pos: [26, 42, -78],    alvo: [-3, 0, -32] },
            portaria:  { pos: [16, 9, -108],    alvo: [-5, 3, -76] }
          },
          /* menu do botao Lazer: um angulo por ambiente (mesmas coordenadas das cameras) */
          ambientes: [
            { id: 'piscina',       nome: 'Piscina',           pos: [8, 9, -32],     alvo: [-1, 0, -43] },
            { id: 'quadra',        nome: 'Quadra',            pos: [-5, 16, -42],   alvo: [-5, 0, -27] },
            { id: 'beach',         nome: 'Beach tennis',      pos: [32, 13, -24],   alvo: [16.5, 0, -24] },
            { id: 'playground',    nome: 'Playground',        pos: [-11, 11, -24],  alvo: [-21, 0, -33] },
            { id: 'salao',         nome: 'Salão de festas',   pos: [-14, 13, -22],  alvo: [-14, 0, -11.5] },
            { id: 'brinquedoteca', nome: 'Brinquedoteca',     pos: [-5.4, 11, -20], alvo: [-5.4, 0, -11.5] },
            { id: 'academia',      nome: 'Academia',          pos: [1, 12, -21],    alvo: [1, 0, -11.5] },
            { id: 'pub',           nome: 'Pub de jogos',      pos: [7.3, 15, -15.5],  alvo: [7.3, 0, -12.6] },
            { id: 'minimarket',    nome: 'Minimarket',        pos: [11.6, 15, -15.5], alvo: [11.6, 0, -12.6] },
            { id: 'beauty',        nome: 'Beauty',            pos: [7.3, 14, -5.5],   alvo: [7.3, 0, -9.8] },
            { id: 'cowork',        nome: 'Coworking',         pos: [11.6, 14, -5.5],  alvo: [11.6, 0, -9.8] },
            { id: 'churrasqueira', nome: 'Churrasqueira T1',  pos: [30, 12, -30],   alvo: [22.6, 0, -40] },
            { id: 'churrasqueira-2', nome: 'Churrasqueira T2', pos: [-24, 12, 15],  alvo: [-34.3, 0, 5.4] },
            { id: 'club',          nome: 'Village Club',      pos: [38, 17, -2],    alvo: [38, 0, 11] },
            { id: 'crossfit',      nome: 'Crossfit',          pos: [15, 13, -3],    alvo: [20.5, 0, -13] },
            { id: 'petplace',      nome: 'Pet place',         pos: [-40, 12, -4],   alvo: [-49.5, 0, 5.5] },
            { id: 'bikeshare',     nome: 'Bike share',        pos: [-12, 10, -53],   alvo: [-18.5, 0, -48.5] }
          ]
        },
        tipos: [
          { key: 'tipo-ponta',         label: '3Q C/S Tipo - Ponta' },
          { key: 'tipo-ponta-pcd',     label: '2Q C/S Tipo - Ponta PCD' },
          { key: 'tipo-meio',          label: '2Q C/S Tipo - Meio' },
          { key: 'office-tipo-meio',   label: '2Q C/S Office Tipo - Meio' },
          { key: 'office-garden-meio', label: '1Q Office Garden - Meio' },
          { key: 'garden-meio',        label: '2Q C/S Garden - Meio' },
          { key: 'garden-ponta',       label: '3Q C/S Garden - Ponta' }
        ],
        implantacao: { img: 'assets/img/village-park/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'tipo-ponta',         img: 'assets/img/village-park/plantas/planta-tipo-ponta.jpg',         title: '3Q C/S Tipo - Ponta',        sub: 'Finais 2, 3, 6 e 7 · Andar 1+' },
          { tipo: 'tipo-ponta-pcd',     img: 'assets/img/village-park/plantas/planta-tipo-ponta-pcd.jpg',     title: '2Q C/S Tipo - Ponta PCD',    sub: 'Final 7 · Unidade adaptada (PcD)' },
          { tipo: 'tipo-meio',          img: 'assets/img/village-park/plantas/planta-tipo-meio.jpg',          title: '2Q C/S Tipo - Meio',         sub: 'Finais 1, 4 e 5 · Andar 1+' },
          { tipo: 'office-tipo-meio',   img: 'assets/img/village-park/plantas/planta-office-tipo-meio.jpg',   title: '2Q C/S Office Tipo - Meio',  sub: 'Final 8 · Andar 1+' },
          { tipo: 'office-garden-meio', img: 'assets/img/village-park/plantas/planta-office-garden-meio.jpg', title: '1Q Office Garden - Meio',    sub: 'Final 8 · Térreo' },
          { tipo: 'garden-meio',        img: 'assets/img/village-park/plantas/planta-garden-meio.jpg',        title: '2Q C/S Garden - Meio',       sub: 'Finais 4 e 5 · Térreo' },
          { tipo: 'garden-ponta',       img: 'assets/img/village-park/plantas/planta-garden-ponta.jpg',       title: '3Q C/S Garden - Ponta',      sub: 'Finais 2, 3 e 6 · Térreo' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/village-park/galeria/01-fachada.jpg',        title: 'Fachada',          sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/village-park/galeria/02-vista-aerea.jpg',    title: 'Vista Aérea',      sub: 'Implantação geral' },
            { img: 'assets/img/village-park/galeria/03-portaria.jpg',       title: 'Portaria',         sub: 'Acesso e segurança' },
            { img: 'assets/img/village-park/galeria/04-praca.jpg',          title: 'Praça',            sub: 'Área comum' },
            { img: 'assets/img/village-park/galeria/05-piscina.jpg',        title: 'Piscina',          sub: 'Área de lazer' },
            { img: 'assets/img/village-park/galeria/06-beauty.jpg',         title: 'Espaço Beauty',    sub: 'Bem-estar' },
            { img: 'assets/img/village-park/galeria/07-bikeshare.jpg',      title: 'Bike Share',       sub: 'Mobilidade' },
            { img: 'assets/img/village-park/galeria/08-carshare.jpg',       title: 'Car Share',        sub: 'Mobilidade' },
            { img: 'assets/img/village-park/galeria/09-churrasqueira.jpg',  title: 'Churrasqueira',    sub: 'Convívio' },
            { img: 'assets/img/village-park/galeria/10-cowork.jpg',         title: 'Coworking',        sub: 'Trabalho e estudo' },
            { img: 'assets/img/village-park/galeria/11-crossfit.jpg',       title: 'Crossfit',         sub: 'Bem-estar' },
            { img: 'assets/img/village-park/galeria/12-delivery.jpg',       title: 'Espaço Delivery',  sub: 'Comodidade' },
            { img: 'assets/img/village-park/galeria/13-salao-festas.jpg',   title: 'Salão de Festas',  sub: 'Convívio' },
            { img: 'assets/img/village-park/galeria/14-academia.jpg',       title: 'Academia',         sub: 'Bem-estar' },
            { img: 'assets/img/village-park/galeria/15-village-club-1.jpg', title: 'Village Club',     sub: 'Clube' },
            { img: 'assets/img/village-park/galeria/16-village-club-2.jpg', title: 'Village Club',     sub: 'Clube' },
            { img: 'assets/img/village-park/galeria/17-village-club-3.jpg', title: 'Village Club',     sub: 'Clube' },
            { img: 'assets/img/village-park/galeria/18-pub-jogos.jpg',      title: 'Pub e Jogos',      sub: 'Lazer' },
            { img: 'assets/img/village-park/galeria/19-brinquedoteca.jpg',  title: 'Brinquedoteca',    sub: 'Lazer infantil' },
            { img: 'assets/img/village-park/galeria/20-lounge-festas.jpg',  title: 'Lounge de Festas', sub: 'Convívio' },
            { img: 'assets/img/village-park/galeria/21-minimarket.jpg',     title: 'Minimarket',       sub: 'Comodidade' },
            { img: 'assets/img/village-park/galeria/22-petplace.jpg',       title: 'Pet Place',        sub: 'Espaço para pets' },
            { img: 'assets/img/village-park/galeria/23-piquenique.jpg',     title: 'Área de Piquenique', sub: 'Convívio' },
            { img: 'assets/img/village-park/galeria/24-playground.jpg',     title: 'Playground',       sub: 'Lazer infantil' },
            { img: 'assets/img/village-park/galeria/25-beach-tennis.jpg',   title: 'Beach Tennis',     sub: 'Esporte' },
            { img: 'assets/img/village-park/galeria/26-quadra.jpg',         title: 'Quadra',           sub: 'Esporte' }
          ]
        }, vagasImg: null
      },
      {
        id: 'village-gaia',
        telaDividida: { simId: 'gaia', cidade: 'Ribeirão Preto', tabela: true },
        sheetName: 'Village Gaia',
        nome: 'Village Gaia',
        cidade: 'Ribeirão Preto, SP',
        eyebrow: 'Village Gaia · Ribeirão Preto, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/village-gaia.pdf',
        titleHtml: 'Village <em>Gaia</em>',
        sub: 'Mais um sucesso na região do Guaporé, no Complexo Residencial Veredas de Ribeirão. Apartamentos de 2 dormitórios com suíte, varanda grill, lazer completo e vaga de garagem. Um condomínio clube moderno, com opções de lazer para toda a família, em uma localização privilegiada no coração da Zona Sul. Conheça o Veredas de Ribeirão e venha viver essa experiência!',
        heroImg: 'assets/img/village-gaia/galeria/01-fachada.jpg',
        heroBlur: true, theme: 'village-gaia',
        entrega: '2029-08-31',
        badges: [], pills: [], torres: 3,
        hideVagas: true,
        tipoRule: 'village-gaia',
        solNascente: { default: [1, 2, 7, 8] },
        /* maquete 3D (maquete.html): grade de unidades + cameras em metros
           (Y para cima, origem no centro do terreno). modelo null = modelo
           provisorio gerado em codigo (assets/maquete-provisoria.js) */
        maquete: {
          // true = botao "Maquete 3D" na pagina do empreendimento (false = so por link direto: maquete.html?e=village-gaia)
          botaoVisivel: true,
          simId: 'gaia',
          modelo: 'assets/3d/village-gaia/gaia.glb',
          contornos: 'assets/3d/village-gaia/gaia-contornos.json?v=1',
          grade: { torres: [1, 2, 3], andares: 20, finais: 8 },
          /* torres do modelo real: centros em x = 31.9 (T1), -26.2 (T2), -84.5 (T3), z = -19.7;
             varandas (unidades) nas faces +x (finais 1, 2, 7, 8) e -x (finais 3 a 6) */
          cameras: {
            geral:     { pos: [62, 125, 178],   alvo: [8, 8, -12] },
            'torre-1': { pos: [117, 45, 40],    alvo: [31.9, 28, -19.7] },
            'torre-2': { pos: [14, 40, 65],     alvo: [-26.2, 28, -19.7] },
            'torre-3': { pos: [-170, 45, 40],   alvo: [-84.5, 28, -19.7] },
            frente:    { pos: [60, 28, 150],    alvo: [-20, 28, -20] },
            fundos:    { pos: [-26, 40, -200],  alvo: [-26, 28, -20] },
            lazer:     { pos: [46, 46, 6],      alvo: [88, 0, 6] },
            portaria:  { pos: [158, 9, 42],     alvo: [108, 3, 30] }
          },
          /* menu do botao Lazer: um angulo por ambiente (mesmas coordenadas das cameras) */
          ambientes: [
            { id: 'piscina',        nome: 'Piscina',          pos: [85, 6.5, -2],     alvo: [73, 0, -12] },
            { id: 'academia',       nome: 'Academia',         pos: [96, 10, 3], alvo: [93, 0.5, -6] },
            { id: 'quadra',         nome: 'Quadra',           pos: [113, 13, -9], alvo: [102.5, 0, -12.5] },
            { id: 'crossfit',       nome: 'Crossfit',         pos: [113, 9, 5], alvo: [104, 0.2, 4.5] },
            { id: 'playground',     nome: 'Playground',       pos: [83.5, 10.5, 1.5], alvo: [83, 0.5, 12.5] },
            { id: 'brinquedoteca',  nome: 'Brinquedoteca',    pos: [92, 11, 10.5], alvo: [93, 0, 5.5] },
            { id: 'salao',          nome: 'Salão de festas',  pos: [85.5, 8.5, 9.5],  alvo: [93.2, 0.8, 13.5] },
            { id: 'pub',            nome: 'Pub de jogos',     pos: [92, 11, -3.5], alvo: [93, 0, 2] },
            { id: 'churrasqueira',  nome: 'Churrasqueira',    pos: [96.5, 10.5, -11], alvo: [93.5, 0, -16.5] },
            { id: 'gourmet',        nome: 'Varanda gourmet',  pos: [66.5, 7.5, 10.5], alvo: [70.5, 0.5, 19] },
            { id: 'foodtruck',      nome: 'Food truck',       pos: [99.5, 4.5, 33.5], alvo: [94, 1.2, 28.5] },
            { id: 'piquenique',     nome: 'Piquenique',       pos: [75, 5, 7],        alvo: [70, 0.2, 1.5] },
            { id: 'jogos',          nome: 'Praça de jogos',   pos: [61, 7, 6.5], alvo: [70, 0.5, 6.6] },
            { id: 'lounge',         nome: 'Lounge teen',      pos: [106.5, 10, 18.5], alvo: [101.5, 0.3, 13] },
            { id: 'pet',            nome: 'Pet place',        pos: [-10, 7, 13], alvo: [-17.5, 0, 20] },
            { id: 'bicicletario',   nome: 'Bicicletário',     pos: [82, 5, 29.5], alvo: [82, 0.5, 23] },
            { id: 'spa',            nome: 'Spa',              pos: [41.5, 2.2, -18.1], alvo: [35, 1.2, -18.1] },
            { id: 'beauty',         nome: 'Beauty care',      pos: [41, 2.4, -11.9], alvo: [34.5, 1.2, -11.9] },
            { id: 'cinema',         nome: 'Cinema',           pos: [-75.5, 2.4, -18.1], alvo: [-81.7, 1.2, -18.1] },
            { id: 'coworking',      nome: 'Coworking',        pos: [-75.5, 2.4, -11.9], alvo: [-81.7, 1.2, -11.9] },
            { id: 'minimarket',     nome: 'Mini market',      pos: [-16.5, 2.3, -18.1], alvo: [-23, 1.2, -18.1] },
            { id: 'lavanderia',     nome: 'Lavanderia',       pos: [-16, 2.6, -9.5], alvo: [-24, 1, -13] },
            { id: 'delivery',       nome: 'Delivery',         pos: [104.5, 8.5, 25], alvo: [100.7, 0.8, 27] }
          ]
        },
        tipos: [
          { key: 'tipo-ponta',       label: '2Q C/S Tipo - Ponta' },
          { key: 'office-tipo-meio', label: '1Q Office Tipo - Meio' },
          { key: 'tipo-meio',        label: '2Q C/S Tipo - Meio' },
          { key: 'garden-meio',      label: '2Q C/S Garden - Meio' },
          { key: 'garden-ponta',     label: '2Q C/S Garden - Ponta' }
        ],
        implantacao: { img: 'assets/img/village-gaia/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'tipo-ponta',       img: 'assets/img/village-gaia/plantas/planta-tipo-ponta.jpg',       title: '2Q C/S Tipo - Ponta',   sub: 'Finais 2, 3, 6 e 7 · Andar 1+' },
          { tipo: 'office-tipo-meio', img: 'assets/img/village-gaia/plantas/planta-office-tipo-meio.jpg', title: '1Q Office Tipo - Meio', sub: 'Final 8 · Andar 1 a 5' },
          { tipo: 'tipo-meio',        img: 'assets/img/village-gaia/plantas/planta-tipo-meio.jpg',        title: '2Q C/S Tipo - Meio',    sub: 'Finais 1, 4 e 5 (andar 1+) e Final 8 (andar 6+)' },
          { tipo: 'garden-meio',      img: 'assets/img/village-gaia/plantas/planta-garden-meio.jpg',      title: '2Q C/S Garden - Meio',  sub: 'Finais 1, 4, 5 e 8 · Térreo' },
          { tipo: 'garden-ponta',     img: 'assets/img/village-gaia/plantas/planta-garden-ponta.jpg',     title: '2Q C/S Garden - Ponta', sub: 'Finais 2, 3, 6 e 7 · Térreo' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/village-gaia/galeria/01-fachada.jpg',         title: 'Fachada',            sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/village-gaia/galeria/02-torre.jpg',           title: 'Torre',              sub: 'Perspectiva' },
            { img: 'assets/img/village-gaia/galeria/03-vista-aerea.jpg',     title: 'Vista Aérea',        sub: 'Implantação geral' },
            { img: 'assets/img/village-gaia/galeria/04-piscina.jpg',         title: 'Piscina',            sub: 'Área de lazer' },
            { img: 'assets/img/village-gaia/galeria/05-foodtruck.jpg',       title: 'Food Truck',         sub: 'Convívio' },
            { img: 'assets/img/village-gaia/galeria/06-gourmet.jpg',         title: 'Espaço Gourmet',     sub: 'Convívio' },
            { img: 'assets/img/village-gaia/galeria/07-crossfit.jpg',        title: 'Crossfit',           sub: 'Bem-estar' },
            { img: 'assets/img/village-gaia/galeria/08-quadra.jpg',          title: 'Quadra',             sub: 'Esporte' },
            { img: 'assets/img/village-gaia/galeria/09-playground.jpg',      title: 'Playground',         sub: 'Lazer infantil' },
            { img: 'assets/img/village-gaia/galeria/10-piquenique.jpg',      title: 'Área de Piquenique', sub: 'Convívio' },
            { img: 'assets/img/village-gaia/galeria/11-carshare.jpg',        title: 'Car Share',          sub: 'Mobilidade' },
            { img: 'assets/img/village-gaia/galeria/12-bikeshare.jpg',       title: 'Bike Share',         sub: 'Mobilidade' },
            { img: 'assets/img/village-gaia/galeria/13-petplace.jpg',        title: 'Pet Place',          sub: 'Espaço para pets' },
            { img: 'assets/img/village-gaia/galeria/14-academia.jpg',        title: 'Academia',           sub: 'Bem-estar' },
            { img: 'assets/img/village-gaia/galeria/15-churrasqueira.jpg',   title: 'Churrasqueira',      sub: 'Convívio' },
            { img: 'assets/img/village-gaia/galeria/16-salao-de-festas.jpg', title: 'Salão de Festas',    sub: 'Convívio' },
            { img: 'assets/img/village-gaia/galeria/17-spa-massagem.jpg',    title: 'Spa & Massagem',     sub: 'Bem-estar' },
            { img: 'assets/img/village-gaia/galeria/18-brinquedoteca.jpg',   title: 'Brinquedoteca',      sub: 'Lazer infantil' },
            { img: 'assets/img/village-gaia/galeria/19-minimarket.jpg',      title: 'Minimarket',         sub: 'Comodidade' },
            { img: 'assets/img/village-gaia/galeria/20-cinema.jpg',          title: 'Cinema',             sub: 'Lazer' },
            { img: 'assets/img/village-gaia/galeria/21-pub-de-jogos.jpg',    title: 'Pub de Jogos',       sub: 'Lazer' },
            { img: 'assets/img/village-gaia/galeria/22-cowork.jpg',          title: 'Coworking',          sub: 'Trabalho e estudo' },
            { img: 'assets/img/village-gaia/galeria/23-beauty.jpg',          title: 'Espaço Beauty',      sub: 'Bem-estar' },
            { img: 'assets/img/village-gaia/galeria/24-lavanderia.jpg',      title: 'Lavanderia',         sub: 'Comodidade' },
            { img: 'assets/img/village-gaia/galeria/25-delivery.jpg',        title: 'Espaço Delivery',    sub: 'Comodidade' },
            { img: 'assets/img/village-gaia/galeria/26-lazer.jpg',           title: 'Lazer',              sub: 'Área de lazer' }
          ]
        }, vagasImg: null
      },
      {
        id: 'reserva-direcional-jardim-botanico',
        telaDividida: { simId: 'botanico', cidade: 'Ribeirão Preto', tabela: true },
        sheetName: 'Reserva Direcional Jardim Botânico',
        // unidades escondidas do site (ex.: valor em revisao no Salesforce).
        // Coloque o codigo da unidade (ex.: 'BL02-0107') para esconder; lista vazia = mostra todas.
        unidadesOcultas: [],
        nome: 'Reserva Direcional Jardim Botânico',
        cidade: 'Ribeirão Preto, SP',
        eyebrow: 'Reserva Direcional Jardim Botânico · Ribeirão Preto, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/reserva-direcional-jardim-botanico.pdf',
        titleHtml: 'Reserva Direcional <em>Jardim Botânico</em>',
        sub: 'O seu Direcional no coração da Zona Sul, com o Reserva Jardim Botânico você tem o privilégio de morar em um dos bairros mais bem localizados de Ribeirão Preto. Um condomínio único, idealizado para pessoas que valorizam a exclusividade. Mais do que a localização diferenciada, destaque a segurança de viver em um condomínio fechado e a comodidade de estar próximo a tudo o que mais importa é a possibilidade de descobrir coisas novas, que aumentam a qualidade de vida no dia a dia.',
        heroImg: 'assets/img/jardim-botanico/galeria/01-fachada.jpg',
        heroBlur: true, theme: 'jardim-botanico',
        entrega: '2027-03-31',
        badges: [], pills: [], torres: 3,
        hideVagas: true,
        tipoRule: 'jardim-botanico',
        solNascente: { default: [3, 4, 5, 6] },
        /* maquete 3D (maquete.html), gerada por assets/3d/jardim-botanico/scripts (Y para cima, metros, origem perto do
           centro do lote). Etapa 1 (liberada em 2026-11-14): tres torres (implantacao + plantas tipo), chao lido na implantacao, vagas,
           edificio-garagem (terreo + cobertura) e lazer em volumes. */
        maquete: {
          // true = botao "Maquete 3D" na pagina do empreendimento (false = so por link direto: maquete.html?e=reserva-direcional-jardim-botanico)
          botaoVisivel: true,
          simId: 'botanico',
          modelo: 'assets/3d/jardim-botanico/jardim-botanico.glb?v=2',
          /* fachada de cada unidade em planta (gerada com o modelo): o contorno da selecionada segue a parede */
          contornos: 'assets/3d/jardim-botanico/jardim-botanico-contornos.json?v=1',
          /* ficha tecnica: torres 1 e 2 terreo + 15, torre 3 terreo + 16; 8 por andar; terreo sem o final 01 (hall) */
          grade: { torres: [1, 2, 3], andares: 17, finais: 8,
                   semUnidade: [{ andares: [0], finais: [1] }, { torres: [1, 2], andares: [16] }] },
          /* norte da rosa dos ventos da implantacao (~43 graus a direita do "para cima" da planta) */
          norte: [0.682, -0.731],
          distanciaMax: 420,
          /* lote comprido em x (366 m): garagem a oeste (x ~ -160), avenida e entrada a leste (guarita em (165, 0, -1.8)).
             Torres com o eixo maior em x: T1 (121.5, 0, -2.7), T2 (49.1, 0, -3.6), T3 (-47.3, 0, -4.3); piscina em
             (-2.6, 0, -12.2). x = (px - 7000) / 36,5 e z = (py - 1000) / 36,5 na implantacao */
          cameras: {
            geral:     { pos: [30, 128, 198],  alvo: [0, 6, -4] },
            'torre-1': { pos: [150, 42, 70],   alvo: [121.5, 20, -2.7] },
            'torre-2': { pos: [78, 42, 70],    alvo: [49.1, 20, -3.6] },
            'torre-3': { pos: [-18, 44, 70],   alvo: [-47.3, 21, -4.3] },
            frente:    { pos: [235, 34, 30],   alvo: [140, 14, -4] },
            fundos:    { pos: [-235, 60, 70],  alvo: [-140, 4, -4] },
            lazer:     { pos: [10, 34, 30],    alvo: [-2, 0, -12] },
            portaria:  { pos: [190, 7, 14],    alvo: [163, 3, 3] }
          }
        },
        tipos: [
          { key: 'tipo-ponta',         label: '2Q C/S Tipo - Ponta' },
          { key: 'garden-ponta',       label: '2Q C/S Garden - Ponta' },
          { key: 'office-garden-meio', label: '1Q Office Garden - Meio' },
          { key: 'tipo-meio-pcd',      label: '2Q Tipo - Meio PCD' },
          { key: 'tipo-meio',          label: '2Q C/S Tipo - Meio' },
          { key: 'garden-meio',        label: '2Q C/S Garden - Meio' },
          { key: 'office-tipo-meio',   label: '2Q C/S Office Tipo - Meio' }
        ],
        implantacao: { img: 'assets/img/jardim-botanico/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'tipo-ponta',         img: 'assets/img/jardim-botanico/plantas/planta-tipo-ponta.jpg',         title: '2Q C/S Tipo - Ponta',        sub: 'Finais 2, 3, 6 e 7 · Andar 1+' },
          { tipo: 'garden-ponta',       img: 'assets/img/jardim-botanico/plantas/planta-garden-ponta.jpg',       title: '2Q C/S Garden - Ponta',      sub: 'Finais 2, 3, 6 e 7 · Térreo' },
          { tipo: 'office-garden-meio', img: 'assets/img/jardim-botanico/plantas/planta-office-garden-meio.jpg', title: '1Q Office Garden - Meio',    sub: 'Final 8 · Térreo' },
          { tipo: 'tipo-meio-pcd',      img: 'assets/img/jardim-botanico/plantas/planta-tipo-meio-pcd.jpg',      title: '2Q Tipo - Meio PCD',         sub: 'Unidade adaptada (PcD)' },
          { tipo: 'tipo-meio',          img: 'assets/img/jardim-botanico/plantas/planta-tipo-meio.jpg',          title: '2Q C/S Tipo - Meio',         sub: 'Torres 1 e 2: finais 1 e 5 · Torre 3: finais 1, 4 e 5 · Andar 1+' },
          { tipo: 'garden-meio',        img: 'assets/img/jardim-botanico/plantas/planta-garden-meio.jpg',        title: '2Q C/S Garden - Meio',       sub: 'Torres 1 e 2: final 5 · Torre 3: finais 4 e 5 · Térreo' },
          { tipo: 'office-tipo-meio',   img: 'assets/img/jardim-botanico/plantas/planta-office-tipo-meio.jpg',   title: '2Q C/S Office Tipo - Meio',  sub: 'Torres 1 e 2: finais 4 e 8 · Torre 3: final 8 · Andar 1+' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/jardim-botanico/galeria/01-fachada.jpg',         title: 'Fachada',         sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/jardim-botanico/galeria/02-torre.jpg',           title: 'Torre',           sub: 'Perspectiva' },
            { img: 'assets/img/jardim-botanico/galeria/03-vista-aerea.jpg',     title: 'Vista Aérea',     sub: 'Implantação geral' },
            { img: 'assets/img/jardim-botanico/galeria/04-praca.jpg',           title: 'Praça',           sub: 'Área comum' },
            { img: 'assets/img/jardim-botanico/galeria/05-bech-tennis.jpg',     title: 'Beach Tennis',    sub: 'Esporte' },
            { img: 'assets/img/jardim-botanico/galeria/06-churrasqueira.jpg',   title: 'Churrasqueira',   sub: 'Convívio' },
            { img: 'assets/img/jardim-botanico/galeria/07-quadra.jpg',          title: 'Quadra',          sub: 'Esporte' },
            { img: 'assets/img/jardim-botanico/galeria/08-crossfit.jpg',        title: 'Crossfit',        sub: 'Bem-estar' },
            { img: 'assets/img/jardim-botanico/galeria/09-playground.jpg',      title: 'Playground',      sub: 'Lazer infantil' },
            { img: 'assets/img/jardim-botanico/galeria/10-piscina.jpg',         title: 'Piscina e Solarium', sub: 'Área de lazer' },
            { img: 'assets/img/jardim-botanico/galeria/11-salao-de-festas.jpg', title: 'Salão de Festas', sub: 'Convívio' },
            { img: 'assets/img/jardim-botanico/galeria/12-academia.jpg',        title: 'Academia',        sub: 'Bem-estar' },
            { img: 'assets/img/jardim-botanico/galeria/13-bikeshare.jpg',       title: 'Bike Share',      sub: 'Mobilidade' },
            { img: 'assets/img/jardim-botanico/galeria/14-petplace.jpg',        title: 'Pet Place',       sub: 'Espaço para pets' },
            { img: 'assets/img/jardim-botanico/galeria/15-lazer.jpg',           title: 'Lazer',           sub: 'Área de lazer' },
            { img: 'assets/img/jardim-botanico/galeria/16-happy-hour.jpg',      title: 'Happy Hour',      sub: 'Convívio' }
          ]
        }, vagasImg: null
      },
      {
        id: 'direcional-conquista-clube-ipiranga',
        telaDividida: { simId: 'ipiranga', cidade: 'Ribeirão Preto', tabela: true },
        sheetName: 'Direcional Conquista Clube Ipiranga',
        nome: 'Direcional Conquista Clube Ipiranga',
        cardNome: 'Conquista Clube Ipiranga',
        cidade: 'Ribeirão Preto, SP',
        eyebrow: 'Direcional Conquista Clube Ipiranga · Ribeirão Preto, SP',
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/direcional-conquista-clube-ipiranga.pdf',
        titleHtml: 'Direcional Conquista <em>Clube Ipiranga</em>',
        sub: 'O Conquista Clube Ipiranga reúne tudo o que você precisa para viver com mais conforto e praticidade. Com apartamentos de 2 dormitórios, elevador, lazer completo e uma localização estratégica no coração do Ipiranga, oferece fácil acesso às principais vias, comércios e serviços da cidade. Um empreendimento pensado para quem deseja conquistar o primeiro imóvel com qualidade de vida e excelente potencial de valorização.',
        heroImg: 'assets/img/ipiranga/galeria/01-guarita.jpg',
        heroBlur: true, theme: 'ipiranga',
        entrega: '2028-08-31',
        badges: [], pills: [], torres: 4,
        torresVisiveis: [1, 3], // vendendo apenas Torres 1 e 3 no momento; Torres 2 e 4 ocultas
        hideVagas: true, hideSol: true,
        tipoRule: 'ipiranga',
        /* sol da manha na face de cima da implantacao (finais 04 a 09), pela bussola (norte ~50 graus a oeste) */
        solNascente: { default: [4, 5, 6, 7, 8, 9] },
        /* maquete 3D (maquete.html), gerada por assets/3d/conquista-ipiranga/scripts (Y para cima, metros, origem perto
           do centro do terreno). Etapa 1 (aprovada e liberada em 2026-11-14): 4 torres, implantacao e grade. Etapa 2: lazer mobiliado
           (gourmet sem teto), salas do terreo das torres, iluminacao do condominio a noite, guarita com a placa do logo oficial e o menu de ambientes.
           Sem varanda: a cor de cada unidade vai nas janelas dela. Torres 2 e 4 aparecem "fora de venda" (torresVisiveis). */
        maquete: {
          // true = botao "Maquete 3D" na pagina do empreendimento (false = so por link direto: maquete.html?e=direcional-conquista-clube-ipiranga)
          botaoVisivel: true,
          simId: 'ipiranga',
          modelo: 'assets/3d/conquista-ipiranga/ipiranga.glb?v=6',
          /* fachada de cada unidade em planta (gerada com o modelo): o contorno da selecionada segue a parede */
          contornos: 'assets/3d/conquista-ipiranga/ipiranga-contornos.json?v=1',
          /* FAQ: terreo + 6, 12 por andar; no terreo o lugar do final 12 e o espaco comum (happy hour, coworking,
             brinquedoteca, mini market) */
          grade: { torres: [1, 2, 3, 4], andares: 7, finais: 12,
                   semUnidade: [{ andares: [0], finais: [12] }] },
          /* norte da rosa dos ventos da implantacao (~50 graus a oeste do "para cima" da planta); janelas na fachada */
          norte: [-0.766, -0.643],
          ateFachada: 0.35,
          /* torres com o eixo maior em x: T1 (42.3, 0, -7.0), T2 (42.3, 0, -25.5), T3 (-39.0, 0, -3.6) e
             T4 (-48.0, 0, -20.6), as duas ultimas giradas 11,3 graus. Rua Itajuba a leste (x ~ 80), guarita em (68.4, 0, 7.1),
             piscina em (19, 0, 28.5) */
          cameras: {
            geral:     { pos: [60, 120, 150],  alvo: [-4, 4, 2] },
            'torre-1': { pos: [62, 30, 48],    alvo: [42.3, 9, -7.0] },
            'torre-2': { pos: [64, 32, -72],   alvo: [42.3, 9, -25.5] },
            'torre-3': { pos: [-22, 30, 46],   alvo: [-39.0, 9, -3.6] },
            'torre-4': { pos: [-66, 32, -66],  alvo: [-48.0, 9, -20.6] },
            frente:    { pos: [128, 28, 4],    alvo: [20, 10, -6] },
            fundos:    { pos: [-30, 48, -112], alvo: [0, 8, -8] },
            lazer:     { pos: [2, 30, 58],     alvo: [16, 0, 28] },
            portaria:  { pos: [92, 7, 17],     alvo: [68.4, 2, 7] }
          },
          /* x = (px - 1900) * 0,0452 e z = (py - 1000) * 0,0452 na implantacao */
          ambientes: [
            { id: 'piscina',    nome: 'Piscina',        pos: [5, 12, 21],      alvo: [18, 0, 30] },
            { id: 'gourmet',    nome: 'Varanda gourmet', pos: [-23, 11, 23],   alvo: [-12.5, 0, 28.5] },
            { id: 'playground', nome: 'Playground',     pos: [4, 12, 39],      alvo: [0.8, 0, 28.5] },
            { id: 'fitness',    nome: 'Fitness',        pos: [17, 6, 15.5],    alvo: [16.8, 0.5, 23.5] },
            { id: 'petplace',   nome: 'Pet place',      pos: [-13, 10, 12],    alvo: [-13, 0, 1.9] },
            { id: 'bicicletario', nome: 'Bicicletário', pos: [-49, 12, 1],     alvo: [-57.6, 0, -10] },
            { id: 'guarita',    nome: 'Guarita',        pos: [80, 2.6, 14],    alvo: [69.5, 1.5, 7.3] },
            /* terreo das torres (no lugar do final 12), vistos pela vitrine do bloco da frente */
            { id: 'happyhour',  nome: 'Espaço happy hour', pos: [35.7, 1.8, 1.4],   alvo: [33.7, 0.9, -4.8] },
            { id: 'coworking',  nome: 'Coworking e reels', pos: [35.7, 1.8, -17.1], alvo: [33.7, 0.9, -23.3] },
            { id: 'brinquedoteca', nome: 'Brinquedoteca',  pos: [-43.8, 1.8, 5.9],  alvo: [-47.0, 0.9, 0.2] },
            { id: 'minimarket', nome: 'Mini market',       pos: [-52.8, 1.8, -11.0], alvo: [-56.0, 0.9, -16.7] }
          ]
        },
        tipos: [
          { key: 'tipo-meio',            label: '2Q Tipo - Meio' },
          { key: 'tipo-ponta',           label: '2Q Tipo - Ponta' },
          { key: 'garden-ponta',         label: '2Q Garden - Ponta' },
          { key: 'garden-meio',          label: '2Q Garden - Meio' },
          { key: 'garden-meio-adaptado', label: '2Q Garden - Meio Adaptado' }
        ],
        implantacao: { img: 'assets/img/ipiranga/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'tipo-meio',            img: 'assets/img/ipiranga/plantas/planta-tipo-meio.jpg',            title: '2Q Tipo - Meio',            sub: 'Finais 1, 2, 5, 6, 7, 8, 11 e 12 · Andar 1+' },
          { tipo: 'tipo-ponta',           img: 'assets/img/ipiranga/plantas/planta-tipo-ponta.jpg',           title: '2Q Tipo - Ponta',           sub: 'Finais 3, 4, 9 e 10 · Andar 1+' },
          { tipo: 'garden-ponta',         img: 'assets/img/ipiranga/plantas/planta-garden-ponta.jpg',         title: '2Q Garden - Ponta',         sub: 'Finais 3, 4, 9 e 10 · Térreo' },
          { tipo: 'garden-meio',          img: 'assets/img/ipiranga/plantas/planta-garden-meio.jpg',          title: '2Q Garden - Meio',          sub: 'Térreo · Finais de meio' },
          { tipo: 'garden-meio-adaptado', img: 'assets/img/ipiranga/plantas/planta-garden-meio-adaptado.jpg', title: '2Q Garden - Meio Adaptado', sub: 'Térreo · Unidade adaptada (PcD)' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/ipiranga/galeria/01-guarita.jpg',           title: 'Guarita',           sub: 'Acesso e segurança' },
            { img: 'assets/img/ipiranga/galeria/02-piscina.jpg',           title: 'Piscina',           sub: 'Área de lazer' },
            { img: 'assets/img/ipiranga/galeria/03-fitness.jpg',           title: 'Fitness',           sub: 'Bem-estar' },
            { img: 'assets/img/ipiranga/galeria/04-playground.jpg',        title: 'Playground',        sub: 'Lazer infantil' },
            { img: 'assets/img/ipiranga/galeria/05-brinquedoteca.jpg',     title: 'Brinquedoteca',     sub: 'Lazer infantil' },
            { img: 'assets/img/ipiranga/galeria/06-area-gourmet.jpg',      title: 'Área Gourmet',      sub: 'Convívio' },
            { img: 'assets/img/ipiranga/galeria/07-espaco-happy-hour.jpg', title: 'Espaço Happy Hour', sub: 'Convívio' },
            { img: 'assets/img/ipiranga/galeria/08-mini-mercado.jpg',      title: 'Mini Mercado',      sub: 'Comodidade' },
            { img: 'assets/img/ipiranga/galeria/09-coworking.jpg',         title: 'Coworking',         sub: 'Trabalho e estudo' },
            { img: 'assets/img/ipiranga/galeria/10-pet-place.jpg',         title: 'Pet Place',         sub: 'Espaço para pets' },
            { img: 'assets/img/ipiranga/galeria/11-bicicletario.jpg',      title: 'Bicicletário',      sub: 'Mobilidade' },
            { img: 'assets/img/ipiranga/galeria/12-vista-aerea.jpg',       title: 'Vista Aérea',       sub: 'Perspectiva do empreendimento' }
          ]
        }, vagasImg: null
      },
      {
        id: 'conquista-horizonte',
        telaDividida: { simId: 'conquista-horizonte', cidade: 'Ribeirão Preto', semFinanciamento: true },
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/conquista-horizonte.pdf',
        sheetName: 'Conquista Horizonte',
        abaGid: 449002, // aba "Conquista Horizonte" da planilha: unidades proprias + retomadas do BNDU
        nome: 'Conquista Horizonte',
        cidade: 'Ribeirão Preto, SP',
        eyebrow: 'Conquista Horizonte · Ribeirão Preto, SP',
        titleHtml: 'Conquista <em>Horizonte</em>',
        sub: 'Apartamentos de 2 dormitórios prontos para morar no bairro planejado Reserva Macaúba, em Ribeirão Preto, com piscina adulto e infantil, churrasqueiras, salões de festas e quadra gramada.',
        heroImg: 'assets/img/conquista-horizonte/galeria/01-fachada.jpg',
        theme: 'ipiranga', // azul Conquista
        prontoMorar: true, // selo em destaque no card da home
        badges: ['Pronto para morar', 'Reserva Macaúba'],
        pills: [
          { num: '448', lbl: 'Unidades<br>totais' },
          { num: '10', lbl: 'Blocos<br>residenciais' },
          { num: '2', lbl: 'Dormitórios' },
          { num: 'T+3', lbl: 'Térreo e<br>3 andares' }
        ],
        torres: 10,
        hideVagas: true, hideSol: true,
        semTabelaDireta: true, // so esta no simulador associativo: sem atalho para o de tabela direta
        foraDasVisitas: true, // a recepcao so aceita os da lista de docs/apps-script-visitas.gs
        tipoRule: 'conquista-macauba', blocosDe8: [3, 4], // blocos com 8 finais por andar (os demais tem 12)
        tipos: [
          { key: 'tipo-meio', label: '2Q Tipo - Meio' },
          { key: 'tipo-ponta', label: '2Q Tipo - Ponta' },
          { key: 'garden-meio', label: '2Q Garden - Meio' },
          { key: 'garden-ponta', label: '2Q Garden - Ponta' },
          { key: 'terreo-meio', label: '2Q Térreo - Meio' },
          { key: 'terreo-ponta', label: '2Q Térreo - Ponta' },
          { key: 'pcd', label: '2Q PCD' }
        ],
        implantacao: { img: 'assets/img/conquista-horizonte/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'tipo-meio', img: 'assets/img/conquista-horizonte/plantas/planta-tipo-meio.jpg', title: '2Q Tipo - Meio', sub: '43 m² · Finais 1, 2, 5, 6, 7, 8, 11 e 12 (blocos 3 e 4: 1, 4, 5 e 8)' },
          { tipo: 'tipo-ponta', img: 'assets/img/conquista-horizonte/plantas/planta-tipo-ponta.jpg', title: '2Q Tipo - Ponta', sub: '43 m² · Finais 3, 4, 9 e 10 (blocos 3 e 4: 2, 3, 6 e 7)' },
          { tipo: 'garden-meio', img: 'assets/img/conquista-horizonte/plantas/planta-garden-meio.jpg', title: '2Q Garden - Meio', sub: 'Térreo com quintal · Finais de meio' },
          { tipo: 'garden-ponta', img: 'assets/img/conquista-horizonte/plantas/planta-garden-ponta.jpg', title: '2Q Garden - Ponta', sub: 'Térreo com quintal · Finais de ponta' },
          { tipo: 'pcd', img: 'assets/img/conquista-horizonte/plantas/planta-pcd.jpg', title: '2Q PCD', sub: 'Unidade adaptada (PcD)' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/conquista-horizonte/galeria/01-fachada.jpg', title: 'Fachada', sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/conquista-horizonte/galeria/02-piscina.jpg', title: 'Piscina', sub: 'Adulto e infantil' },
            { img: 'assets/img/conquista-horizonte/galeria/03-quadra-gramada.jpg', title: 'Quadra Gramada', sub: 'Com rede para vôlei' },
            { img: 'assets/img/conquista-horizonte/galeria/04-playground.jpg', title: 'Playground', sub: 'Lazer infantil' },
            { img: 'assets/img/conquista-horizonte/galeria/05-salao-de-festas.jpg', title: 'Salão de Festas', sub: 'Convívio' },
            { img: 'assets/img/conquista-horizonte/galeria/06-churrasqueira.jpg', title: 'Churrasqueira', sub: 'Convívio' },
            { img: 'assets/img/conquista-horizonte/galeria/07-espaco-bem-estar.jpg', title: 'Espaço Bem-Estar', sub: 'Descanso' },
            { img: 'assets/img/conquista-horizonte/galeria/08-espaco-happy-hour.jpg', title: 'Espaço Happy Hour', sub: 'Convívio' },
            { img: 'assets/img/conquista-horizonte/galeria/09-espaco-funcional.jpg', title: 'Espaço Funcional', sub: 'Treino ao ar livre' },
            { img: 'assets/img/conquista-horizonte/galeria/10-espaco-pet.jpg', title: 'Espaço Pet', sub: 'Espaço para pets' },
            { img: 'assets/img/conquista-horizonte/galeria/11-bicicletario.jpg', title: 'Bicicletário', sub: 'Com bike sharing e oficina' },
            { img: 'assets/img/conquista-horizonte/galeria/12-living.jpg', title: 'Living', sub: 'Sugestão de decoração' }
          ]
        }, vagasImg: null
      },
      {
        id: 'conquista-macauba',
        telaDividida: { simId: 'conquista-macauba', cidade: 'Ribeirão Preto', semFinanciamento: true },
        book: 'https://github.com/gianluccavp-alt/Portal-do-Corretor/releases/download/books-v1/conquista-macauba.pdf',
        sheetName: 'Conquista Macaúba',
        abaGid: 449001, // aba "Conquista Macaúba" da planilha: unidades proprias + retomadas do BNDU
        nome: 'Conquista Macaúba',
        cidade: 'Ribeirão Preto, SP',
        eyebrow: 'Conquista Macaúba · Ribeirão Preto, SP',
        titleHtml: 'Conquista <em>Macaúba</em>',
        sub: 'Apartamentos de 2 dormitórios prontos para morar no bairro Reserva Macaúba, em Ribeirão Preto, com salão de festas, churrasqueiras, redário, espaço pet e playground.',
        heroImg: 'assets/img/conquista-macauba/galeria/01-fachada.jpg',
        theme: 'ipiranga', // azul Conquista
        prontoMorar: true, // selo em destaque no card da home
        badges: ['Pronto para morar', 'Reserva Macaúba'],
        pills: [
          { num: '464', lbl: 'Unidades<br>totais' },
          { num: '10', lbl: 'Blocos<br>residenciais' },
          { num: '2', lbl: 'Dormitórios' },
          { num: 'T+3', lbl: 'Térreo e<br>3 andares' }
        ],
        torres: 10,
        hideVagas: true, hideSol: true,
        semTabelaDireta: true, // so esta no simulador associativo: sem atalho para o de tabela direta
        foraDasVisitas: true, // a recepcao so aceita os da lista de docs/apps-script-visitas.gs
        tipoRule: 'conquista-macauba', blocosDe8: [1], // blocos com 8 finais por andar (os demais tem 12)
        tipos: [
          { key: 'tipo-meio', label: '2Q Tipo - Meio' },
          { key: 'tipo-ponta', label: '2Q Tipo - Ponta' },
          { key: 'terreo-meio', label: '2Q Térreo - Meio' },
          { key: 'terreo-ponta', label: '2Q Térreo - Ponta' },
          { key: 'pcd', label: '2Q PCD' }
        ],
        implantacao: { img: 'assets/img/conquista-macauba/plantas/implantacao.jpg', legenda: [] },
        plantas: [
          { tipo: 'tipo-meio', img: 'assets/img/conquista-macauba/plantas/planta-tipo-meio.jpg', title: '2Q Tipo - Meio', sub: '43,45 m² · Finais 1, 2, 5, 6, 7, 8, 11 e 12 (bloco 1: 1, 4, 5 e 8)' },
          { tipo: 'tipo-ponta', img: 'assets/img/conquista-macauba/plantas/planta-tipo-ponta.jpg', title: '2Q Tipo - Ponta', sub: '43,16 m² · Finais 3, 4, 9 e 10 (bloco 1: 2, 3, 6 e 7)' },
          { tipo: 'pcd', img: 'assets/img/conquista-macauba/plantas/planta-pcd-2.jpg', title: '2Q PCD - Opção 2', sub: '43,45 m² · Unidade adaptada (PcD)' },
          { tipo: 'pcd', img: 'assets/img/conquista-macauba/plantas/planta-pcd-3.jpg', title: '2Q PCD - Opção 3', sub: '43,45 m² · Unidade adaptada (PcD)' }
        ],
        galeria: {
          heroImg: null, heroTitle: '', heroSub: '',
          items: [
            { img: 'assets/img/conquista-macauba/galeria/01-fachada.jpg', title: 'Fachada', sub: 'Perspectiva do empreendimento' },
            { img: 'assets/img/conquista-macauba/galeria/02-guarita.jpg', title: 'Guarita', sub: 'Acesso e segurança' },
            { img: 'assets/img/conquista-macauba/galeria/03-salao-de-festas.jpg', title: 'Salão de Festas', sub: 'Convívio' },
            { img: 'assets/img/conquista-macauba/galeria/04-churrasqueira.jpg', title: 'Churrasqueira', sub: 'Convívio' },
            { img: 'assets/img/conquista-macauba/galeria/05-area-de-picnic.jpg', title: 'Área de Picnic', sub: 'Convívio' },
            { img: 'assets/img/conquista-macauba/galeria/06-playground.jpg', title: 'Playground', sub: 'Lazer infantil' },
            { img: 'assets/img/conquista-macauba/galeria/07-espaco-de-jogos.jpg', title: 'Espaço de Jogos', sub: 'Lazer' },
            { img: 'assets/img/conquista-macauba/galeria/08-espaco-pet.jpg', title: 'Espaço Pet', sub: 'Espaço para pets' },
            { img: 'assets/img/conquista-macauba/galeria/09-fitness-descoberto.jpg', title: 'Fitness Descoberto', sub: 'Bem-estar' },
            { img: 'assets/img/conquista-macauba/galeria/10-redario.jpg', title: 'Redário', sub: 'Descanso' },
            { img: 'assets/img/conquista-macauba/galeria/11-bicicletario.jpg', title: 'Bicicletário', sub: 'Mobilidade' },
            { img: 'assets/img/conquista-macauba/galeria/12-living.jpg', title: 'Living', sub: 'Sugestão de decoração' }
          ]
        }, vagasImg: null
      }
    ]
  },
  {
    id: 'sorocaba',
    name: 'Sorocaba',
    uf: 'SP',
    foto: 'assets/img/cidades/sorocaba.webp',
    empreendimentos: [
      {
        id: 'conquista-vila-da-mata',
        telaDividida: { simId: 'vila-da-mata', cidade: 'Sorocaba' },
        sheetName: 'Conquista Vila da Mata',
        nome: 'Conquista Vila da Mata',
        cidade: 'Sorocaba, SP',
        eyebrow: 'Conquista Vila da Mata · Sorocaba, SP',
        titleHtml: 'Conquista <em>Vila da Mata</em>',
        sub: 'Empreendimento Conquista Vila da Mata em Sorocaba.',
        heroImg: 'assets/img/conquista-vila-da-mata/fachada.jpg', badges: [], pills: [], torres: 2,
        implantacao: { img: null, legenda: [] }, plantas: [],
        galeria: { heroImg: null, heroTitle: '', heroSub: '', items: [] }, vagasImg: null
      }
    ]
  }
];

/* helpers de lookup */
window.findEmpreendimento = function (empId) {
  for (var c = 0; c < window.CITIES.length; c++) {
    var list = window.CITIES[c].empreendimentos;
    for (var e = 0; e < list.length; e++) {
      if (list[e].id === empId) {
        var obj = list[e];
        obj._city = window.CITIES[c].name;
        obj._cityId = window.CITIES[c].id;
        obj._uf = window.CITIES[c].uf;
        return obj;
      }
    }
  }
  return null;
};

/* ---------- Pendencias de Vendas (/pendencias-vendas) ----------
   URL .../exec do Web App do Apps Script da planilha de vendas
   (docs/apps-script-pendencias.gs). A SENHA NAO FICA AQUI: fica so no
   Apps Script (Script Property PENDENCIAS_SENHA).
   Vazio = modo demonstracao (dados ficticios de tests/fixtures/vendas.json,
   nada e gravado). Com URL preenchida, ?demo=1 na pagina forca o modo demo. */
window.PENDENCIAS_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbz7Y6xNjbQV21lpqvP1IpX2m1LDqyo0okxD_DKqj8ajbVVuXNUhu9bkWQMo37eEMpRy/exec';

/* ---------- Visitas da Recepcao (/visitas-recepcao e /visitas-recepcao-adm) ----------
   URL .../exec do Web App do Apps Script da planilha de visitas
   (docs/apps-script-visitas.gs). A SENHA DO DASHBOARD NAO FICA AQUI:
   fica so no Apps Script (Script Property VISITAS_SENHA).
   Vazio = modo demonstracao (dados ficticios na memoria da aba, nada e
   gravado). Com URL preenchida, ?demo=1 na pagina forca o modo demo. */
window.VISITAS_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzmOPIHUN6Nl5EYmH_htPcpFveqfS2UYfZ4yaAb5mV-BC2KtqBeYORc6OJvWV9zUB8/exec';

/* ---------- Resultado do mes (/resultado-mes) ----------
   URL .../exec do Web App de docs/apps-script-resultado-mes.gs (projeto
   Apps Script da planilha RELATORIO VENDAS 2.0). A senha fica no Apps
   Script, nunca aqui. Vazio + localhost = modo demonstracao com
   dados-locais/resultado-mes.json. */
window.RESULTADO_MES_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwOijOp42t6zr9rp27xgGgHuZ7kZ24HueTprKT4aLuhuJr-Q2qSVI4pCU2A5LFdNy0/exec';
