import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import * as local from './backend-local.js';
import * as cloud from './backend-cloud.js';
import { DEFAULTS } from './logic.js';

// ?local открывает прежнюю базу этого браузера, чтобы скачать из неё копию.
export const old = new URLSearchParams(location.search).has('local');
export const backend = !old && SUPABASE_URL && SUPABASE_KEY ? cloud : local;
export let db = null;
const shape = raw => ({ ...raw, settings: { ...DEFAULTS, ...raw.settings[0] } });
const remember = () => backend.remember?.({ ...db, settings: [db.settings] });
let version = 0; // меняется при записи, чтобы старый ответ сервера не затёр свежие данные
export async function load() {
  for (;;) {
    const v = version, raw = await backend.load();
    if (v !== version) continue;
    db = shape(raw);
    return remember();
  }
}
// Облачные данные с прошлого запуска: экран открывается сразу, обновление идёт следом.
export function loadCached() {
  const raw = backend.cached?.();
  if (raw) db = shape(raw);
  return !!raw;
}
export const clear = () => { db = null; };
// Сначала запись в базу, потом обновление экрана: несохранённого на экране не окажется.
export async function write(...ops) {
  version++;
  try { await backend.write(ops); } finally { version++; }
  if (!db) return;
  const next = { ...db };
  for (const { coll, put = [], del = [] } of ops) {
    if (coll === 'settings') { next.settings = { ...next.settings, ...put[0] }; continue; }
    const gone = new Set([...del, ...put.map(x => x.id)]);
    next[coll] = [...next[coll].filter(x => !gone.has(x.id)), ...put];
  }
  db = next;
  remember();
}
export const put = (coll, ...items) => write({ coll, put: items });
export const saveSettings = patch => put('settings', { ...db.settings, ...patch, id: 'main' });
