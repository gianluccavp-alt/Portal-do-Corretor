/* ============================================================
   DOCUMENTACAO DO CLIENTE - worker de leitura (PaddleOCR)
   ------------------------------------------------------------
   Modulo que roda fora da tela: recebe a pagina em cinza e devolve
   as linhas com a confianca de cada uma. Usa os modelos oficiais
   PP-OCRv5 no ONNX Runtime, sem o SDK (que exige 'unsafe-eval').
   A politica de seguranca dele vem do cabecalho em vercel.json.
   ============================================================ */
import './documentacao-ocr.js';
import * as ort from './vendor/paddleocr/ort.wasm.min.mjs';

const O = self.DocOcr;
const PASTA = new URL('./vendor/paddleocr/', import.meta.url);
const LADO_DET = 1280; // medido em 2026-12-23: 960 errou uma data e nao foi mais rapido
const ALTURA = 48;

ort.env.logLevel = 'error';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = PASTA.href;

let pronto = null;
function preparar() {
  if (!pronto) pronto = (async () => {
    const baixar = async (nome) => {
      const r = await fetch(new URL(nome, PASTA));
      if (!r.ok) throw new Error('falha ao carregar ' + nome);
      return r;
    };
    const abrir = async (nome) => ort.InferenceSession.create(new Uint8Array(await (await baixar(nome)).arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
    const dic = await (await baixar('dicionario.json')).json();
    return { det: await abrir('det.onnx'), rec: await abrir('rec.onnx'), dic: dic.concat(' ') };
  })();
  return pronto;
}

async function rodar(sessao, dados, dims) {
  const r = await sessao.run({ [sessao.inputNames[0]]: new ort.Tensor('float32', dados, dims) });
  return r[sessao.outputNames[0]];
}

// reduz para o detector em multiplos de 32 e devolve as caixas no tamanho original
async function detectar(m, img) {
  const esc = Math.min(1, LADO_DET / Math.max(img.largura, img.altura));
  const l = Math.max(32, Math.round(img.largura * esc / 32) * 32), a = Math.max(32, Math.round(img.altura * esc / 32) * 32);
  const rgba = new ImageData(img.largura, img.altura), n = l * a, t = new Float32Array(3 * n);
  new Uint32Array(rgba.data.buffer).forEach((_, i, v) => { v[i] = 0xff000000 | img.cinza[i] * 0x10101; });
  const de = new OffscreenCanvas(img.largura, img.altura), para = new OffscreenCanvas(l, a);
  de.getContext('2d').putImageData(rgba, 0, 0);
  const ctx = para.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(de, 0, 0, l, a);
  const d = ctx.getImageData(0, 0, l, a).data;
  const media = [0.485, 0.456, 0.406], desvio = [0.229, 0.224, 0.225];
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) t[k * n + i] = (d[i * 4] / 255 - media[k]) / desvio[k];
  const s = await rodar(m.det, t, [1, 3, a, l]), A = s.dims[2], L = s.dims[3];
  const ex = img.largura / L, ey = img.altura / A;
  return O.caixas(s.data, L, A).map((r) => ({ cx: r.cx * ex, cy: r.cy * ey, u: r.u, v: r.v, w: r.w * ex, h: r.h * ey }));
}

// amostra bilinear
function ponto(img, x, y) {
  const l = img.largura, a = img.altura, c = img.cinza;
  x = Math.max(0, Math.min(l - 1.001, x)); y = Math.max(0, Math.min(a - 1.001, y));
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * l + x0, dx = l > 1 ? 1 : 0, dy = a > 1 ? l : 0;
  return (c[i] * (1 - fx) + c[i + dx] * fx) * (1 - fy) + (c[i + dy] * (1 - fx) + c[i + dy + dx] * fx) * fy;
}

async function reconhecer(m, img, r) {
  let { u, v, w, h } = r;
  if (O.emPe(r)) { [u, v] = [v, [-u[0], -u[1]]]; [w, h] = [h, w]; }
  const util = Math.max(1, Math.min(3200, Math.ceil(ALTURA * w / h))), L = Math.ceil(util / 32) * 32, n = ALTURA * L;
  const t = new Float32Array(3 * n), k = Math.max(1, Math.round(h / ALTURA));
  for (let y = 0; y < ALTURA; y++) for (let x = 0; x < util; x++) {
    let s = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const p = ((x + (i + 0.5) / k) / util - 0.5) * w, q = ((y + (j + 0.5) / k) / ALTURA - 0.5) * h;
      s += ponto(img, r.cx + p * u[0] + q * v[0], r.cy + p * u[1] + q * v[1]);
    }
    t[y * L + x] = s / (k * k) / 127.5 - 1;
  }
  t.copyWithin(n, 0, n); t.copyWithin(2 * n, 0, n); // os tres canais sao o mesmo cinza
  const o = await rodar(m.rec, t, [1, 3, ALTURA, L]);
  return { cx: r.cx, cy: r.cy, w: r.w, h: r.h, u: r.u, ...O.decodificar(o.data, o.dims[1], o.dims[2], m.dic) };
}

self.onmessage = async (e) => {
  const { id, img } = e.data;
  try {
    const m = await preparar();
    if (!img) return self.postMessage({ id, ok: true });
    const itens = [];
    for (const r of await detectar(m, img)) itens.push(await reconhecer(m, img, r));
    self.postMessage({ id, ok: true, ...O.linhasPaddle(itens) });
  } catch (x) {
    self.postMessage({ id, ok: false, erro: String(x && x.message || x) });
  }
};
