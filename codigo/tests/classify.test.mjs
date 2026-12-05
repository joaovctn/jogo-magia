// Testes do classificador de gestos com mãos "sintéticas" (21 pontos montados à mão).
// Rodam no Node puro, sem câmera e sem navegador: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, motionOf, measure, scores, DEFAULT_CALIB } from '../src/magic/classify.js';

// Monta uma mão em pixels: pulso em (0,0), dedos apontando para cima (y negativo).
// fingers = [indicador, médio, anelar, mínimo] esticado (true) ou dobrado (false).
// thumb = 'out' (aberto de lado), 'shaka' (bem aberto), 'in' (dobrado na palma), 'up' (joinha) ou 'pinch' (encostado no indicador).
function hand(fingers, thumb = 'in') {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  const bases = [[5, -30, -100], [9, -10, -100], [13, 10, -98], [17, 30, -90]];
  bases.forEach(([i, x, y], f) => {
    p[i] = { x, y };
    if (fingers[f]) { p[i + 1] = { x, y: y - 40 }; p[i + 2] = { x, y: y - 65 }; p[i + 3] = { x, y: y - 85 }; }
    else { p[i + 1] = { x, y: y - 30 }; p[i + 2] = { x, y: y - 15 }; p[i + 3] = { x, y: y + 30 }; }
  });
  const T = {
    out: [[-25, -25], [-45, -45], [-60, -60], [-75, -75]],
    in: [[-25, -25], [-35, -45], [-30, -60], [-20, -70]],
    up: [[-25, -25], [-40, -70], [-45, -150], [-50, -200]],
    shaka: [[-25, -25], [-50, -45], [-75, -60], [-100, -70]],
    pinch: [[-25, -25], [-45, -70], [-40, -140], [-32, -178]],
  }[thumb];
  T.forEach(([x, y], k) => { p[1 + k] = { x, y }; });
  return p;
}

test('mede a palma e a pinça', () => {
  const m = measure(hand([true, true, true, true], 'out'));
  assert.equal(Math.round(m.size), 100);
  assert.ok(m.gap > 1);
});

const cases = [
  ['open', [true, true, true, true], 'out'],
  ['fist', [false, false, false, false], 'in'],
  ['thumb', [false, false, false, false], 'up'],
  ['point', [true, false, false, false], 'in'],
  ['bolt', [true, true, false, false], 'in'],
  ['three', [true, true, true, false], 'in'],
  ['horns', [true, false, false, true], 'in'],
  ['pinch', [true, false, false, false], 'pinch'],
  ['shaka', [false, false, false, true], 'shaka'],
  ['none', [false, false, false, true], 'in'], // só o mindinho, polegar dobrado: não é nada
];
for (const [want, fingers, thumb] of cases) {
  test(`reconhece "${want}"`, () => assert.equal(classify(hand(fingers, thumb)), want));
}

test('a pinça tem histerese: durante o corte aceita uma abertura maior', () => {
  const p = hand([true, false, false, false], 'pinch');
  p[4] = { x: -30, y: -185 + 50 }; // separa o polegar: gap = 0,5
  assert.notEqual(classify(p, false), 'pinch'); // para começar, precisa < 0,35
  assert.equal(classify(p, true), 'pinch');      // para soltar, precisa > 0,6
});

test('a calibração muda o limite da pinça', () => {
  const p = hand([true, false, false, false], 'pinch');
  p[4] = { x: -30, y: -185 + 45 }; // gap = 0,45
  assert.notEqual(classify(p), 'pinch');
  assert.equal(classify(p, false, { ...DEFAULT_CALIB, pinchIn: .5 }), 'pinch');
});

test('movimentos da mão aberta', () => {
  assert.equal(motionOf(0, 0, 2), 'push');
  assert.equal(motionOf(.2, 3, 0), 'down');
  assert.equal(motionOf(3, .1, 0), 'right');
  assert.equal(motionOf(-3, .1, 0), 'left');
  assert.equal(motionOf(1, 1, .5), null);
  assert.equal(motionOf(2.5, 2.4, 0), null); // diagonal ambígua não dispara nada
});

// Histerese com números do diagnóstico real: no punho o indicador chegou a 1,18 (limite 1,15)
function fistWithKnuckle(ratio) {
  const p = hand([false, false, false, false], 'in'), pip = Math.hypot(-30, -130);
  const r = pip * ratio; p[8] = { x: -30, y: -Math.sqrt(r * r - 900) }; return p;
}
test('sem histórico, indicador a 1,18 vira "apontar" (o erro antigo)', () => assert.equal(classify(fistWithKnuckle(1.18)), 'point'));
test('vindo do punho, indicador a 1,18 continua punho', () => assert.equal(classify(fistWithKnuckle(1.18), false, DEFAULT_CALIB, 'fist'), 'fist'));
test('vindo do punho, indicador bem esticado (1,26) vira apontar', () => assert.equal(classify(fistWithKnuckle(1.26), false, DEFAULT_CALIB, 'fist'), 'point'));
test('apontando, uma tremida para 1,12 não derruba o apontar', () => assert.equal(classify(fistWithKnuckle(1.12), false, DEFAULT_CALIB, 'point'), 'point'));

test('certeza dos gestos (treino): mão aberta e punho bem nítidos', () => {
  const open = scores(hand([true, true, true, true], 'out')).s, fist = scores(hand([false, false, false, false], 'in')).s;
  assert.ok(open.open > .75, 'aberta: ' + open.open); assert.ok(open.fist < .25);
  assert.ok(fist.fist > .75, 'punho: ' + fist.fist); assert.ok(fist.open < .25);
  assert.ok(scores(hand([true, false, false, true], 'in')).s.horns > .75);
});

test('gestos personalizados: o mesmo gesto maior, deslocado e girado ainda casa', async () => {
  const { featureOf, dist, matchCustom } = await import('../src/magic/customgest.js');
  const h = hand([true, false, false, true], 'in'); // chifrinho
  const move = (r, k, dx, dy, a) => r.map(p => { const x = p.x * k, y = p.y * k; return { x: x * Math.cos(a) - y * Math.sin(a) + dx, y: x * Math.sin(a) + y * Math.cos(a) + dy, z: (p.z || 0) * k }; });
  const f0 = featureOf(h), f1 = featureOf(move(h, 1.7, 120, -40, .4));
  assert.ok(dist(f0, f1) < .02, 'invariante: ' + dist(f0, f1));
  const list = [{ samples: [f0], th: .2, target: 'horns' }, { samples: [featureOf(hand([true, true, true, true], 'out'))], th: .2, target: 'open' }];
  assert.equal(matchCustom(move(h, .8, 10, 10, -.3), list)?.g.target, 'horns');
  assert.equal(matchCustom(hand([false, false, false, false], 'in'), list), null, 'punho não pode casar');
});
