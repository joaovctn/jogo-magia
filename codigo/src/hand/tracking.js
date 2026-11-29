// Rastreamento da mão com MediaPipe. Para testes automáticos existe uma "porta":
// se window.__fakeLandmarks existir, ela fornece os pontos no lugar da câmera.
import { MOBILE } from '../config.js';
import { S } from '../state.js';
const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const video = document.getElementById('cam');
let landmarker = null, lastVideo = -1;

export async function setupTracking() {
  if (window.__fakeLandmarks) { S.landmarker = true; return; }
  const { FilesetResolver, HandLandmarker } = await import(/* @vite-ignore */ `${BASE}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  landmarker = await HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1 });
  // no celular, uma imagem menor deixa a detecção bem mais rápida
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: MOBILE ? 480 : 640 }, height: { ideal: MOBILE ? 360 : 480 } }, audio: false });
  await video.play();
  S.landmarker = true;
}
// devolve null quando não há quadro novo da câmera (nada a fazer)
export function readLandmarks(now) {
  if (window.__fakeLandmarks) return { lm: window.__fakeLandmarks(now), w: 640, h: 480 };
  if (!landmarker || video.currentTime === lastVideo) return null;
  lastVideo = video.currentTime;
  return { lm: landmarker.detectForVideo(video, now).landmarks[0] || null, w: video.videoWidth, h: video.videoHeight };
}
