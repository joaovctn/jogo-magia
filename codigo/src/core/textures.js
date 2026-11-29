// Texturas geradas por código (nenhuma imagem baixada)
// @imports-begin
import * as THREE from 'three';
import { renderer } from './engine.js';
import { tfbm, tnoise } from '../world/noise.js';
import { clamp, rand, smooth } from './math.js';
// @imports-end
// @exported
export const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
export function canvasTex(S, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  draw(c.getContext('2d'), S);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function pixels(g, S, fn) {
  const img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = fn(x / S, y / S), k = (y * S + x) * 4;
    d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3] ?? 255;
  }
  g.putImageData(img, 0, 0);
}
export const hex = c => '#' + c.getHexString();
export const stripes = (a, b) => canvasTex(64, (g, S) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 8, 0, 8, S); } });
export const TEX = {
  ground: canvasTex(256, (g, S) => pixels(g, S, (u, v) => { const s = 195 + tfbm(u * 8, v * 8, 8) * 45 + tnoise(u * 64, v * 64, 64) * 15; return [s, s, s]; }), false),
  stone: canvasTex(256, (g, S) => {
    pixels(g, S, (u, v) => { const s = 105 + tfbm(u * 8, v * 8, 8) * 80; return [s + 8, s + 4, s]; });
    const rows = 8, rh = S / rows, w = S / 4;
    for (let r = 0; r < rows; r++) for (let c = -1; c < 5; c++) {
      const l = rand(-1, 1); g.fillStyle = l > 0 ? `rgba(255,236,210,${l * .22})` : `rgba(0,0,0,${-l * .3})`;
      g.fillRect(c * w + (r % 2) * w / 2 + 2, r * rh + 2, w - 4, rh - 4);
    }
    g.fillStyle = '#3c3833';
    for (let r = 0; r <= rows; r++) { g.fillRect(0, r * rh - 1.5, S, 3); for (let c = -1; c < 5; c++) g.fillRect(c * w + (r % 2) * w / 2 - 1.5, r * rh, 3, rh); }
  }),
  timber: canvasTex(256, (g, S) => {
    pixels(g, S, (u, v) => { const s = 212 + tfbm(u * 8, v * 8, 8) * 38; return [s, s - 8, s - 24]; });
    g.fillStyle = g.strokeStyle = '#3a2716';
    for (const x of [0, S / 2, S]) g.fillRect(x - 8, 0, 16, S);
    for (const y of [0, S * .5, S]) g.fillRect(0, y - 8, S, 16);
    g.lineWidth = 14; g.beginPath(); g.moveTo(0, S * .5); g.lineTo(S / 2, S); g.moveTo(S, S * .5); g.lineTo(S / 2, S); g.stroke();
  }),
  wood: canvasTex(128, (g, S) => {
    pixels(g, S, (u, v) => { const n = tnoise(u * 4, v * 32, 4, 32) * .6 + tnoise(u * 16, v * 64, 16, 64) * .4; const s = 80 + n * 70; return [s, s * .68, s * .42]; });
    g.fillStyle = '#0006'; for (let i = 0; i < 4; i++) g.fillRect(i * S / 4, 0, 2, S);
  }),
  bark: canvasTex(128, (g, S) => pixels(g, S, (u, v) => { const n = tnoise(u * 16, v * 4, 16, 4) * .7 + tnoise(u * 32, v * 32, 32) * .3; const s = 45 + n * 70; return [s, s * .78, s * .6]; })),
  birch: canvasTex(128, (g, S) => pixels(g, S, (u, v) => { const m = tnoise(u * 4, v * 32, 4, 32) > .7 ? .25 : 1, s = (205 + tnoise(u * 32, v * 32, 32) * 40) * m; return [s, s, s * .95]; })),
  leaves: canvasTex(256, (g, S) => pixels(g, S, (u, v) => { const a = tnoise(u * 32, v * 32, 32), b = tfbm(u * 4, v * 4, 4), k = a < .32 ? .45 : 1; return [(40 + b * 50) * k, (85 + b * 70 + a * 45) * k, (24 + a * 20) * k]; })),
  pine: canvasTex(256, (g, S) => pixels(g, S, (u, v) => { const a = tnoise(u * 64, v * 16, 64, 16), b = tfbm(u * 4, v * 4, 4), k = a < .3 ? .5 : 1; return [(22 + b * 25) * k, (60 + b * 45 + a * 30) * k, (35 + a * 20) * k]; })),
  rock: canvasTex(256, (g, S) => pixels(g, S, (u, v) => { const n = tfbm(u * 8, v * 8, 8), cr = 1 - smooth(0, .03, Math.abs(tnoise(u * 16, v * 16, 16) - .5)) * .5, s = (95 + n * 85) * cr; return [s, s - 2, s - 6]; })),
  plaster: canvasTex(128, (g, S) => pixels(g, S, (u, v) => { const s = 215 + tfbm(u * 8, v * 8, 8) * 35; return [s, s - 6, s - 16]; })),
  thatch: canvasTex(128, (g, S) => pixels(g, S, (u, v) => { const n = tnoise(u * 8, v * 64, 8, 64) * .6 + tnoise(u * 32, v * 32, 32) * .4; return [130 + n * 80, 100 + n * 65, 45 + n * 35]; })),
  wool: canvasTex(64, (g, S) => pixels(g, S, (u, v) => { const s = 200 + tnoise(u * 16, v * 16, 16) * 50; return [s, s - 4, s - 14]; })),
  cloth: canvasTex(128, (g, S) => pixels(g, S, (u, v) => {
    const w = Math.sin(u * S * 1.7) * Math.sin(v * S * 1.7) * 10, n = tfbm(u * 8, v * 8, 8) * 30;
    return Math.abs(v - .5) < .06 ? [190 + n + w, 145 + n, 55] : [70 + n + w, 34 + n * .5 + w, 120 + n + w];
  })),
  leather: canvasTex(128, (g, S) => pixels(g, S, (u, v) => { const s = 60 + (tfbm(u * 8, v * 8, 8) * .7 + tnoise(u * 64, v * 64, 64) * .3) * 70; return [s * 1.1, s * .72, s * .45]; })),
  lava: canvasTex(128, (g, S) => pixels(g, S, (u, v) => { const c = 1 - smooth(0, .07, Math.abs(tfbm(u * 4, v * 4, 4) - .5)); return [40 + c * 215, 22 + c * 150, 15 + c * 40]; })),
  flag: canvasTex(128, (g, S) => {
    g.fillStyle = '#9f1d24'; g.fillRect(0, 0, S, S); g.fillStyle = '#f1c14b';
    g.fillRect(0, 0, S, 10); g.fillRect(0, S - 10, S, 10);
    g.beginPath(); g.moveTo(64, 24); g.lineTo(98, 64); g.lineTo(64, 104); g.lineTo(30, 64); g.fill();
    g.fillStyle = '#9f1d24'; g.beginPath(); g.arc(64, 64, 14, 0, 7); g.fill();
  }),
  water: canvasTex(256, (g, S) => {
    const h = (u, v) => tfbm(u * 8, v * 8, 8, 3);
    pixels(g, S, (u, v) => {
      const e = 1 / S, dx = (h(u + e, v) - h(u - e, v)) * 6, dy = (h(u, v + e) - h(u, v - e)) * 6, l = Math.hypot(dx, dy, 1);
      return [(-dx / l * .5 + .5) * 255, (-dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255];
    });
  }, false),
  dot: canvasTex(64, (g, S) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#ffffffaa'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, S, S); }),
  puff: canvasTex(64, (g, S) => pixels(g, S, (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; return [255, 255, 255, Math.max(0, 1 - d) ** 1.5 * (.4 + tfbm(u * 4, v * 4, 4) * .9) * 255]; })),
  cloud: canvasTex(128, (g, S) => pixels(g, S, (u, v) => {
    const d = Math.hypot((u - .5) * 1.1, (v - .55) * 1.8) * 2, n = tfbm(u * 4, v * 4, 4), a = clamp((1 - d) * 1.6 + (n - .5) * 1.4, 0, 1);
    const s = 205 + v * 50 - (1 - a) * 30; return [s, s, s + 6, a * 235];
  })),
  awningR: stripes('#b42a2a', '#efe4cf'), awningB: stripes('#24508f', '#efe4cf')
};
TEX.ground.repeat.set(1, 1);
export const tiles = (base, vary) => canvasTex(256, (g, S) => {
  const rows = 16, rh = S / rows, w = S / 8;
  g.fillStyle = '#1a1210'; g.fillRect(0, 0, S, S);
  for (let r = 0; r < rows; r++) for (let c = -1; c < 9; c++) {
    const col = new THREE.Color(base).offsetHSL(rand(-.01, .01), 0, rand(-vary, vary));
    const grd = g.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
    grd.addColorStop(0, hex(col.clone().multiplyScalar(1.15))); grd.addColorStop(1, hex(col.multiplyScalar(.5)));
    g.fillStyle = grd; g.fillRect(c * w + (r % 2) * w / 2 + 1, r * rh, w - 2, rh - 1);
  }
});
TEX.roof = tiles('#8f3b25', .06);
TEX.slate = tiles('#3d4b63', .05);
// pele: mapa de normais com poros e linhas finas (dá relevo sem criar geometria)
TEX.skinN = canvasTex(256, (g, S) => {
  const h = (u, v) => tnoise(u * 64, v * 64, 64) * .6 + tnoise(u * 16, v * 128, 16, 128) * .25 + tnoise(u * 8, v * 8, 8) * .15;
  pixels(g, S, (u, v) => {
    const e = 1 / S, dx = (h(u + e, v) - h(u - e, v)) * 3, dy = (h(u, v + e) - h(u, v - e)) * 3, l = Math.hypot(dx, dy, 1);
    return [(-dx / l * .5 + .5) * 255, (-dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255];
  });
}, false);
TEX.skinN.repeat.set(2, 2);
// folhas recortadas: fundo transparente, a placa de vídeo descarta os pixels vazios (alphaTest)
TEX.leafCard = canvasTex(256, (g, S) => {
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const x = rand(20, S - 20), y = rand(20, S - 20), a = rand(0, 7), l = rand(10, 18), c = new THREE.Color().setHSL(rand(.22, .32), rand(.4, .65), rand(.18, .38));
    if (Math.hypot(x - S / 2, y - S / 2) > S * .46) continue;
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = hex(c);
    g.beginPath(); g.ellipse(0, 0, l * .45, l, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -l); g.lineTo(0, l); g.stroke(); g.restore();
  }
});
TEX.leafCard.wrapS = TEX.leafCard.wrapT = THREE.ClampToEdgeWrapping;
