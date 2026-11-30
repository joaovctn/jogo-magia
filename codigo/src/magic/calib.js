// Calibração salva no aparelho: cada pessoa, mão e câmera têm medidas diferentes.
import { DEFAULT_CALIB } from './classify.js';
export const calib = { ...DEFAULT_CALIB };
try { Object.assign(calib, JSON.parse(localStorage.getItem('reino-calib') || '{}')); } catch { /* sem calibração salva */ }
export const hasCalib = () => { try { return !!localStorage.getItem('reino-calib'); } catch { return false; } };
export function saveCalib(values) { Object.assign(calib, values); try { localStorage.setItem('reino-calib', JSON.stringify(calib)); } catch { /* ignora */ } }
export function resetCalib() { Object.assign(calib, DEFAULT_CALIB); try { localStorage.removeItem('reino-calib'); } catch { /* ignora */ } }
