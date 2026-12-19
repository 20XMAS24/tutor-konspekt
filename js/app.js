import { $, toast, modal, closeModal, download, plural } from './ui.js';
import { db, backend, load, loadCached, clear, write, put, saveSettings } from './store.js';
import * as L from './logic.js';
import * as V from './views.js';

const uid = () => crypto.randomUUID();
const today = () => L.ymd(new Date());
const ui = { week: L.monday(today()), day: today(), q: '', archived: false, month: today().slice(0, 7), tab: 'in', view: localStorage.getItem('konspekt.view') === 'day' ? 'day' : 'week' };
const find = (coll, id) => db[coll].find(x => x.id === id);

// ---------- Экран ----------
function render() {
  if (!db) { $('#app').innerHTML = V.auth(ui.tab); bar(); return; }
  const [page, id] = location.hash.replace(/^#\/?/, '').split('/');
  const views = { today: V.today, schedule: () => V.schedule(ui), students: () => id ? V.student(id) : V.students(ui), finance: () => V.finance(ui), recs: V.recs, settings: V.settings };
  const name = Object.hasOwn(views, page) ? page : 'today';
  $('#app').innerHTML = V.shell(name, views[name]());
  document.title = V.NAV.find(n => n[0] === name)[1] + ' – Конспект';
  bar();
}
// Полоса состояния телефона – в цвет верха страницы.
function bar() {
  const color = getComputedStyle($('#app').firstElementChild.nextElementSibling || $('#app').firstElementChild).getPropertyValue('--bar').trim();
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = color; });
}
function theme() {
  if (db) for (const k of ['theme', 'design']) localStorage.setItem('konspekt.' + k, db.settings[k] || L.DEFAULTS[k]);
  applyTheme();
}
async function enter() { await load(); theme(); render(); checkReminders(); }
// Обновление в фоне: не трогаем экран, если на нём что-то вводят.
async function sync() {
  try {
    await load(); theme();
    if (!$('#dlg').open && !$('[data-form="settings"]') && document.activeElement?.tagName !== 'INPUT') render();
    checkReminders();
  } catch (e) { if (e.auth) fail(e); else toast('Нет связи. Показаны сохранённые данные, изменения пока не сохранятся.', 'bad'); }
}
function leave(message) { clear(); closeModal(); history.replaceState(null, '', location.pathname); ui.tab = 'in'; ui.q = ''; render(); if (message) toast(message, 'bad'); }
function fail(e, form) {
  console.error(e);
  if (e.auth) return leave(e.message);
  const box = form && $('.error', form);
  if (box) { box.textContent = e.message; box.scrollIntoView({ block: 'center' }); } else toast(e.message || 'Не получилось. Попробуйте ещё раз.', 'bad');
}
const saved = text => { closeModal(); render(); if (text) toast(text); };

// ---------- Открытие окон ----------
const newStudent = () => ({ name: '', subject: db.settings.subject, grade: '', rate: db.settings.rate, phone: '', parent: '', parentPhone: '', goal: '', examDate: '', notes: '', color: V.COLORS[db.students.length % V.COLORS.length] });
function openLesson(patch = {}) {
  if (!db.students.some(s => !s.archived)) { toast('Сначала добавьте ученика.'); return modal('Новый ученик', V.studentForm(newStudent())); }
  const next = L.hhmm(Math.min(23, new Date().getHours() + 1) * 60);
  modal('Новый урок', V.lessonForm({ studentIds: [], date: today(), time: next, duration: db.settings.duration, topic: '', link: '', ...patch }));
}
const removeLessons = async ids => { await write({ coll: 'lessons', del: ids }); saved(ids.length > 1 ? `Удалено: ${plural(ids.length, 'урок', 'урока', 'уроков')}.` : 'Урок удалён.'); };

const actions = {
  close: closeModal,
  skip: () => $('#main').focus(),
  'auth-tab': a => { ui.tab = a; render(); },
  signout: async () => { await backend.signOut(); leave(); },
  week: a => { const n = Number(a); ui.week = n ? L.addDays(ui.week, n) : L.monday(today()); ui.day = n ? L.addDays(ui.day, n) : today(); render(); },
  day: a => { ui.day = a; render(); },
  'day-open': a => { ui.day = a; actions.view('day'); },
  view: a => { ui.view = a; localStorage.setItem('konspekt.view', a); render(); },
  month: a => { const d = L.day(ui.month + '-01'); d.setMonth(d.getMonth() + Number(a)); ui.month = L.ymd(d).slice(0, 7); render(); },
  'archive-tab': () => { ui.archived = !ui.archived; render(); },

  student: a => { location.hash = '#/students/' + a; },
  'student-new': () => modal('Новый ученик', V.studentForm(newStudent())),
  'student-edit': a => modal('Карточка ученика', V.studentForm(find('students', a))),
  'student-archive': async a => { const s = find('students', a); await put('students', { ...s, archived: !s.archived }); saved(s.archived ? 'Ученик снова в списке.' : 'Ученик перенесён в архив.'); },
  'student-del': a => modal('Удалить ученика?', V.confirmBox(`${find('students', a).name}: исчезнут карточка, оплаты и индивидуальные уроки. Вернуть их можно будет только из резервной копии.`, [['Отмена', 'close', ''], ['Удалить', 'student-del-yes', a, 'danger']])),
  'student-del-yes': async a => {
    const mine = db.lessons.filter(l => l.studentIds.includes(a)), drop = (o = {}) => { const { [a]: _, ...rest } = o; return rest; };
    const group = mine.filter(l => l.studentIds.length > 1).map(l => ({ ...l, studentIds: l.studentIds.filter(x => x !== a), charges: drop(l.charges), scores: drop(l.scores), hwDone: drop(l.hwDone) }));
    await write({ coll: 'lessons', put: group, del: mine.filter(l => l.studentIds.length === 1).map(l => l.id) }, { coll: 'payments', del: db.payments.filter(p => p.studentId === a).map(p => p.id) }, { coll: 'students', del: [a] });
    location.hash = '#/students'; saved('Ученик удалён.');
  },

  'lesson-new': () => openLesson({ date: location.hash.startsWith('#/schedule') ? ui.day : today() }),
  'lesson-at': a => { const [date, time] = a.split('|'); openLesson({ date, time }); },
  'lesson-for': a => { const [sid, ...t] = a.split('|'); openLesson({ studentIds: [sid], topic: t.join('|') }); },
  lesson: a => modal('Урок', V.lessonForm(find('lessons', a))),
  'lesson-done': async a => { const l = find('lessons', a); await put('lessons', L.applyCharges(db, { ...l, status: 'done' }, l)); render(); toast('Урок проведён, оплата списана с баланса.'); },
  'lesson-del': a => {
    const l = find('lessons', a), later = l.series ? db.lessons.filter(x => x.series === l.series && x.status === 'planned' && x.date >= l.date) : [];
    modal('Удалить урок?', V.confirmBox(`${L.names(db, l)}, ${L.ruDate(l.date)} в ${l.time}. Отменить удаление нельзя.`, [['Отмена', 'close', ''], ...(later.length > 1 ? [[`Этот и следующие (${later.length})`, 'lesson-del-series', a, 'danger']] : []), ['Только этот', 'lesson-del-yes', a, 'danger']]));
  },
  'lesson-del-yes': a => removeLessons([a]),
  'lesson-del-series': a => { const l = find('lessons', a); return removeLessons([...new Set([a, ...db.lessons.filter(x => x.series === l.series && x.status === 'planned' && x.date >= l.date).map(x => x.id)])]); },

  pay: a => db.students.some(s => !s.archived) || a ? modal('Оплата', V.payForm(a)) : toast('Сначала добавьте ученика.'),
  'pay-del': a => { const p = find('payments', a); modal('Удалить оплату?', V.confirmBox(`${find('students', p.studentId)?.name || 'Ученик'}, ${p.amount} ₽ от ${L.ruDate(p.date)}. Баланс пересчитается.`, [['Отмена', 'close', ''], ['Удалить', 'pay-del-yes', a, 'danger']])); },
  'pay-del-yes': async a => { await write({ coll: 'payments', del: [a] }); saved('Оплата удалена.'); },

  password: () => modal('Смена пароля', V.passwordForm(false)),
  'notify-on': async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Уведомления включены.' : 'Браузер не разрешил уведомления.'); const b = $('[data-act="notify-on"]'); if (b && p === 'granted') b.outerHTML = '<span class="tag done">Уведомления включены</span>'; },
  'notify-test': () => notify('Проверка напоминания', 'Так будет выглядеть напоминание об уроке.', 'test'),
  ics: () => {
    const n = db.lessons.filter(l => l.status === 'planned' && L.startOf(l) > new Date()).length;
    if (!n) return toast('Будущих уроков нет.');
    download('uroki.ics', 'text/calendar;charset=utf-8', L.ics(db)); toast(`В файле ${plural(n, 'урок', 'урока', 'уроков')}. Откройте его в календаре.`);
  },
  export: () => { const { students, lessons, payments, settings } = db; download(`konspekt-${today()}.json`, 'application/json', JSON.stringify({ students, lessons, payments, settings: [settings] }, null, 2)); },
  import: () => $('#import').click(),
  'import-yes': async () => {
    const b = ui.backup, old = c => db[c].map(x => x.id).filter(id => !b[c].some(y => y.id === id));
    await write(...['students', 'lessons', 'payments'].map(coll => ({ coll, put: b[coll], del: old(coll) })), ...(b.settings?.[0] ? [{ coll: 'settings', put: [{ ...L.DEFAULTS, ...b.settings[0], id: 'main' }] }] : []));
    ui.backup = null; theme(); saved('Копия загружена.');
  },
};

// ---------- Формы ----------
const text = (f, k) => String(f.get(k) || '').trim();
const forms = {
  signin: async f => { await backend.signIn(text(f, 'email').toLowerCase(), f.get('password')); await enter(); },
  signup: async f => {
    const name = text(f, 'name');
    localStorage.setItem('konspekt.newname', name);
    if (!await backend.signUp(text(f, 'email').toLowerCase(), f.get('password'))) { ui.tab = 'in'; render(); return toast('Мы отправили письмо. Откройте ссылку в нём, чтобы войти.'); }
    await enter();
    await firstName();
  },
  recover: async f => { await backend.recover(text(f, 'email').toLowerCase()); ui.tab = 'in'; render(); toast('Если такой аккаунт есть, письмо уже отправлено.'); },
  student: async (f, form) => {
    const old = form.dataset.id && find('students', form.dataset.id), s = { ...old, id: old ? old.id : uid(), rate: Number(f.get('rate')), color: f.get('color') || V.COLORS[0] };
    for (const k of ['name', 'subject', 'grade', 'phone', 'parent', 'parentPhone', 'goal', 'examDate', 'notes']) s[k] = text(f, k);
    if (!s.name) throw Error('Укажите имя ученика.');
    await put('students', s); saved(old ? 'Карточка сохранена.' : 'Ученик добавлен.');
  },
  lesson: async (f, form) => {
    const old = form.dataset.id ? find('lessons', form.dataset.id) : null, ids = f.getAll('studentIds');
    if (!ids.length) throw Error('Выберите хотя бы одного ученика.');
    const l = { status: 'planned', homework: '', homeworkDue: '', notes: '', ...old, id: old ? old.id : uid(), studentIds: ids, date: f.get('date'), time: f.get('time'), duration: Number(f.get('duration')), topic: text(f, 'topic'), link: text(f, 'link'), remind: f.get('remind') || null, price: f.get('price') === '' ? null : Number(f.get('price')) };
    if (L.mins(l.time) + l.duration > 1440) throw Error('Урок должен закончиться до полуночи.');
    if (l.link && !/^https?:\/\//i.test(l.link)) throw Error('Ссылка должна начинаться с https://');
    if (old) {
      l.status = f.get('status');
      for (const k of ['homework', 'homeworkDue', 'notes']) l[k] = text(f, k);
      l.scores = Object.fromEntries(ids.map(id => [id, Number(f.get('score-' + id))]).filter(x => x[1]));
      l.hwDone = Object.fromEntries(ids.filter(id => f.has('hw-' + id)).map(id => [id, true]));
    }
    const weeks = old ? 1 : Number(f.get('weeks')), series = weeks > 1 ? uid() : old?.series;
    const list = [...Array(weeks)].map((_, i) => ({ ...l, id: i ? uid() : l.id, date: L.addDays(l.date, i * 7), series }));
    // О накладке предупреждаем один раз, повторное нажатие сохраняет.
    const moved = !old || old.date !== l.date || old.time !== l.time || old.duration !== l.duration;
    const clash = moved && l.status !== 'canceled' ? list.flatMap(x => L.conflicts(db, x)) : [], sign = clash.map(x => x.id).join() + l.date + l.time + l.duration;
    if (clash.length && form.dataset.clash !== sign) { form.dataset.clash = sign; throw Error(`Накладка: ${L.names(db, clash[0])}, ${L.ruDate(clash[0].date)} в ${clash[0].time}${clash.length > 1 ? ` и ещё ${clash.length - 1}` : ''}. Нажмите ещё раз, чтобы всё равно сохранить.`); }
    await put('lessons', ...list.map(x => L.applyCharges(db, x, old)));
    saved(old ? 'Урок сохранён.' : weeks > 1 ? `Добавлено: ${plural(weeks, 'урок', 'урока', 'уроков')}.` : 'Урок добавлен.');
  },
  pay: async f => { await put('payments', { id: uid(), studentId: f.get('studentId'), amount: Number(f.get('amount')), date: f.get('date'), note: text(f, 'note') }); saved('Оплата внесена.'); },
  password: async f => { await backend.changePassword(f.get('old'), f.get('new')); saved('Пароль изменён.'); },
  settings: async f => {
    const s = { rate: Number(f.get('rate')), duration: Number(f.get('duration')), dayStart: Number(f.get('dayStart')), dayEnd: Number(f.get('dayEnd')) };
    for (const k of ['name', 'subject', 'bio']) s[k] = text(f, k);
    for (const k of ['chargeNoShow', 'remind', 'sound']) s[k] = f.has(k);
    s.remindMinutes = [...new Set([...f.getAll('remindMinutes'), f.get('customMinutes')].map(Number).filter(Boolean))].sort((a, b) => b - a);
    if (s.dayEnd <= s.dayStart) throw Error('Конец дня должен быть позже начала.');
    if (s.remind && !s.remindMinutes.length) throw Error('Выберите, за сколько напоминать об уроке.');
    await saveSettings(s); theme(); render(); toast('Настройки сохранены.'); checkReminders();
  },
};
// Имя из регистрации дописываем после первого входа: в облаке он может случиться позже, по ссылке из письма.
async function firstName() {
  const name = localStorage.getItem('konspekt.newname');
  if (!name) return;
  localStorage.removeItem('konspekt.newname');
  if (!db.settings.name) { await saveSettings({ name }); render(); }
}

// ---------- События ----------
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (el) {
    if (el.tagName === 'A') e.preventDefault();
    el.disabled = true;
    try { await actions[el.dataset.act](el.dataset.arg); } catch (err) { fail(err, el.closest('#dlg')); } finally { el.disabled = false; }
    return;
  }
  const col = e.target.closest('.day-col');
  if (col && db) openLesson({ date: col.dataset.date, time: slot(col, e.clientY, 30) });
});
document.addEventListener('submit', async e => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const button = $('button.primary', form), box = $('.error', form);
  if (button.disabled) return;
  if (box) box.textContent = '';
  button.disabled = true;
  try { await forms[form.dataset.form](new FormData(form), form); } catch (err) { fail(err, form); } finally { button.disabled = false; }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.q = e.target.value; $('#list').innerHTML = V.studentList(ui); }
  const pay = e.target.closest('[data-form="pay"]');
  if (pay && ['count', 'studentId'].includes(e.target.name) && pay.count.value) pay.amount.value = pay.count.value * find('students', pay.studentId.value).rate;
});
document.addEventListener('change', async e => {
  // Дизайн и тема применяются сразу, остальные поля настроек при этом не сбрасываются.
  if (['design', 'theme'].includes(e.target.name) && e.target.closest('[data-form="settings"]')) {
    const k = e.target.name, old = db.settings[k];
    try { await saveSettings({ [k]: e.target.value }); } catch (err) { fail(err); if (!db) return; const f = $('[data-form="settings"]'); if (f) f.elements[k].value = old; }
    theme(); bar(); return;
  }
  if (e.target.id !== 'import' || !e.target.files[0]) return;
  try {
    let data;
    try { data = JSON.parse(await e.target.files[0].text()); } catch { throw Error('Файл не читается.'); }
    ui.backup = L.checkBackup(data);
    modal('Загрузить копию?', V.confirmBox(`В файле: ${plural(data.students.length, 'ученик', 'ученика', 'учеников')}, ${plural(data.lessons.length, 'урок', 'урока', 'уроков')}, ${plural(data.payments.length, 'оплата', 'оплаты', 'оплат')}. Текущие данные будут заменены.`, [['Отмена', 'close', ''], ['Заменить', 'import-yes', '', 'danger']]));
  } catch (err) { fail(err); }
  e.target.value = '';
});

// Перенос урока мышью
function slot(col, y, step, offset = 0) {
  const r = col.getBoundingClientRect(), { from, to } = col.dataset;
  const m = from * 60 + (y - offset - r.top) / r.height * (to - from) * 60;
  return L.hhmm(Math.max(0, Math.min(1440 - step, (step === 30 ? Math.floor : Math.round)(m / step) * step)));
}
let drag = null;
document.addEventListener('dragstart', e => { const ev = e.target.closest?.('.ev'); if (!ev) return; drag = { id: ev.dataset.id, offset: e.clientY - ev.getBoundingClientRect().top }; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragend', () => { drag = null; });
document.addEventListener('dragover', e => { if (drag && e.target.closest('.day-col')) e.preventDefault(); });
document.addEventListener('drop', async e => {
  const col = e.target.closest('.day-col');
  if (!drag || !col) return;
  e.preventDefault();
  const l = find('lessons', drag.id), moved = { ...l, date: col.dataset.date, time: slot(col, e.clientY, 15, drag.offset) };
  drag = null;
  if (moved.date === l.date && moved.time === l.time) return;
  if (L.mins(moved.time) + l.duration > 1440) return toast('Урок должен закончиться до полуночи.', 'bad');
  const clash = L.conflicts(db, moved);
  if (clash.length) return toast(`В это время уже есть урок: ${L.names(db, clash[0])}.`, 'bad');
  try { await put('lessons', moved); render(); toast(`Перенесён на ${L.ruDate(moved.date)}, ${moved.time}.`); } catch (err) { fail(err); }
});

// Листание дней пальцем в расписании
let touch = null;
document.addEventListener('touchstart', e => { touch = e.touches.length === 1 && e.target.closest('[data-swipe]') ? { n: Number(e.target.closest('[data-swipe]').dataset.swipe), x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y, n = touch.n;
  touch = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
  ui.day = L.addDays(ui.day, dx < 0 ? n : -n); ui.week = L.monday(ui.day);
  render();
}, { passive: true });

// ---------- Напоминания ----------
const FIRED = 'konspekt.fired';
let audio;
document.addEventListener('pointerdown', () => { try { audio ??= new AudioContext(); audio.resume(); } catch { /* без звука */ } });
function beep() {
  if (!audio || audio.state !== 'running') return;
  [660, 880].forEach((hz, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.2;
    o.frequency.value = hz; g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.4);
  });
}
async function notify(title, body, tag) {
  toast(`${title}. ${body}`, 'remind');
  if (db.settings.sound) beep();
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.showNotification(title, { body, tag, icon: 'icon-192.png' }); else new Notification(title, { body, tag }); } catch (e) { console.error(e); }
}
function checkReminders() {
  if (!db) return;
  let fired = [];
  try { fired = JSON.parse(localStorage.getItem(FIRED)) || []; } catch { /* начнём заново */ }
  const due = L.dueReminders(db, new Date(), new Set(fired));
  if (!due.length) return;
  localStorage.setItem(FIRED, JSON.stringify([...fired, ...due.flatMap(d => d.keys)].slice(-500)));
  for (const d of due) {
    const wait = d.left < 60 ? plural(d.left, 'минуту', 'минуты', 'минут') : d.left < 1440 ? `${Math.floor(d.left / 60)} ч${d.left % 60 ? ` ${d.left % 60} мин` : ''}` : plural(Math.round(d.left / 1440), 'день', 'дня', 'дней');
    notify(`Урок через ${wait}`, `${L.names(db, d.lesson)}, ${d.lesson.time}${d.lesson.topic ? `. ${d.lesson.topic}` : ''}`, d.lesson.id);
  }
}
// Отсчёт до урока и линия «сейчас» обновляются раз в минуту, если человек ничего не делает на экране.
let minute = 0;
function tick() {
  checkReminders();
  const m = Math.floor(Date.now() / 60000);
  if (!db || m === minute || drag || touch || $('#dlg').open || document.activeElement !== document.body || !$('[data-live]')) return;
  minute = m; render();
}
setInterval(tick, 15000);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(); bar(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

// ---------- Запуск ----------
addEventListener('hashchange', () => { if (db) { closeModal(); render(); scrollTo(0, 0); } });
backend.onRemoteChange(async () => {
  if (!db) return;
  try {
    if (!await backend.resume()) return leave();
    await sync();
  } catch (e) { fail(e); }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(console.error);
theme();
try {
  if (await backend.resume()) {
    if (!backend.recovery && loadCached()) { theme(); render(); checkReminders(); await sync(); } else await enter();
    if (db) await firstName(); if (backend.recovery) modal('Новый пароль', V.passwordForm(true));
  } else render();
} catch (e) { render(); fail(e); }
