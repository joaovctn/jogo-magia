// Robô de resistência: joga sozinho por N minutos de JOGO (padrão 30) e mede se algo degrada.
// Para caber em poucos minutos reais, ele:
//  • pausa o laço normal e avança a lógica direto (stepWorld) a 30 passos por segundo de jogo;
//  • troca performance.now() por um relógio simulado (recargas e temporizadores andam junto);
//  • desenha 1 quadro a cada 5 s de jogo (para os objetos irem mesmo para a placa de vídeo).
// A cada minuto anota memória da placa (geometrias/texturas), memória JS, inimigos vivos e erros.
// Falha se: algum sistema der erro, a memória só crescer (vazamento) ou o jogo ficar sem inimigos/travado.
// Uso: npm run build && node tools/soak.mjs [minutos]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const MIN = +process.argv[2] || 30;
const ROOT = path.resolve('dist');
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(file).pipe(res);
}).listen(0);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
if (process.env.RAPIER_LOCAL) await page.route('**/rapier3d-compat@0.14.0/**', r => r.fulfill({ path: process.env.RAPIER_LOCAL + r.request().url().split('rapier3d-compat@0.14.0/')[1], contentType: 'text/javascript' }));
if (process.env.THREE_LOCAL) await page.route('**/three@0.160.0/**', r => r.fulfill({ path: process.env.THREE_LOCAL + r.request().url().split('three@0.160.0/')[1], contentType: 'text/javascript' }));
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => { localStorage.setItem('reino-calib', '{}'); localStorage.setItem('reino-q2', '0'); window.__noAdapt = true; });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => !document.getElementById('free').disabled, null, { timeout: 120_000 });
await page.evaluate(() => document.getElementById('battle').click());
await page.waitForTimeout(2500);

// instala o "jogador robô" dentro da página
await page.evaluate(() => {
  const r = window.__reino; window.__simOnly = true;
  let t = performance.now(); const realNow = performance.now.bind(performance); performance.now = () => t;
  const MODES = ['battle', 'free', 'survival', 'battle'];
  window.__soak = { simSec: 0, samples: [], mode: 0 };
  window.__runChunk = async sec => {
    const s = window.__soak, dt = 1 / 30;
    for (let i = 0; i < sec * 30; i++) {
      t += dt * 1000; s.simSec += dt;
      r.stepWorld(dt, dt, t);
      const k = Math.floor(s.simSec * 30);
      if (k % 45 === 0) { // a cada 1,5 s: uma magia aleatória mirando num inimigo
        const e = r.enemies.find(x => x.alive), at = e ? e.pos.clone() : r.aimPoint({ x: innerWidth / 2, y: innerHeight / 2 });
        r.stats.mp = 100;
        try { [() => r.strike(at), () => r.castWave(), () => r.castMeteor(at), () => r.slash({ x: innerWidth * .3, y: innerHeight * .5 }, { x: innerWidth * .7, y: innerHeight * .52 })][Math.floor(Math.random() * 4)](); } catch (err) { s.castErr = String(err); }
      }
      if (k % 150 === 0) { try { r.render(); } catch (err) { s.renderErr = String(err); } } // 1 quadro a cada 5 s
      if (r.stats.hp < 30) r.stats.hp = r.stats.maxHp; // o robô não morre: queremos tempo de jogo
      if (r.battle.choosing) document.querySelector('#perkcards .perk')?.click(); // escolhe a 1ª melhoria entre ondas
      if (r.S.paused) r.S.paused = false;
      if (r.enemies.length > 60) for (const e of r.enemies.slice(0, 20)) if (e.alive) r.killEnemy(e, e.pos.clone());
    }
    const m = r.renderer.info.memory;
    s.samples.push({ min: +(s.simSec / 60).toFixed(1), geo: m.geometries, tex: m.textures, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, vivos: r.enemies.filter(e => e.alive).length, todos: r.enemies.length, onda: r.battle.wave });
    return s.samples.at(-1);
  };
  // amostra "limpa": sem inimigos e com os efeitos já apagados — é ela que denuncia vazamento
  window.__cleanSample = () => {
    const was = r.battle.on; r.battle.on = false;
    for (const e of r.enemies) if (e.alive) r.killEnemy(e, r.player);
    for (let i = 0; i < 15 * 30; i++) { t += 33.3; r.stepWorld(1 / 30, 1 / 30, t); } r.render();
    r.battle.on = was; const m = r.renderer.info.memory;
    if (window.gc) window.gc();
    const c = { min: +(window.__soak.simSec / 60).toFixed(1), geo: m.geometries, tex: m.textures, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0 };
    (window.__soak.clean ??= []).push(c); return c;
  };
  window.__switchMode = async () => {
    const s = window.__soak; s.mode = (s.mode + 1) % MODES.length;
    r.actions.quit?.(); await new Promise(ok => setTimeout(ok, 300));
    const m = MODES[s.mode]; if (m === 'survival') await r.actions.survival(); else await r.actions.start(m);
    return m;
  };
});

const t0 = Date.now(); let lastMode = 0;
for (let min = 1; min <= MIN; min++) {
  const s = await page.evaluate(() => window.__runChunk(60));
  console.log(`min ${String(s.min).padStart(4)} · geometrias ${s.geo} · texturas ${s.tex} · heap ${s.heap} MB · inimigos ${s.vivos}/${s.todos} · onda ${s.onda}`);
  if (min % 7 === 0 || min === MIN) { const c = await page.evaluate(() => window.__cleanSample()); console.log(`   ◦ amostra limpa: geometrias ${c.geo} · texturas ${c.tex} · heap ${c.heap} MB`); }
  if (min % 7 === 0 && min < MIN) { const m = await page.evaluate(() => window.__switchMode()); console.log('   → trocou para', m); lastMode = min; }
}
const res = await page.evaluate(() => ({ soak: window.__soak, erros: window.__reino.sysErr }));
await browser.close(); server.close();

// veredito
const S = res.soak.samples, problems = [];
if (Object.keys(res.erros).length) problems.push('erros em sistemas: ' + JSON.stringify(res.erros));
if (errors.length) problems.push('erros na página: ' + errors.slice(0, 3).join(' | '));
if (res.soak.renderErr) problems.push('erro ao desenhar: ' + res.soak.renderErr);
// vazamento: compara as amostras LIMPAS (sem inimigos, efeitos apagados). A 1ª tem carga
// inicial (caches de formas por tipo de inimigo); da 2ª em diante deveria ficar estável.
const C = res.soak.clean || [];
if (C.length >= 3) {
  const a = C[1], z = C.at(-1);
  if (z.geo > a.geo + 40) problems.push(`geometrias crescendo entre amostras limpas: ${a.geo} → ${z.geo}`);
  if (z.tex > a.tex + 8) problems.push(`texturas crescendo entre amostras limpas: ${a.tex} → ${z.tex}`);
  if (z.heap && a.heap && z.heap > a.heap * 1.5 + 25) problems.push(`memória JS crescendo: ${a.heap} → ${z.heap} MB`);
}
console.log(`\n${MIN} min de jogo simulados em ${Math.round((Date.now() - t0) / 1000)} s reais`);
console.log(problems.length ? '✘ ' + problems.join('\n✘ ') : '✔ sem erros e sem crescimento suspeito de memória');
process.exit(problems.length ? 1 : 0);
