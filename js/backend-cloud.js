// Облачная база Supabase через её HTTP API. Доступ к строкам ограничивает RLS (supabase/schema.sql).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const base = SUPABASE_URL.replace(/\/+$/, '');
const KEY = 'konspekt.session', CACHE = 'konspekt.cache';
const RU = {
  invalid_credentials: 'Неверная почта или пароль.', email_not_confirmed: 'Сначала подтвердите почту по ссылке из письма.',
  user_already_exists: 'Такой аккаунт уже есть. Войдите с паролем.', weak_password: 'Пароль слишком простой.',
  over_email_send_rate_limit: 'Слишком много писем. Попробуйте позже.', same_password: 'Новый пароль совпадает со старым.',
};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const home = () => location.origin + location.pathname;
const authError = text => Object.assign(Error(text), { auth: true });
let session = read();

function save(s) {
  session = s && {
    access_token: s.access_token, refresh_token: s.refresh_token,
    expires_at: s.expires_at || Math.floor(Date.now() / 1000) + Number(s.expires_in),
    user: { id: s.user.id, email: s.user.email },
  };
  if (session) localStorage.setItem(KEY, JSON.stringify(session)); else { localStorage.removeItem(KEY); localStorage.removeItem(CACHE); }
}
async function call(path, { method = 'GET', body, token: t, headers = {} } = {}) {
  let r;
  try {
    r = await fetch(base + path, {
      method, body: body && JSON.stringify(body),
      headers: { apikey: SUPABASE_KEY, ...(t && { authorization: 'Bearer ' + t }), ...(body && { 'content-type': 'application/json' }), ...headers },
    });
  } catch { throw Error('Нет связи с базой. Проверьте интернет или попробуйте другую сеть: Wi-Fi вместо мобильной или наоборот.'); }
  let data = null;
  try { data = JSON.parse(await r.text()); } catch { /* пустой ответ */ }
  if (r.status === 401 && path.startsWith('/rest/')) { save(null); throw authError('Сессия закончилась, войдите заново.'); }
  if (!r.ok) throw Object.assign(Error(RU[data?.error_code] || data?.msg || data?.message || `Ошибка базы (${r.status}).`), { status: r.status });
  return data;
}
async function token() {
  const fresh = () => session && session.expires_at - 60 > Date.now() / 1000;
  if (fresh()) return session.access_token;
  const renew = async () => {
    session = read(); // другая вкладка могла уже обновить сессию
    if (fresh()) return;
    if (!session) throw authError('Войдите заново.');
    try { save(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } })); }
    catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) { save(null); throw authError('Сессия закончилась, войдите заново.'); }
      throw e;
    }
  };
  await (navigator.locks ? navigator.locks.request('konspekt-token', renew) : renew());
  return session.access_token;
}

export const mode = 'cloud';
export const email = () => session?.user.email;
export let recovery = false;
export async function resume() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has('error_description')) { history.replaceState(null, '', home()); throw Error('Ссылка недействительна или устарела.'); }
  if (p.has('access_token')) {
    history.replaceState(null, '', home());
    const user = await call('/auth/v1/user', { token: p.get('access_token') });
    save({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in'), user });
    recovery = p.get('type') === 'recovery';
  } else session = read();
  return !!session;
}
export async function signUp(mail, password) {
  const r = await call('/auth/v1/signup?redirect_to=' + encodeURIComponent(home()), { method: 'POST', body: { email: mail, password } });
  // Для занятой почты Supabase отвечает «успехом» без identities и письма не шлёт.
  if (r.identities?.length === 0) throw Error(RU.user_already_exists);
  if (!r.access_token) return false; // нужно подтвердить почту
  save(r);
  return true;
}
export const signIn = async (mail, password) => save(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: mail, password } }));
export async function signOut() {
  try { await call('/auth/v1/logout?scope=local', { method: 'POST', token: await token() }); } catch { /* выходим и без сети */ }
  save(null);
}
export const recover = mail => call('/auth/v1/recover?redirect_to=' + encodeURIComponent(home()), { method: 'POST', body: { email: mail } });
export async function load() {
  const db = { students: [], lessons: [], payments: [], settings: [] }, size = 500;
  for (let from = 0; ; from += size) {
    const rows = await call(`/rest/v1/records?select=collection,data&order=collection,id&limit=${size}&offset=${from}`, { token: await token() });
    rows.forEach(r => db[r.collection]?.push(r.data));
    if (rows.length < size) return db;
  }
}
// Копия на устройстве живёт до выхода из аккаунта.
export function cached() {
  try { const c = JSON.parse(localStorage.getItem(CACHE)); return c && c.uid === session?.user.id ? c.db : null; } catch { return null; }
}
export function remember(db) {
  if (!session) return;
  try { localStorage.setItem(CACHE, JSON.stringify({ uid: session.user.id, db })); } catch { localStorage.removeItem(CACHE); }
}
export async function write(ops) {
  const t = await token();
  const rows = ops.flatMap(o => (o.put || []).map(data => ({ user_id: session.user.id, collection: o.coll, id: data.id, data, updated_at: new Date().toISOString() })));
  for (let i = 0; i < rows.length; i += 200)
    await call('/rest/v1/records?on_conflict=user_id,collection,id', { method: 'POST', token: t, body: rows.slice(i, i + 200), headers: { prefer: 'resolution=merge-duplicates,return=minimal' } });
  for (const o of ops) for (let i = 0; i < (o.del || []).length; i += 50)
    await call(`/rest/v1/records?collection=eq.${o.coll}&id=in.(${o.del.slice(i, i + 50).map(encodeURIComponent).join(',')})`, { method: 'DELETE', token: t });
}
export async function changePassword(oldPw, newPw) {
  if (!recovery) await signIn(email(), oldPw);
  await call('/auth/v1/user', { method: 'PUT', token: await token(), body: { password: newPw } });
  recovery = false;
}
export function onRemoteChange(fn) {
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - last > 15000) { last = Date.now(); fn(); }
  });
}
