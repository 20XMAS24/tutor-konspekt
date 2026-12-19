// База в браузере (IndexedDB). Данные зашифрованы ключом из пароля: PBKDF2 + AES-GCM.
const enc = new TextEncoder(), dec = new TextDecoder();
const ITER = 600000;
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('konspekt') : null;
let session = null, conn;

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('konspekt', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('accounts', { keyPath: 'email' }); r.result.createObjectStore('session'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function idb(store, mode, fn) {
  const db = await (conn ??= open());
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
async function derive(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, blob: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))) };
}
const unseal = async (key, acc) => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: acc.iv }, key, acc.blob)));
const account = mail => idb('accounts', 'readonly', s => s.get(mail));
const start = async (mail, key) => { session = { email: mail, key }; await idb('session', 'readwrite', s => s.put(session, 'current')); };
const lock = fn => navigator.locks ? navigator.locks.request('konspekt-db', fn) : fn();
const empty = () => ({ students: [], lessons: [], payments: [], settings: [] });

export const mode = 'local';
export const email = () => session?.email;
export async function resume() {
  session = await idb('session', 'readonly', s => s.get('current')) || null;
  return !!session;
}
export async function signUp(mail, password) {
  if (await account(mail)) throw Error('Такой аккаунт уже есть в этом браузере. Войдите с паролем.');
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await derive(password, salt);
  const sealed = await seal(key, empty());
  await idb('accounts', 'readwrite', s => s.add({ email: mail, salt, ...sealed }));
  await start(mail, key);
  return true;
}
export async function signIn(mail, password) {
  const acc = await account(mail);
  if (!acc) throw Error('В этом браузере нет такого аккаунта. Проверьте почту или зарегистрируйтесь.');
  const key = await derive(password, acc.salt);
  try { await unseal(key, acc); } catch { throw Error('Неверный пароль.'); }
  await start(mail, key);
}
export async function signOut() {
  session = null;
  await idb('session', 'readwrite', s => s.delete('current'));
  channel?.postMessage('changed');
}
export async function load() {
  try { return { ...empty(), ...await unseal(session.key, await account(session.email)) }; }
  catch { await signOut(); throw Object.assign(Error('Войдите заново.'), { auth: true }); }
}
export const write = ops => lock(async () => {
  const db = await load(), acc = await account(session.email);
  for (const { coll, put = [], del = [] } of ops) {
    const gone = new Set([...del, ...put.map(x => x.id)]);
    db[coll] = [...db[coll].filter(x => !gone.has(x.id)), ...put];
  }
  const sealed = await seal(session.key, db);
  await idb('accounts', 'readwrite', s => s.put({ ...acc, ...sealed }));
  channel?.postMessage('changed');
});
export const changePassword = (oldPw, newPw) => lock(async () => {
  const acc = await account(session.email);
  let data;
  try { data = await unseal(await derive(oldPw, acc.salt), acc); } catch { throw Error('Текущий пароль указан неверно.'); }
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await derive(newPw, salt);
  const sealed = await seal(key, data);
  await idb('accounts', 'readwrite', s => s.put({ email: acc.email, salt, ...sealed }));
  await start(acc.email, key);
});
export const onRemoteChange = fn => channel?.addEventListener('message', fn);
