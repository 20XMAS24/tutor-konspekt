import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import * as local from './backend-local.js';
import * as cloud from './backend-cloud.js';
import { DEFAULTS } from './logic.js';

// ?local открывает прежнюю базу этого браузера, чтобы скачать из неё копию.
export const old = new URLSearchParams(location.search).has('local');
export const backend = !old && SUPABASE_URL && SUPABASE_KEY ? cloud : local;
export let db = null;
export async function load() {
  const raw = await backend.load();
  db = { ...raw, settings: { ...DEFAULTS, ...raw.settings[0] } };
}
export const clear = () => { db = null; };
// Сначала запись в базу, потом обновление экрана: несохранённого на экране не окажется.
export async function write(...ops) { await backend.write(ops); await load(); }
export const put = (coll, ...items) => write({ coll, put: items });
export const saveSettings = patch => put('settings', { ...db.settings, ...patch, id: 'main' });
