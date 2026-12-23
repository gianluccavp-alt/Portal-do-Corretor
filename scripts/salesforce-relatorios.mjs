#!/usr/bin/env node
/* Gera dados-locais/resultado-mes.json (modo ?demo do /resultado-mes) com as MESMAS
 * consultas SOQL do Apps Script (docs/apps-script-vendas-salesforce.gs): vendas da
 * regional inteira (SPC, SPI e RJ) e envios D4Sign. Nao roda relatorio do Salesforce,
 * entao nao gasta a cota de 500 execucoes por hora da empresa.
 *
 * Uso:  node scripts/salesforce-relatorios.mjs [arquivo-saida.json]
 * Le as credenciais do .env (SALESFORCE_INSTANCE_URL, SALESFORCE_SESSION_ID).
 * Para renovar a sessao: ./scripts/salesforce-login.sh
 * O arquivo tem nomes de clientes: fica em dados-locais/, fora do git.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function lerEnv(arquivo) {
  const env = {};
  for (const l of fs.readFileSync(arquivo, 'utf8').split('\n')) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

/** As consultas e colunas vem do proprio .gs, para o demo nunca divergir da carga real. */
export function carregarGs() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'docs/apps-script-vendas-salesforce.gs'), 'utf8'), ctx);
  return ctx;
}

export function criarCliente(env) {
  const base = `${env.SALESFORCE_INSTANCE_URL.replace(/\/$/, '')}/services/data/${env.SALESFORCE_API_VERSION || 'v62.0'}`;
  const headers = { Authorization: `Bearer ${env.SALESFORCE_SESSION_ID}` };
  async function chamar(caminho) {
    const r = await fetch(base + caminho, { headers });
    const j = await r.json();
    if (r.status === 401) throw new Error('Sessao do Salesforce expirada. Rode ./scripts/salesforce-login.sh');
    if (!r.ok) throw new Error(`Salesforce ${r.status}: ${JSON.stringify(j).slice(0, 400)}`);
    return j;
  }
  return {
    /** SOQL com todas as paginas; confere a contagem como o .gs. */
    async consultar(soql) {
      let pagina = await chamar('/query?q=' + encodeURIComponent(soql));
      const registros = [...pagina.records];
      while (!pagina.done) {
        pagina = await chamar(pagina.nextRecordsUrl.replace(/^\/services\/data\/v[\d.]+/, ''));
        registros.push(...pagina.records);
      }
      if (registros.length !== pagina.totalSize) throw new Error(`Consulta veio com ${registros.length} e o Salesforce informa ${pagina.totalSize}.`);
      return registros;
    }
  };
}

export async function puxarTodos(sf, gs, log = () => {}) {
  const abas = [];
  for (const rel of gs.CONFIG.relatorios.filter((r) => r.vendas)) {
    const regs = await sf.consultar(gs.vendasSoql_(rel.vendas));
    abas.push({ aba: rel.aba, cabecalho: gs.VENDAS_COLUNAS.map((c) => c[0]), linhas: gs.linhasVendas_(regs) });
    log(`${rel.aba}: ${regs.length} OPs`);
  }
  const d4 = gs.D4SIGN_COLUNAS;
  const regs = await sf.consultar('SELECT ' + d4.map((c) => c[1]).join(', ') +
    " FROM Documento_Enviado__c WHERE Template__r.Name LIKE '%PCV%' AND " + gs.D4SIGN_REGIONAIS);
  abas.push({ aba: 'Envios D4Sign', cabecalho: d4.map((c) => c[0]), linhas: regs.map((r) => d4.map((c) => gs.campo_(r, c[1]))) });
  log(`Envios D4Sign: ${regs.length} documentos`);
  // as cotacoes ficam fora: o demo trata toda aba que nao e D4Sign como aba de vendas
  return JSON.parse(JSON.stringify(abas)); // tira os arrays do contexto vm
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sf = criarCliente(lerEnv(path.join(RAIZ, '.env')));
  const t0 = Date.now();
  const abas = await puxarTodos(sf, carregarGs(), console.log);
  const saida = process.argv[2] || path.join(RAIZ, 'dados-locais/resultado-mes.json');
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  fs.writeFileSync(saida, JSON.stringify({ atualizadoEm: new Date().toISOString(), abas }));
  console.log(`gravado em ${saida} em ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
