// Funções matemáticas puras: sem three.js, então também rodam dentro dos workers.
export const rand = (a, b) => a + Math.random() * (b - a);
export const rv = s => rand(-s, s);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const pick = a => a[Math.random() * a.length | 0];
