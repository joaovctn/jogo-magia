// Ruído procedural (puro: roda também nos workers)
// @exported
export function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x *= 2; y *= 2; a *= .5; } return s / (1 - Math.pow(.5, o)); }
export const PERM = Float32Array.from({ length: 4096 }, Math.random);
export function tnoise(x, y, px, py = px) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (a, b) => PERM[(((a % px) + px) % px) * 64 + (((b % py) + py) % py)];
  const A = h(ix, iy), B = h(ix + 1, iy), C = h(ix, iy + 1), D = h(ix + 1, iy + 1);
  return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v;
}
export function tfbm(x, y, p, o = 4) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * tnoise(x, y, p); x *= 2; y *= 2; p *= 2; a *= .5; } return s / (1 - Math.pow(.5, o)); }
