// Estado compartilhado do jogo. Fica num objeto único porque módulos ES
// não deixam outro arquivo reatribuir uma variável exportada.
export const S = {
  score: 0, shake: 0, screenFlash: 0,
  playing: false, paused: false, mode: 'free',
  hand: null, stroke: null, fistTime: 0, lastGesture: 'none', lastSlash: null,
  landmarker: null, noCamera: false,
  timeScale: 1, hitStop: 0, combo: 0, comboT: 0, kills: 0,
  dayCycle: true
};
export const player = { x: 0, z: 45, yaw: 0, pitch: -.04, jump: 0, vy: 0, vx: 0, vz: 0, invuln: 0, lastX: 0, lastZ: 45 };
export const stats = { hp: 100, maxHp: 100, mp: 100, hurtT: 0, lastHurt: 0 };
// modificadores ganhos com as melhorias entre ondas
export const mods = { dmg: 1, manaRegen: 1, cost: 1, chain: 0, meteors: 1, freeze: 1, tornado: 6, echo: false, vamp: 0, reflect: 1, slashFire: false };
export function resetMods() { Object.assign(mods, { dmg: 1, manaRegen: 1, cost: 1, chain: 0, meteors: 1, freeze: 1, tornado: 6, echo: false, vamp: 0, reflect: 1, slashFire: false,
  craterBurn: 0, waveChill: 0, boltDmg: 1, shatter: 0, tornadoBolt: 0, rootLeech: 0, rootSize: 1, shieldCost: 1 }); } // evoluções (meta/progress.js)
