// Regressão da v16: ao reescrever o quadro, 10 sistemas (diálogo do Aldric, cooperativo, controle...)
// foram importados mas nunca chamados. Este teste garante que toda função update* importada no main.js é chamada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('toda função update* importada no main.js é chamada no quadro', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const imported = [...src.matchAll(/^import \{([^}]*)\} from/gm)].flatMap(m => m[1].split(',').map(x => x.trim().split(' as ').pop()));
  const body = src.replace(/^import .*$/gm, '');
  const missing = imported.filter(n => /^update[A-Z]/.test(n) && !new RegExp(`\\b${n}\\(`).test(body));
  assert.deepEqual(missing, [], 'importadas e nunca chamadas: ' + missing.join(', '));
});
