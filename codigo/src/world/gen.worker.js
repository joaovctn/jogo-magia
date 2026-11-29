// Worker de geração do mundo: cada worker calcula um pedaço das linhas da grade.
// Roda fora da thread principal, então a tela de carregamento não congela.
import { HALF, GF, GN, heightFn, terrainColor, groundFlag } from './mapdata.js';
import { clamp } from '../core/math.js';

self.onmessage = ({ data }) => {
  const { task, j0, j1 } = data;
  if (task === 'heights') {
    const { G, STEP } = data, G1 = G + 1, out = new Float32Array((j1 - j0) * G1);
    for (let j = j0; j < j1; j++) for (let i = 0; i <= G; i++) out[(j - j0) * G1 + i] = heightFn(-HALF + i * STEP, -HALF + j * STEP);
    self.postMessage({ j0, out }, [out.buffer]); // "transfere" o buffer: sem cópia
  } else if (task === 'colors') {
    const { G, STEP, heights } = data, G1 = G + 1, n = (j1 - j0) * G1;
    const col = new Float32Array(n * 3), rock = new Float32Array(n);
    const H = (a, b) => heights[clamp(b, 0, G) * G1 + clamp(a, 0, G)];
    for (let j = j0; j < j1; j++) for (let i = 0; i <= G; i++) {
      const nx = H(i - 1, j) - H(i + 1, j), ny = 2 * STEP, nz = H(i, j - 1) - H(i, j + 1);
      const c = terrainColor(-HALF + i * STEP, -HALF + j * STEP, heights[j * G1 + i], ny / Math.hypot(nx, ny, nz));
      const k = (j - j0) * G1 + i;
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2]; rock[k] = c[3];
    }
    self.postMessage({ j0, col, rock }, [col.buffer, rock.buffer]);
  } else if (task === 'flags') {
    const out = new Uint8Array((j1 - j0) * GN);
    for (let j = j0; j < j1; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + (i + .5) * GF, z = -HALF + (j + .5) * GF;
      out[(j - j0) * GN + i] = groundFlag(x, z, heightFn(x, z));
    }
    self.postMessage({ j0, out }, [out.buffer]);
  }
};
