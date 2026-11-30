// Teste de fumaça: abre o jogo pronto (dist/) num Chromium sem tela e confere se ele
// sobe sem erro, entra no modo livre e no modo batalha e se as magias rodam.
// Uso: npm run build && node tools/smoke.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve('dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// three.js local (útil em máquina sem acesso à CDN): THREE_LOCAL=/caminho/node_modules/three/
if (process.env.THREE_LOCAL) {
  await page.route('**/three@0.160.0/**', r => r.fulfill({ path: process.env.THREE_LOCAL + r.request().url().split('three@0.160.0/')[1], contentType: 'text/javascript' }));
}
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { const offline = process.env.THREE_LOCAL && /Failed to load resource|ERR_TUNNEL/.test(m.text()); // máquina sem internet
  if (m.type() === 'error' && !offline && !/camera|câmera|getUserMedia|Permission|mediapipe|wasm|favicon/i.test(m.text())) errors.push(m.text()); });
// sem câmera e com a calibração já feita (pula o tutorial)
await page.addInitScript(() => { localStorage.setItem('reino-calib', '{}'); localStorage.setItem('reino-q2', '0'); });

let failed = false;
const step = async (name, fn) => {
  try { await fn(); console.log('✔', name); }
  catch (e) { failed = true; console.log('✘', name, '-', e.message); }
};
const wait = ms => page.waitForTimeout(ms);

await step('carrega e gera o mundo', async () => {
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById('free').disabled, null, { timeout: 90_000 });
});
await step('modo livre', async () => {
  await page.click('#free');
  await page.waitForFunction(() => window.__reino?.S.playing, null, { timeout: 60_000 });
  await wait(1500);
});
await step('magias não quebram', async () => {
  await page.evaluate(() => { const r = window.__reino; const p = r.aimPoint({ x: innerWidth / 2, y: innerHeight / 2 }); r.castMeteor(p); r.castWave(); r.castQuake(); r.castTornado(1); r.castBlink(p); });
  await wait(2500);
  const fps = await page.evaluate(() => window.__reino.perf?.fps ?? 1);
  if (!(fps > 0)) throw new Error('o laço parou');
});
await step('modo batalha e inimigos', async () => {
  await page.evaluate(() => document.getElementById('quit').click()); // sair para o menu
  await page.click('#battle');
  await page.waitForFunction(() => window.__reino.enemies.length > 0, null, { timeout: 30_000 });
});
await step('sem erros no console', async () => { if (errors.length) throw new Error(errors.join(' | ')); });

await browser.close(); server.close();
process.exit(failed ? 1 : 0);
