// Calibração salva no aparelho: cada pessoa, mão e câmera têm medidas diferentes.
import { DEFAULT_CALIB } from './classify.js';
export const calib = { ...DEFAULT_CALIB };
try { Object.assign(calib, JSON.parse(localStorage.getItem('reino-calib') || '{}')); } catch { /* sem calibração salva */ }
export const hasCalib = () => { try { return !!localStorage.getItem('reino-calib'); } catch { return false; } };
export function saveCalib(values) { Object.assign(calib, values); try { localStorage.setItem('reino-calib', JSON.stringify(calib)); } catch { /* ignora */ } }
export function resetCalib() { Object.assign(calib, DEFAULT_CALIB); try { localStorage.removeItem('reino-calib'); } catch { /* ignora */ } }

// ===== perfis: cada pessoa da casa guarda a própria calibração =====
// A calibração "ativa" continua em reino-calib (o resto do jogo não muda nada);
// os perfis ficam em reino-perfis e trocar de perfil só copia de um para o outro.
const PK = 'reino-perfis', CK = 'reino-perfil';
const readP = () => { try { return JSON.parse(localStorage.getItem(PK) || '{}'); } catch { return {}; } };
const writeP = p => { try { localStorage.setItem(PK, JSON.stringify(p)); } catch { /* ignora */ } };
export const profileName = () => { try { return localStorage.getItem(CK) || 'Eu'; } catch { return 'Eu'; } };
export const profileList = () => { const p = readP(), cur = profileName(); if (!p[cur]) p[cur] = hasCalib() ? { ...calib } : null; return Object.keys(p); };
// troca de perfil: guarda a calibração atual no perfil antigo e carrega a do novo
// (perfil novo sem calibração → volta ao padrão; o jogo pede o tutorial na próxima partida)
export function switchProfile(name) {
  name = String(name || '').trim().slice(0, 20); if (!name) return false;
  const p = readP(); p[profileName()] = hasCalib() ? { ...calib } : null;
  try { localStorage.setItem(CK, name); } catch { /* ignora */ }
  if (p[name]) saveCalib(p[name]); else resetCalib();
  p[name] ??= null; writeP(p); return true;
}
export function deleteProfile(name) { const p = readP(); if (name === profileName() || !(name in p)) return false; delete p[name]; writeP(p); return true; }
