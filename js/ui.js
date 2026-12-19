class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const part = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : v === false || v == null ? '' : esc(v);
// Всё, что подставляется в шаблон, экранируется автоматически.
export const html = (s, ...v) => new Raw(s.reduce((a, t, i) => a + t + (i < v.length ? part(v[i]) : ''), ''));
export const $ = (q, root = document) => root.querySelector(q);
export const $$ = (q, root = document) => [...root.querySelectorAll(q)];

export function toast(text, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = text;
  // Открытое окно перекрывает страницу, поэтому сообщение показываем внутри него.
  const dlg = $('#dlg');
  let host = $('#toasts');
  if (dlg.open) host = $('.dlg-toasts', dlg) || dlg.appendChild(Object.assign(document.createElement('div'), { className: 'dlg-toasts' }));
  document.querySelectorAll('.toast:not(.remind)').forEach(x => x.remove());
  host.append(el);
  el.addEventListener('click', () => el.remove());
  setTimeout(() => el.remove(), kind === 'remind' ? 20000 : 4500);
}
export function modal(title, body) {
  const dlg = $('#dlg');
  dlg.innerHTML = html`<div class="dlg-head"><h2 id="dlg-title">${title}</h2><button type="button" class="icon" data-act="close" aria-label="Закрыть">×</button></div>${body}`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
export const closeModal = () => { if ($('#dlg').open) $('#dlg').close(); };
export const money = n => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n || 0);
export const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return `${n} ${x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c}`; };
export function download(name, type, text) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
