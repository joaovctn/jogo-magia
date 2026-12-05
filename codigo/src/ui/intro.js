// Abertura cinematográfica (~18 s): sobrevoo do reino ao pôr do sol até o Titã adormecido.
// @imports-begin
import * as THREE from 'three';
import { $, V } from '../core/util.js';
import { heightAt } from '../world/terrain.js';
import { LAKE, WATER } from '../world/mapdata.js';
import { S, player } from '../state.js';
import { groundY } from '../world/buildings.js';
import { titanModel } from '../enemies/titan.js';
import { camera, scene } from '../core/engine.js';
import { day } from '../core/daynight.js';
import { meta, saveMeta } from '../meta/talents.js';
// @imports-end
// A câmera segue uma curva Catmull-Rom (passa exatamente pelos pontos-chave, sem quinas) e olha
// para alvos que mudam suavemente. Roda depois do jogador no quadro, então "ganha" a câmera.
// Toca na primeira visita (meta.introSeen) e pelo botão 🎬 do menu. Qualquer tecla/clique pula.

const I = { on: false, t: 0, dur: 18 };
let el = null, titan = null, curve = null, looks = null, dayT0 = 0, done = null;
const up = (x, z, o) => V(x, heightAt(x, z) + o, z);
function build() {
  const tx = 60, tz = -620, ty = heightAt(tx, tz);
  curve = new THREE.CatmullRomCurve3([up(LAKE.x - 160, LAKE.z + 150, 70), up(-200, 150, 45), up(-20, 40, 28), up(40, -300, 60), up(tx - 30, tz + 120, 45), V(player.x, groundY(player.x, player.z) + 1.75, player.z)], false, 'centripetal');
  looks = [V(LAKE.x, WATER, LAKE.z), V(0, heightAt(0, 0) + 8, 0), V(tx, ty + 30, tz), V(tx, ty + 25, tz), V(tx, ty + 18, tz), V(player.x - Math.sin(player.yaw) * 30, groundY(player.x, player.z) + 2, player.z - Math.cos(player.yaw) * 30)];
  // o Titã dormindo, deitado na encosta (só um modelo parado, não é inimigo)
  const m = titanModel('titan', x => x); titan = m.g; titan.position.set(tx, ty - 6, tz); titan.rotation.set(0, .6, Math.PI / 2.2); titan.scale.setScalar(1.3); m.core.visible = true; scene.add(titan);
}
export function playIntro(onDone) {
  if (I.on) return; done = onDone; I.on = true; I.t = 0; dayT0 = day.t; S.intro = true;
  build();
  if (!el) {
    el = document.createElement('div'); el.id = 'intro'; document.body.appendChild(el);
    el.innerHTML = '<i class="bar top"></i><i class="bar bot"></i><div class="ttl"><b>REINO ARCANO</b><span>Um mago. Um reino. Um Titã adormecido.</span></div><small>clique ou aperte qualquer tecla para pular</small>';
    const st = document.createElement('style'); st.textContent = `#intro{position:fixed;inset:0;z-index:80;pointer-events:auto;cursor:pointer}#intro .bar{position:absolute;left:0;right:0;height:11vh;background:#000;transition:transform 1.2s}#intro .top{top:0}#intro .bot{bottom:0}
#intro .ttl{position:absolute;left:0;right:0;top:38%;text-align:center;color:#fff7e0;opacity:0;transition:opacity 1.6s;text-shadow:0 0 30px #f59e0b,0 2px 6px #000}#intro .ttl b{display:block;font:700 clamp(38px,8vw,92px)/1 Georgia,serif;letter-spacing:.12em}#intro .ttl span{font:italic clamp(15px,2.2vw,22px) Georgia,serif;opacity:.9}
body.intro-on #hud,body.intro-on #map,body.intro-on #banner,body.intro-on #hud ~ *:not(#intro):not(canvas):not(script):not(style){visibility:hidden!important}#intro small{position:absolute;bottom:3vh;width:100%;text-align:center;color:#fff8;font:13px system-ui}`;
    document.head.appendChild(st);
    const skip = () => I.on && finish(); el.addEventListener('pointerdown', skip); addEventListener('keydown', skip);
  }
  el.hidden = false; el.querySelector('.ttl').style.opacity = 0; el.querySelectorAll('.bar').forEach(b => { b.style.transform = ''; });
  $('menu').hidden = true; document.body.classList.add('intro-on'); // esconde a interface (CSS) e a mão 3D (engine.js)
}
function finish() {
  I.on = false; S.intro = false; day.force = null; day.t = dayT0; el.hidden = true; document.body.classList.remove('intro-on');
  if (titan) { scene.remove(titan); titan = null; }
  meta.introSeen = true; saveMeta();
  done?.();
}
const ease = x => x * x * (3 - 2 * x);
export function updateIntro(dt) {
  if (!I.on) return;
  I.t += dt; const u = Math.min(1, I.t / I.dur), k = ease(u);
  day.force = .722 + u * .012; // pôr do sol: sol logo acima do horizonte (elevação ~0,1) durante todo o voo
  camera.position.copy(curve.getPoint(k));
  const f = k * (looks.length - 1), i = Math.min(looks.length - 2, Math.floor(f)), look = looks[i].clone().lerp(looks[i + 1], ease(f - i));
  camera.lookAt(look);
  el.querySelector('.ttl').style.opacity = I.t > 9 && I.t < 15 ? 1 : 0;
  if (I.t > I.dur - 1.2) el.querySelectorAll('.bar').forEach((b, j) => { b.style.transform = `translateY(${j ? '' : '-'}100%)`; });
  if (u >= 1) finish();
}
export const introOn = () => I.on;
export const introSeek = t => { I.t = t; }; // para testes: pula para um momento da abertura
