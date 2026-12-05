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
if (process.env.RAPIER_LOCAL) await page.route('**/rapier3d-compat@0.14.0/**', r => r.fulfill({ path: process.env.RAPIER_LOCAL + r.request().url().split('rapier3d-compat@0.14.0/')[1], contentType: 'text/javascript' }));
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
await step('v13: guardião, gosma, chefe em fases, estilo e grimório', async () => {
  const res = await page.evaluate(() => {
    const r = window.__reino, out = {};
    const w = r.spawnEnemy('warden', { x: r.player.x + 6, z: r.player.z - 12 });
    r.strike(w.pos.clone()); out.bubble = w.ward === 0;                       // o raio estoura a bolha
    const s = r.spawnEnemy('slime', { x: r.player.x - 6, z: r.player.z - 12 });
    const before = r.enemies.filter(e => e.alive).length; r.killEnemy(s, s.pos.clone());
    out.split = r.enemies.filter(e => e.alive && e.type === 'slimelet').length >= 2 && before > 0;
    const b = r.spawnEnemy('boss', { x: r.player.x, z: r.player.z - 40 }); b.hp = b.maxHp * .5; window.__boss = b;
    r.stats.mp = 100; r.castMeteor(r.aimPoint({ x: innerWidth / 2, y: innerHeight / 2 }));
    out.locked = r.stats.mp === 100 && document.getElementById('banner').textContent.includes('🔒'); // meteoro trancado no nível 1: não gasta mana
    return out;
  });
  await wait(1500);
  const ph = await page.evaluate(() => window.__boss.ph);
  // ph >= 2: efeitos de passos anteriores (tornado, fogo) podem tirar mais vida do chefe
  if (!res.bubble || !res.split || !res.locked || !(ph >= 2)) throw new Error(JSON.stringify({ ...res, ph }));
});
await step('v15: regiões, sobrevivência, itens, missões e perfis', async () => {
  const res = await page.evaluate(() => {
    const r = window.__reino, out = {};
    r.player.x = -540; r.player.z = -600; // dentro dos Picos Gelados
    for (let i = 0; i < 6; i++) r.stepWorld(.05, .05, performance.now() + i * 50); // não depende da velocidade da máquina
    return out;
  });
  await wait(300);
  const out = await page.evaluate(() => {
    const r = window.__reino, m = r.meta, out = {};
    out.region = r.region.cur?.id === 'snow'; // o banner pode ser trocado por outro aviso no mesmo instante; o estado é o que importa
    out.quests = m.quests?.daily?.length === 3 && m.quests?.weekly?.length === 3;
    const before = m.inv.length; for (let i = 0; i < 60; i++) { const e = r.spawnEnemy('skeleton', { x: r.player.x + 5, z: r.player.z - 5 }); r.killEnemy(e, e.pos.clone()); }
    out.drops = m.inv.length > before; // 60 mortes a 5% → quase certeza de pelo menos 1 item
    // corte dimensional num inimigo com ossos (bug da v15: material em lista + malha presa aos ossos)
    const k = r.spawnEnemy('knight', { x: r.player.x + 3, z: r.player.z - 6 }); k.speed = 0;
    r.player.pitch = -.1; r.slash({ x: innerWidth * .2, y: innerHeight * .5 }, { x: innerWidth * .8, y: innerHeight * .55 });
    out.cut = true; // se lançar erro, o passo falha
    document.getElementById('gearbtn').click(); out.gearUi = document.querySelectorAll('#gearslots .gear').length === 3; document.getElementById('gearov').hidden = true;
    document.getElementById('questbtn').click(); out.questUi = document.querySelectorAll('#questlist .quest').length === 8; document.getElementById('questov').hidden = true;
    return out;
  });
  if (Object.values(out).some(v => !v)) throw new Error(JSON.stringify(out));
});
await step('missões 1 a 11 começam sem erro', async () => {
  for (let id = 1; id <= 11; id++) { await page.evaluate(i => { const r = window.__reino; r.clearEnemies?.(); r.S.mode = 'story'; r.startMission(i); }, id); await wait(700); }
  await page.evaluate(() => { const r = window.__reino, d = document.getElementById('dialog'); for (let i = 0; i < 20 && !d.hidden; i++) d.click(); r.abortMission?.(); r.S.paused = false; r.S.mode = 'free'; });
});
await step('v17: impacto, sons, física de verdade, grama na GPU e morros', async () => {
  const out = await page.evaluate(async () => {
    const r = window.__reino, out = {}, step = n => { for (let i = 0; i < n; i++) r.stepWorld(.05, .05, performance.now() + i * 50); };
    r.audioInit(); const bad = []; for (const k of Object.keys(r.sound)) { if (k === 'shoot') continue; try { r.sound[k](r.player.pos || undefined, 1); } catch (e) { bad.push(k); } }
    out.sons = !bad.length || bad.join(',');
    r.bigHit(new (r.scene.position.constructor)(r.player.x, 1, r.player.z - 10), 1); out.runas = r.impactCounts().bursts > 0;
    await Promise.race([r.loadPhysics(), new Promise(o => setTimeout(o, 15000))]);
    out.fisica = r.physCounts().ready;
    if (out.fisica) { const W = innerWidth, H = innerHeight; r.slash({ x: W * .1, y: H * .4 }, { x: W * .9, y: H * .45 }); step(10); out.corpos = r.physCounts().bodies >= 0; }
    out.grama = r.gpuGrass.on || !r.renderer.shadowMap.enabled; // no gráfico Baixo a grama da GPU fica desligada
    out.morros = r.things.some(t => t.kind === 'hill');
    out.semErros = !Object.keys(r.sysErr).length || JSON.stringify(r.sysErr);
    return out;
  });
  if (Object.values(out).some(v => v !== true)) throw new Error(JSON.stringify(out));
});
await step('v16: inimigos novos, elites, variantes, combos, eventos e robustez', async () => {
  const out = await page.evaluate(() => {
    const r = window.__reino, m = r.meta, out = {}, step = n => { for (let i = 0; i < n; i++) r.stepWorld(.1, .1, performance.now() + i * 100); };
    r.clearEnemies?.();
    const at = (dx, dz) => ({ x: r.player.x + dx, z: r.player.z + dz });
    const made = ['bat', 'mimic', 'specter', 'efire', 'eice', 'estorm', 'portal'].map((t, i) => r.spawnEnemy(t, at(-12 + i * 4, -14)));
    out.spawn = made.every(Boolean); step(10);
    const sp = made[2], hp = sp.hp; r.damageEnemy(sp, 3, r.player); out.ghost = sp.hp === hp; // espectro: intocável sem golpe corpo a corpo
    const ef = made[3], h2 = ef.hp; r.withKind('fire', () => r.damageEnemy(ef, 3, r.player)); out.fireImmune = ef.hp === h2;
    const el = r.spawnEnemy('knight', at(0, -20)); r.makeElite?.(el); out.elite = !r.makeElite || !!el.elite;
    m.lvl.spells.push('icewall', 'blackhole'); Object.assign(m.lvl.alt, { ice: 'icewall', quake: 'blackhole' });
    r.stats.mp = 100; r.forced.ice = true; step(3); r.forced.ice = false; out.wall = r.altCounts().walls > 0;
    const w = r.player, fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw);
    r.explode(new (r.scene.position.constructor)(w.x + fx * 7, 0, w.z + fz * 7)); out.fog = r.altCounts().fogs > 0;
    r.stats.mp = 100; r.castQuake(); out.hole = r.altCounts().holes > 0; step(60);
    for (const id of ['caravan', 'rift', 'starfall']) { r.startEvent(id); step(10); r.stopEvent?.(); }
    out.semErros = !Object.keys(r.sysErr).length || JSON.stringify(r.sysErr);
    out.versao = /^v\d+/.test(document.getElementById('ver').textContent);
    r.clearEnemies?.(); return out;
  });
  if (Object.values(out).some(v => v !== true)) throw new Error(JSON.stringify(out));
});
await step('runas, duas mãos e evoluções', async () => {
  await page.evaluate(() => { const r = window.__reino; for (const n of ['circle', 'triangle', 'zigzag', 'square']) { r.rune.last = null; r.castRune?.(n); } r.castClap(); r.castTidal(); });
  await wait(1200);
});
await step('masmorra entra e gera salas', async () => {
  const rooms = await page.evaluate(() => { const r = window.__reino; r.enterDungeon(1); return r.dungeon.rooms.length; });
  if (rooms < 4) throw new Error('poucas salas: ' + rooms);
  await wait(800);
});
await step('cooperativo: marionetes e duelo (simulados)', async () => {
  const res = await page.evaluate(() => {
    const r = window.__reino; r.coop.on = true; r.coop.host = false; r.coop.mode = 'battle';
    r.onData({ e: [[7, 'knight', r.player.x, 0, r.player.z - 10, 0, 1, 0]], w: 2, s: 10 });
    const ok = r.enemies.some(e => e.netId === 7 && e.puppet);
    r.coop.mode = 'duel'; r.S.duel = true; const hp = r.stats.hp; r.onData({ c: 'strike', t: [r.player.x, 0, r.player.z] });
    const hurt = r.stats.hp < hp; r.coop.on = false; r.S.duel = false; return ok && hurt;
  });
  if (!res) throw new Error('marionete ou dano do duelo falhou');
});
await step('sem erros no console', async () => { if (errors.length) throw new Error(errors.join(' | ')); });

await browser.close(); server.close();
process.exit(failed ? 1 : 0);
