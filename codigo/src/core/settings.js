// Configurações do jogador, salvas no aparelho.
export const settings = { music: .5, sfx: 1, sens: 1, mouseSens: 1, left: false, fps: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem('reino-config') || '{}')); } catch { /* primeira vez */ }
export function saveSettings() { try { localStorage.setItem('reino-config', JSON.stringify(settings)); } catch { /* ignora */ } }
