// Rastreamento da mão com MediaPipe. Para testes automáticos existe uma "porta":
// @imports-begin
import { settings } from '../core/settings.js';
// @imports-end
// se window.__fakeLandmarks existir, ela fornece os pontos no lugar da câmera.
//
// Robustez: em alguns celulares o MediaPipe trava com erro interno (ex.: "ROI width and
// height must be > 0"). Quando isso acontece, recriamos o rastreador; se falhar de novo,
// trocamos a placa de vídeo (GPU) pelo processador (CPU), que é mais compatível.
import { MOBILE } from '../config.js';
import { S } from '../state.js';
const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const video = document.getElementById('cam');
let primaryX = null;
let landmarker = null, lastVideo = -1, files = null, HL = null, delegate = 'GPU', failures = 0, rebuilding = false, lastTs = 0;
export const tracking = { status: '', rate: 0, delegate: 'GPU' };
let reads = 0, rateT = performance.now();
function countRead() { reads++; const n = performance.now(); if (n - rateT > 1000) { tracking.rate = reads * 1000 / (n - rateT); reads = 0; rateT = n; } tracking.delegate = delegate; }

async function create() {
  landmarker = await HL.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2 });
}
export async function setupTracking() {
  if (window.__fakeLandmarks) { S.landmarker = true; return; }
  const vision = await import(/* @vite-ignore */ `${BASE}/vision_bundle.mjs`);
  HL = vision.HandLandmarker;
  files = await vision.FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  try { await create(); } catch { delegate = 'CPU'; await create(); } // sem GPU: usa CPU
  // no celular, uma imagem menor deixa a detecção bem mais rápida
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: MOBILE ? 480 : 640 }, height: { ideal: MOBILE ? 360 : 480 } }, audio: false });
  await video.play();
  S.landmarker = true;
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
// devolve null quando não há quadro novo da câmera (nada a fazer)
export function readLandmarks(now) {
  if (window.__fakeLandmarks) { countRead(); return { lm: window.__fakeLandmarks(now), lm2: window.__fakeLandmarks2?.(now) || null, w: 640, h: 480 }; }
  // só lê quando a câmera já tem imagem de verdade (tamanho maior que zero)
  if (!landmarker || rebuilding || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  if (video.currentTime === lastVideo) return null;
  lastVideo = video.currentTime;
  const ts = Math.max(now, lastTs + 1); lastTs = ts; // o MediaPipe exige tempo sempre crescente
  try {
    const r = landmarker.detectForVideo(video, ts); countRead();
    // com duas mãos, a principal é a que está mais perto de onde a principal estava (continuidade);
    // na primeira vez, a da direita da tela (ou da esquerda no modo canhoto)
    let [a, b] = r.landmarks;
    if (a && b) {
      const px = primaryX ?? (settings.left ? 1 : 0); // x da câmera é invertido em relação à tela
      if (Math.abs(b[9].x - px) < Math.abs(a[9].x - px)) [a, b] = [b, a];
    }
    primaryX = a ? a[9].x : null;
    return { lm: a || null, lm2: b || null, w: video.videoWidth, h: video.videoHeight };
  } catch (err) { rebuild(err); return { lm: null, w: video.videoWidth, h: video.videoHeight }; }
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
