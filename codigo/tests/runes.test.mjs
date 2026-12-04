// Testes do reconhecedor de runas ($1) com desenhos sintéticos tremidos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognize, closedness } from '../src/magic/runes.js';

let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - .5);
const shake = (pts, k) => pts.map(p => ({ x: p.x + rnd() * k, y: p.y + rnd() * k }));
const lines = (corners, n = 15) => { const o = []; for (let i = 0; i < corners.length - 1; i++) for (let j = 0; j < n; j++) { const t = j / n, a = corners[i], b = corners[i + 1]; o.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }); } const l = corners.at(-1); o.push({ x: l[0], y: l[1] }); return o; };
const circle = (cx, cy, r, from = 0, dir = 1) => Array.from({ length: 50 }, (_, i) => ({ x: cx + Math.cos(from + dir * i / 49 * 6.2) * r, y: cy + Math.sin(from + dir * i / 49 * 6.2) * r }));

const cases = {
  circle: [circle(300, 300, 120), circle(200, 200, 80, 2, -1)],
  triangle: [lines([[300, 100], [420, 320], [180, 320], [300, 100]]), lines([[200, 300], [300, 120], [400, 300], [200, 300]])],
  zigzag: [lines([[100, 100], [350, 110], [110, 330], [360, 340]])],
  hourglass: [lines([[100, 100], [320, 100], [100, 320], [320, 320], [100, 100]]), lines([[300, 300], [100, 300], [300, 100], [100, 100], [300, 300]])],
  square: [lines([[100, 100], [320, 100], [320, 320], [100, 320], [100, 100]]), lines([[300, 300], [300, 100], [100, 100], [100, 300], [300, 300]])]
};
for (const [want, list] of Object.entries(cases)) list.forEach((pts, i) => {
  test(`reconhece ${want} #${i + 1} mesmo tremido`, () => {
    const r = recognize(shake(pts, 14));
    assert.equal(r.name, want); assert.ok(r.score > .74, `score ${r.score.toFixed(2)}`);
  });
});
test('zigue-zague é aberto, círculo é fechado', () => {
  assert.ok(closedness(cases.zigzag[0]) > .18);
  assert.ok(closedness(cases.circle[0]) < .18);
});
test('rabisco curto não vira runa', () => assert.equal(recognize([{ x: 0, y: 0 }, { x: 1, y: 1 }]).name, null));
