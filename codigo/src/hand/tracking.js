// Rastreamento da mão com MediaPipe. Para testes automáticos existe uma "porta":
// @imports-begin
import { MOBILE } from '../config.js';
import { S } from '../state.js';
import { settings } from '../core/settings.js';
// @imports-end
// se window.__fakeLandmarks existir, ela fornece os pontos no lugar da câmera.
//
// v24.3 — POR QUE O JOGO FICAVA LENTO COM A CÂMERA
// A detecção da mão (detectForVideo) é pesada: 10 a 30 ms por quadro no celular. Ela rodava na
// MESMA linha de execução (thread) que desenha o jogo, ~30 vezes por segundo. Cada detecção
// "congelava" o desenho; o FPS caía abaixo de 28 e o ajuste automático baixava a resolução e
// desligava efeitos. Por isso: sem câmera, liso e bonito; com câmera, feio e travado.
//
// A CORREÇÃO
// 1) Web Worker: a detecção agora roda numa segunda thread. O jogo só tira uma "foto" do vídeo
//    (createImageBitmap, ~1 ms), manda para o worker e continua desenhando. A resposta chega
//    um pouquinho depois e é usada no quadro seguinte.
// 2) Ritmo fixo: no máximo 25 leituras por segundo no celular (30 no PC), e nunca duas ao
//    mesmo tempo. A mão não precisa de mais que isso para os gestos.
// 3) Imagem menor: o MediaPipe reduz tudo para ~200 px por dentro; mandar 640×480 era desperdício.
// Se o worker não funcionar no aparelho (navegador antigo), volta sozinho para o jeito antigo.
//
// Robustez: em alguns celulares o MediaPipe trava com erro interno (ex.: "ROI width and
// height must be > 0"). Quando isso acontece, recriamos o rastreador; se falhar de novo,
// trocamos a placa de vídeo (GPU) pelo processador (CPU), que é mais compatível.
const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const video = document.getElementById('cam');
const GAP = MOBILE ? 30 : 0; // ms mínimos entre leituras (PC: toda imagem nova da câmera)
let primaryX = null;
let landmarker = null, files = null, HL = null, delegate = 'GPU', failures = 0, rebuilding = false, lastTs = 0, lastSend = 0, lastVideo = -1;
export const tracking = { status: '', rate: 0, delegate: 'GPU', mode: 'main', latency: 0 };
let reads = 0, rateT = performance.now();
function countRead() { reads++; const n = performance.now(); if (n - rateT > 1000) { tracking.rate = reads * 1000 / (n - rateT); reads = 0; rateT = n; } tracking.delegate = delegate; }

// ---------- worker (segunda thread) ----------
// Worker "clássico" (não módulo) porque o MediaPipe usa importScripts para carregar o wasm,
// e importScripts não existe em worker de módulo. O código vai num Blob: não precisa de arquivo extra.
const WORKER_SRC = `
let lm = null;
async function make(v, files, d) {
  return v.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: d.model, delegate: d.delegate }, runningMode: 'VIDEO', numHands: 2 });
}
self.onmessage = async e => {
  const d = e.data;
  if (d.init) {
    try {
      const v = await import(d.base + '/vision_bundle.mjs');
      const files = await v.FilesetResolver.forVisionTasks(d.base + '/wasm');
      let del = d.delegate;
      try { lm = await make(v, files, { ...d, delegate: del }); } catch (err) { if (del === 'CPU') throw err; del = 'CPU'; lm = await make(v, files, { ...d, delegate: del }); }
      self.postMessage({ ready: true, delegate: del });
    } catch (err) { self.postMessage({ error: String(err && err.message || err) }); }
    return;
  }
  if (d.frame) {
    try { const r = lm.detectForVideo(d.frame, d.ts); self.postMessage({ res: r.landmarks, ts: d.ts }); }
    catch (err) { self.postMessage({ fail: String(err && err.message || err), ts: d.ts }); }
    finally { d.frame.close(); }
  }
};`;
const W = { w: null, busy: false, ready: false, last: null, sentAt: 0, fails: 0 };
function startWorker() {
  return new Promise((resolve, reject) => {
    if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas) return reject(new Error('sem worker'));
    let w;
    try { w = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))); } catch (err) { return reject(err); }
    const to = setTimeout(() => { w.terminate(); reject(new Error('worker demorou')); }, 25000);
    w.onerror = err => { clearTimeout(to); w.terminate(); reject(new Error(err.message || 'erro no worker')); };
    w.onmessage = e => {
      const d = e.data;
      if (d.ready) { clearTimeout(to); delegate = d.delegate; W.w = w; W.ready = true; w.onmessage = onWorker; w.onerror = () => fallBack('erro no worker'); resolve(); }
      else if (d.error) { clearTimeout(to); w.terminate(); reject(new Error(d.error)); }
    };
    w.postMessage({ init: true, base: BASE, model: MODEL, delegate });
  });
}
// v24.4: o worker só vale a pena se for RÁPIDO. Em alguns aparelhos a placa de vídeo não funciona
// dentro do worker e ele cai para o processador (CPU): cada leitura demora 60-150 ms e a mão do jogo
// fica atrasada e aos pulos. Medimos a demora média; se passar do limite (ou se estiver em CPU),
// trocamos para o modo antigo, que nesses aparelhos usa a GPU, e lembramos a escolha.
let reads2 = 0;
function onWorker(e) {
  const d = e.data; W.busy = false;
  if (d.res) {
    W.last = d.res; W.fails = 0; countRead();
    const lat = performance.now() - W.sentAt; tracking.latency = tracking.latency ? tracking.latency * .85 + lat * .15 : lat;
    if (++reads2 === 30 && (tracking.latency > 55 || delegate === 'CPU')) { try { localStorage.setItem('reino-track', 'main'); } catch { /* sem armazenamento */ } fallBack(`lento (${Math.round(tracking.latency)} ms, ${delegate})`); }
  }
  else if (d.fail && ++W.fails >= 3) fallBack(d.fail);
}
// o worker falhou de vez: volta para a detecção na thread principal (jeito antigo)
async function fallBack(why) {
  console.warn('worker da mão falhou, voltando ao modo antigo:', why);
  try { W.w?.terminate(); } catch { /* já fechado */ }
  W.w = null; W.ready = false; W.busy = false; tracking.mode = 'main';
  try { await loadMain(); } catch (err) { tracking.status = 'Rastreamento indisponível: ' + err.message; }
}
function sendFrame(now) {
  if (W.busy || now - lastSend < GAP) return;
  if (video.currentTime === lastVideo) return;
  lastVideo = video.currentTime; lastSend = now; W.busy = true; W.sentAt = now;
  const ts = Math.max(now, lastTs + 1); lastTs = ts; // o MediaPipe exige tempo sempre crescente
  const sc = Math.min(1, (MOBILE ? 320 : 480) / video.videoWidth); // o MediaPipe reduz por dentro; mais que isso é desperdício
  createImageBitmap(video, { resizeWidth: Math.round(video.videoWidth * sc), resizeHeight: Math.round(video.videoHeight * sc), resizeQuality: 'low' })
    .then(frame => { if (W.w) W.w.postMessage({ frame, ts }, [frame]); else { frame.close(); W.busy = false; } })
    .catch(() => { W.busy = false; });
}

// ---------- jeito antigo (thread principal) ----------
async function loadMain() {
  if (landmarker) return;
  if (!HL) { const vision = await import(/* @vite-ignore */ `${BASE}/vision_bundle.mjs`); HL = vision.HandLandmarker; files = await vision.FilesetResolver.forVisionTasks(`${BASE}/wasm`); }
  try { await create(); } catch { delegate = 'CPU'; await create(); } // sem GPU: usa CPU
}
async function create() {
  landmarker = await HL.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2 });
}
function rebuild(err) {
  failures++;
  console.warn('rastreamento falhou, reiniciando:', err?.message);
  if (failures >= 2) delegate = 'CPU';
  tracking.status = 'Reiniciando o rastreamento da mão...';
  rebuilding = true;
  try { landmarker?.close(); } catch { /* já fechado */ }
  landmarker = null;
  setTimeout(() => create().then(() => { tracking.status = ''; }).catch(e => { tracking.status = 'Rastreamento indisponível: ' + e.message; }).finally(() => { rebuilding = false; }), 300);
}

// ---------- abrir / fechar a câmera ----------
let modelReady = false;
export async function setupTracking() {
  if (window.__fakeLandmarks) { S.landmarker = true; return; }
  if (!modelReady) {
    let prefMain = false; try { prefMain = localStorage.getItem('reino-track') === 'main'; } catch { /* sem armazenamento */ }
    try { if (prefMain) throw new Error('aparelho prefere o modo antigo'); await startWorker(); tracking.mode = 'worker'; } // preferido: segunda thread
    catch (err) { console.warn('worker da mão indisponível:', err.message); tracking.mode = 'main'; await loadMain(); }
    modelReady = true;
  }
  // imagem pequena: o MediaPipe não precisa de mais, e a câmera gasta menos
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: MOBILE ? 480 : 640 }, height: { ideal: MOBILE ? 360 : 480 }, frameRate: { ideal: 30, max: 30 } }, audio: false });
  await video.play();
  S.landmarker = true;
}
// desliga só a câmera (o modelo continua carregado: religar é rápido)
export function stopTracking() {
  try { video.srcObject?.getTracks().forEach(t => t.stop()); } catch { /* sem câmera */ }
  video.srcObject = null; S.landmarker = false; S.hand = null; S.hand2 = null; W.last = null; W.busy = false; lastVideo = -1;
}

// devolve null quando não há quadro novo da câmera (nada a fazer)
export function readLandmarks(now) {
  if (window.__fakeLandmarks) { countRead(); return { lm: window.__fakeLandmarks(now), lm2: window.__fakeLandmarks2?.(now) || null, w: 640, h: 480 }; }
  // só lê quando a câmera já tem imagem de verdade (tamanho maior que zero)
  if (!S.landmarker || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  if (tracking.mode === 'worker' && W.ready) {
    sendFrame(now);
    if (!W.last) return null;
    const r = W.last; W.last = null; return pick(r);
  }
  if (!landmarker || rebuilding) return null;
  if (now - lastSend < GAP || video.currentTime === lastVideo) return null;
  lastVideo = video.currentTime; lastSend = now;
  const ts = Math.max(now, lastTs + 1); lastTs = ts;
  try { const t0 = performance.now(), r = landmarker.detectForVideo(video, ts), lat = performance.now() - t0; tracking.latency = tracking.latency ? tracking.latency * .85 + lat * .15 : lat; countRead(); return pick(r.landmarks); }
  catch (err) { rebuild(err); return { lm: null, w: video.videoWidth, h: video.videoHeight }; }
}
// com duas mãos, a principal é a que está mais perto de onde a principal estava (continuidade);
// na primeira vez, a da direita da tela (ou da esquerda no modo canhoto)
function pick(list) {
  let [a, b] = list || [];
  if (a && b) {
    const px = primaryX ?? (settings.left ? 1 : 0); // x da câmera é invertido em relação à tela
    if (Math.abs(b[9].x - px) < Math.abs(a[9].x - px)) [a, b] = [b, a];
  }
  primaryX = a ? a[9].x : null;
  return { lm: a || null, lm2: b || null, w: video.videoWidth, h: video.videoHeight };
}
// enquanto você está no menu, baixa o modelo da mão e a biblioteca em segundo plano.
// O service worker guarda tudo; quando você toca em Jogar, a câmera abre bem mais rápido.
export function prefetchTracking() {
  if (navigator.connection?.saveData || window.__fakeLandmarks || settings.noCam) return;
  // sem nenhuma câmera no aparelho: não adianta baixar ~10 MB de modelo (quem joga com mouse começa mais rápido)
  if (navigator.mediaDevices?.enumerateDevices) { navigator.mediaDevices.enumerateDevices().then(d => { if (d.some(x => x.kind === 'videoinput')) doPrefetch(); }).catch(doPrefetch); return; }
  doPrefetch();
}
function doPrefetch() {
  setTimeout(() => { fetch(MODEL, { priority: 'low' }).catch(() => {}); fetch(`${BASE}/vision_bundle.mjs`, { priority: 'low' }).catch(() => {}); fetch(`${BASE}/wasm/vision_wasm_internal.wasm`, { priority: 'low' }).catch(() => {}); }, 2500);
}
