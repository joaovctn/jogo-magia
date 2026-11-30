// Conta na sua API: login com JWT e progresso salvo na nuvem (para jogar no celular e no PC).
// @imports-begin
import { API_URL } from '../config.js';
import { $ } from '../core/util.js';
// @imports-end
// O token fica no localStorage e vai no cabeçalho "Authorization: Bearer ..." de cada pedido.
const KEYS = ['reino-meta', 'reino-stats', 'reino-conq', 'reino-baus'];
export const account = { user: null, token: null };
try { Object.assign(account, JSON.parse(localStorage.getItem('reino-conta') || '{}')); } catch { /* sem conta */ }
const keep = () => { try { localStorage.setItem('reino-conta', JSON.stringify(account)); } catch { /* ignora */ } };
async function call(path, method = 'GET', body) {
  if (!API_URL) throw new Error('A API ainda não está configurada (API_URL em config.js)');
  const r = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(account.token ? { Authorization: `Bearer ${account.token}` } : {}) }, body: body && JSON.stringify(body) });
  if (r.status === 401 && account.token && path !== '/api/auth/login') { logout(); throw new Error('Sessão expirada, entre de novo'); }
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || data?.title || `Erro ${r.status}`);
  return data;
}
export async function login(user, pass, register = false) {
  const d = await call(register ? '/api/auth/register' : '/api/auth/login', 'POST', { username: user, password: pass });
  account.user = d.username; account.token = d.token; keep(); return d;
}
export function logout() { account.user = account.token = null; keep(); }
export async function cloudSave() {
  const data = {}; for (const k of KEYS) data[k] = localStorage.getItem(k);
  return call('/api/save', 'PUT', { json: JSON.stringify(data) });
}
export async function cloudLoad() {
  const d = await call('/api/save'); if (!d) return false;
  const data = JSON.parse(d.json); for (const k of KEYS) if (data[k]) localStorage.setItem(k, data[k]);
  return true;
}
// depois de cada partida, se estiver logado, salva sozinho (sem travar o jogo se falhar)
export function autoSave() { if (account.token && API_URL) cloudSave().catch(() => {}); }
export function renderAccount() {
  const on = !!account.token;
  $('acclogged').hidden = !on; $('accform').hidden = on;
  if (on) $('accuser').textContent = account.user;
  $('accmsg').textContent = API_URL ? '' : '⚠️ A API ainda não foi publicada. Veja o guia (DEPLOY.md) e coloque a URL em config.js.';
}
export function initAccountUi() {
  const msg = t => { $('accmsg').textContent = t; };
  const go = async reg => { try { msg('...'); await login($('accname').value.trim(), $('accpass').value, reg); $('accpass').value = ''; renderAccount(); msg(reg ? 'Conta criada!' : 'Bem-vindo!'); } catch (e) { msg('❌ ' + e.message); } };
  $('acclogin').onclick = () => go(false);
  $('accreg').onclick = () => go(true);
  $('acclogout').onclick = () => { logout(); renderAccount(); };
  $('accsave').onclick = async () => { try { await cloudSave(); msg('☁️ Progresso salvo na nuvem'); } catch (e) { msg('❌ ' + e.message); } };
  $('accload').onclick = async () => { try { if (await cloudLoad()) { msg('Carregado! Recarregando...'); setTimeout(() => location.reload(), 800); } else msg('Nada salvo ainda'); } catch (e) { msg('❌ ' + e.message); } };
  $('accbtn').onclick = () => { renderAccount(); $('accov').hidden = false; };
}
