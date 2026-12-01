// Save seguro.
// • Ao salvar: guarda o valor ANTERIOR em "<chave>.bak" antes de escrever o novo.
// • Ao carregar: se o principal não abrir (JSON quebrado, tipo errado), usa a cópia de segurança.
// • fix(obj): função que conserta valores absurdos (ex.: cristais NaN ou negativos) antes de usar.
// O localStorage em si grava de uma vez; o perigo real é um valor ruim entrar no save e quebrar
// TODA abertura do jogo daí em diante. A cópia + a checagem impedem esse "save envenenado".
export function loadJSON(key, fallback, fix = x => x) {
  for (const k of [key, key + '.bak']) {
    try {
      const raw = localStorage.getItem(k); if (raw == null) continue;
      const v = JSON.parse(raw);
      if (v === null || typeof v !== typeof fallback || Array.isArray(v) !== Array.isArray(fallback)) continue;
      if (k !== key) console.warn(`[save] ${key} estava inválido; usei a cópia de segurança`);
      return fix(v);
    } catch { /* tenta a cópia */ }
  }
  return fallback;
}
const lastGood = {};
export function saveJSON(key, value) {
  try {
    const txt = JSON.stringify(value);
    if (txt.length > 900_000) { console.warn(`[save] ${key} grande demais (${txt.length})`); return false; }
    JSON.parse(txt); // garante que dá para ler de volta
    const prev = lastGood[key] ?? localStorage.getItem(key);
    if (prev && prev !== txt) localStorage.setItem(key + '.bak', prev);
    localStorage.setItem(key, txt); lastGood[key] = txt; return true;
  } catch (e) { console.warn('[save] falhou', key, e?.name); return false; } // QuotaExceeded, modo privado...
}
// número válido entre min e max (senão volta ao padrão)
export const num = (v, def = 0, min = 0, max = 1e9) => Number.isFinite(v) && v >= min && v <= max ? v : def;
