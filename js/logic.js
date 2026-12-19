// Чистая логика без браузера: даты, деньги, рекомендации, напоминания.
export const DEFAULTS = { id: 'main', name: '', subject: '', bio: '', rate: 1500, duration: 60, dayStart: 9, dayEnd: 21, chargeNoShow: false, theme: 'auto', design: 'tetrad', remind: true, remindMinutes: [60, 10], sound: true };
export const STATUS = { planned: 'Запланирован', done: 'Проведён', canceled: 'Отменён', noshow: 'Неявка' };

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return ymd(d); };
export const monday = s => addDays(s, -((day(s).getDay() + 6) % 7));
export const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const startOf = l => { const d = day(l.date); d.setHours(0, mins(l.time)); return d; };
export const endOf = l => new Date(+startOf(l) + l.duration * 60000);
export const endTime = l => hhmm((mins(l.time) + l.duration) % 1440);
export const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
export const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const ruDate = s => day(s).toLocaleDateString('ru-RU');
export const names = (db, l) => l.studentIds.map(id => db.students.find(s => s.id === id)?.name).filter(Boolean).join(', ') || 'Без ученика';

// Длительность словами: 24 мин, 2 ч 30 мин, 3 дн
export const span = m => m < 60 ? `${m} мин` : m < 1440 ? `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}` : `${Math.round(m / 1440)} дн`;
// Окна между уроками дня, в минутах от полуночи.
export function gaps(ls) {
  const out = []; let end = null;
  for (const l of [...ls].sort(byTime)) {
    const a = mins(l.time);
    if (end !== null && a > end) out.push([end, a]);
    end = Math.max(end ?? 0, a + l.duration);
  }
  return out;
}

export const conflicts = (db, l) => db.lessons.filter(x => x.id !== l.id && x.date === l.date && x.status !== 'canceled'
  && mins(x.time) < mins(l.time) + l.duration && mins(l.time) < mins(x.time) + x.duration);

export const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
const price = (l, s) => l.price ?? s.rate;

// Цена фиксируется при проведении: новая ставка не меняет прошлые уроки.
export function applyCharges(db, l, prev) {
  if (!(l.status === 'done' || (l.status === 'noshow' && db.settings.chargeNoShow))) return { ...l, charges: {} };
  const keep = prev && prev.status === l.status && prev.price === l.price ? prev.charges || {} : {};
  return { ...l, charges: Object.fromEntries(l.studentIds.map(id => [id, keep[id] ?? l.price ?? db.students.find(s => s.id === id)?.rate ?? 0])) };
}
export const balance = (db, sid) => sum(db.payments.filter(p => p.studentId === sid).map(p => p.amount)) - sum(db.lessons.map(l => l.charges?.[sid]));
export function monthStats(db, month) {
  const ls = db.lessons.filter(l => l.date.startsWith(month));
  return {
    paid: sum(db.payments.filter(p => p.date.startsWith(month)).map(p => p.amount)),
    earned: sum(ls.flatMap(l => Object.values(l.charges || {}))),
    ahead: sum(ls.filter(l => l.status === 'planned').flatMap(l => l.studentIds.map(id => db.students.find(s => s.id === id)).filter(Boolean).map(s => price(l, s)))),
    debt: sum(db.students.map(s => Math.max(0, -balance(db, s.id)))),
    count: ls.filter(l => l.status === 'done').length,
  };
}

export function recommendations(db, now = new Date()) {
  const out = [], today = ymd(now);
  const add = (level, s, title, why, act, label, arg) => out.push({ level, sid: s?.id, who: s?.name, title, why, act, label, arg });

  db.lessons.filter(l => l.status === 'planned' && endOf(l) < now).sort(byTime).forEach(l =>
    add(1, null, 'Отметьте прошедший урок', `${names(db, l)}, ${ruDate(l.date)} в ${l.time}. Без отметки баланс и статистика неполные.`, 'lesson', 'Открыть урок', l.id));

  for (const s of db.students.filter(x => !x.archived)) {
    const mine = db.lessons.filter(l => l.studentIds.includes(s.id)).sort(byTime);
    const done = mine.filter(l => l.status === 'done');
    const next = mine.filter(l => l.status === 'planned' && startOf(l) >= now);

    const bal = balance(db, s.id);
    if (bal < 0) add(1, s, 'Напомните об оплате', `Долг ${-bal} ₽.`, 'pay', 'Внести оплату', s.id);
    else if (next[0] && db.payments.some(p => p.studentId === s.id) && bal < price(next[0], s))
      add(2, s, 'Оплата заканчивается', `На балансе ${bal} ₽, следующий урок стоит ${price(next[0], s)} ₽.`, 'pay', 'Внести оплату', s.id);

    if (!next.length) add(2, s, 'Назначьте следующий урок', done.length ? `Последний урок был ${ruDate(done.at(-1).date)}, впереди занятий нет.` : 'В расписании ещё нет занятий.', 'lesson-for', 'Назначить', s.id);

    const hw = done.filter(l => l.homework && l.homeworkDue && l.homeworkDue < today && !l.hwDone?.[s.id]);
    if (hw.length) add(2, s, 'Проверьте домашнее задание', `Не отмечено: ${hw.length}. Последнее: «${hw.at(-1).homework}».`, 'lesson', 'Открыть урок', hw.at(-1).id);

    // По каждой теме важны последняя оценка и давность.
    const topics = new Map();
    for (const l of done.filter(x => x.topic)) {
      const k = l.topic.trim().toLowerCase();
      topics.set(k, { name: l.topic.trim(), date: l.date, score: l.scores?.[s.id] ?? topics.get(k)?.score });
    }
    const all = [...topics.values()];
    const weak = all.filter(t => t.score && t.score <= 3).sort((a, b) => a.score - b.score);
    if (weak.length) add(2, s, 'Вернитесь к слабым темам', weak.slice(0, 3).map(t => `${t.name} – оценка ${t.score}`).join('; ') + '.', 'lesson-for', 'Запланировать разбор', `${s.id}|${weak[0].name}`);
    const old = all.filter(t => !weak.includes(t) && daysBetween(t.date, today) >= 21).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (old) add(3, s, `Повторите тему «${old.name}»`, `Последний урок по ней был ${daysBetween(old.date, today)} дн. назад.`, 'lesson-for', 'Запланировать', `${s.id}|${old.name}`);

    const scored = done.map(l => l.scores?.[s.id]).filter(Boolean).slice(-4);
    if (scored.length === 4 && sum(scored) / 4 >= 4.75) add(3, s, 'Можно усложнить программу', `Последние оценки: ${scored.join(', ')}.`, 'student', 'Открыть карточку', s.id);

    const left = s.examDate ? daysBetween(today, s.examDate) : -1;
    if (left >= 7 && left <= 90) {
      const planned = next.filter(l => l.date <= s.examDate).length, need = Math.floor(left / 7);
      if (planned < need) add(left <= 30 ? 1 : 2, s, 'Добавьте занятия до экзамена', `До даты цели ${left} дн., запланировано уроков: ${planned}. При одном в неделю нужно ${need}.`, 'lesson-for', 'Назначить', s.id);
    }

    const recent = mine.filter(l => l.status !== 'planned').slice(-5), missed = recent.filter(l => l.status !== 'done').length;
    if (missed >= 2) add(2, s, 'Обсудите пропуски', `Не состоялось уроков: ${missed} из последних ${recent.length}. Возможно, подойдёт другое время.`, 'student', 'Открыть карточку', s.id);
  }
  return out.sort((a, b) => a.level - b.level);
}

export const remindFor = (db, l) => l.remind === 'off' ? [] : l.remind ? [Number(l.remind)] : db.settings.remindMinutes;
// По одному напоминанию на урок, даже если подошло несколько сроков сразу.
export function dueReminders(db, now, fired) {
  if (!db.settings.remind) return [];
  const out = [];
  for (const l of db.lessons.filter(x => x.status === 'planned')) {
    const left = (startOf(l) - now) / 60000;
    if (left <= 0) continue;
    const keys = remindFor(db, l).filter(m => left <= m).map(m => `${l.id}|${l.date}|${l.time}|${m}`);
    if (keys.some(k => !fired.has(k))) out.push({ lesson: l, left: Math.ceil(left), keys });
  }
  return out;
}

const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function fold(line) {
  const e = new TextEncoder();
  let out = '', n = 0;
  for (const c of line) {
    const b = e.encode(c).length;
    if (n + b > 74) { out += '\r\n '; n = 1; }
    out += c; n += b;
  }
  return out;
}
export function ics(db, now = new Date()) {
  const f = d => ymd(d).replaceAll('-', '') + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Konspekt//RU', 'CALSCALE:GREGORIAN'];
  for (const l of db.lessons.filter(x => x.status === 'planned' && startOf(x) > now).sort(byTime)) {
    const title = 'Урок: ' + names(db, l), about = [l.topic, l.link].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', `UID:${l.id}@konspekt`, 'DTSTAMP:' + stamp, 'DTSTART:' + f(startOf(l)), 'DTEND:' + f(endOf(l)), 'SUMMARY:' + icsText(title));
    if (about) lines.push('DESCRIPTION:' + icsText(about));
    for (const m of db.settings.remind ? remindFor(db, l) : []) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(title), `TRIGGER:-PT${m}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

// Проверка резервной копии перед загрузкой.
export function checkBackup(x) {
  const id = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v), date = v => /^\d{4}-\d\d-\d\d$/.test(v), num = v => Number.isFinite(v);
  const ok = x && ['students', 'lessons', 'payments'].every(k => Array.isArray(x[k]))
    && x.students.every(s => id(s.id) && typeof s.name === 'string' && num(s.rate))
    && x.lessons.every(l => id(l.id) && date(l.date) && /^\d\d:\d\d$/.test(l.time) && num(l.duration) && STATUS[l.status] && Array.isArray(l.studentIds) && l.studentIds.every(id))
    && x.payments.every(p => id(p.id) && id(p.studentId) && date(p.date) && num(p.amount));
  if (!ok) throw Error('Это не похоже на резервную копию «Конспекта».');
  return x;
}
