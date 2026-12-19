import { html, money, plural } from './ui.js';
import { db, backend, old } from './store.js';
import * as L from './logic.js';

export const COLORS = ['#2743b3', '#b3304a', '#12775a', '#9a5b00', '#7a3ea8', '#0b7285', '#a23a78', '#55606e'];
// Яркие пары «фон, текст» для дизайна «Пенал».
const BRIGHT = { '#2743b3': ['#3b5bfd', '#fff'], '#b3304a': ['#ff6a55', '#241a3d'], '#12775a': ['#1fc797', '#241a3d'], '#9a5b00': ['#ffc83a', '#241a3d'], '#7a3ea8': ['#8b3fc4', '#fff'], '#0b7285': ['#4cc9e8', '#241a3d'], '#a23a78': ['#ff8ac4', '#241a3d'], '#55606e': ['#c9c2e0', '#241a3d'] };
const tint = c => { const [k, f] = BRIGHT[c] || [c, '#fff']; return `--c:${c};--k:${k};--kf:${f}`; };
export const LOOKS = [['tetrad', 'Тетрадь', 'Клетка, красные поля, оценки ручкой'], ['line', 'Линия дня', 'Отсчёт до урока и день по часам'], ['penal', 'Пенал', 'У каждого ученика свой яркий цвет']];
const look = () => DESIGNS.includes(db.settings.design) ? db.settings.design : DESIGNS[0];
export const REMIND = [[5, '5 минут'], [10, '10 минут'], [15, '15 минут'], [30, '30 минут'], [60, '1 час'], [120, '2 часа'], [180, '3 часа'], [1440, '1 день']];
const ICON = {
  today: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', schedule: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', students: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500',
  finance: 'M3 6h18v13H3zM3 10h18M7 15h4', recs: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 11v1.500h7V14A6 6 0 0 0 12 3z', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5',
};
export const NAV = [['today', 'Сегодня'], ['schedule', 'Расписание'], ['students', 'Ученики'], ['finance', 'Оплаты'], ['recs', 'Советы'], ['settings', 'Настройки']];
const icon = n => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const st = id => db.students.find(s => s.id === id);
const color = l => st(l.studentIds[0])?.color || COLORS[7];
const short = l => l.studentIds.length > 1 ? 'Группа' : L.names(db, l).split(' ')[0];
const upcoming = now => db.lessons.filter(l => l.status === 'planned' && L.startOf(l) > now).sort(L.byTime)[0];
const isLive = (l, now) => l.status === 'planned' && L.startOf(l) <= now && now < L.endOf(l);
const marks = l => l.status === 'done' ? Object.values(l.scores || {}).filter(Boolean).join(', ') : '';
const longDay = s => { const t = L.day(s).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const webLink = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const opt = (v, text, cur) => html`<option value="${v}" ${String(v) === String(cur) && html`selected`}>${text}</option>`;
const empty = (title, text, act, label) => html`<div class="empty"><h3>${title}</h3><p>${text}</p>${act && html`<button data-act="${act}">${label}</button>`}</div>`;
const field = (label, input, hint) => html`<label class="field"><span>${label}</span>${input}${hint && html`<small>${hint}</small>`}</label>`;
const head = (title, sub, actions) => html`<header class="page-head"><div><h1>${title}</h1>${sub && html`<p>${sub}</p>`}</div><div class="actions">${actions}</div></header>`;
const addLesson = html`<button class="primary" data-act="lesson-new">Добавить урок</button>`;

// ---------- Вход ----------
export function auth(tab) {
  const cloud = backend.mode === 'cloud', up = tab === 'up', rec = tab === 'recover';
  return html`<main class="auth"><section class="sheet">
    <p class="brand">Конспект</p>
    <h1>${up ? 'Новый аккаунт' : rec ? 'Сброс пароля' : 'Вход для репетитора'}</h1>
    <form data-form="${up ? 'signup' : rec ? 'recover' : 'signin'}">
      ${up && field('Как вас зовут', html`<input name="name" autocomplete="name" required maxlength="80">`)}
      ${field('Почта', html`<input name="email" type="email" autocapitalize="none" spellcheck="false" autocomplete="username" required maxlength="200">`)}
      ${!rec && field('Пароль', html`<input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required ${up && html`minlength="8"`}>`, up && 'Не меньше 8 символов')}
      <p class="error" role="alert"></p>
      <button class="primary wide">${up ? 'Создать аккаунт' : rec ? 'Отправить письмо' : 'Войти'}</button>
    </form>
    <button class="link" data-act="auth-tab" data-arg="${up || rec ? 'in' : 'up'}">${up || rec ? 'У меня есть аккаунт' : 'Создать аккаунт'}</button>
    ${cloud && !up && !rec && html`<button class="link" data-act="auth-tab" data-arg="recover">Забыли пароль?</button>`}
    ${old && html`<p class="note"><b>Это старая база этого браузера.</b> Она нужна только для того, чтобы скачать копию. <a href="./">Перейти к обычному входу</a></p>`}
    ${!cloud && !old && html`<p class="note">Данные хранятся зашифрованными в этом браузере и не видны на других устройствах. Забытый пароль восстановить нельзя.</p>`}
  </section></main>`;
}

// ---------- Каркас ----------
export function shell(page, body) {
  const urgent = L.recommendations(db).filter(r => r.level === 1).length;
  return html`<a class="skip" href="#main" data-act="skip">К содержанию</a><div class="shell" data-page="${page}">
    <aside><a class="brand" href="#/today">Конспект</a><a class="gear" href="#/settings" aria-label="Настройки" ${page === 'settings' && html`aria-current="page"`}>${icon('settings')}</a>
      <nav aria-label="Разделы">${NAV.map(([id, name]) => html`<a href="#/${id}" class="nav-${id}" ${page === id && html`aria-current="page"`}>${icon(id)}<span>${name}</span>${id === 'recs' && urgent > 0 && html`<b class="badge" aria-label="срочных: ${urgent}">${urgent}</b>`}</a>`)}</nav>
      <p class="who">${db.settings.name || backend.email()}<br><small>${db.settings.subject}</small></p></aside>
    <main id="main" tabindex="-1">${body}</main></div>`;
}

// ---------- Уроки ----------
function lessonRow(l, withDate, first) {
  const link = webLink(l.link), now = new Date(), live = isLive(l, now), mark = marks(l);
  return html`<article class="lesson ${l.status} ${(live || l === first) && 'is-next'}" style="${tint(color(l))}">
    <div class="time">${withDate && html`<small>${L.ruDate(l.date)}</small>`}<b>${l.time}</b><small>${L.endTime(l)}</small></div>
    <button class="lesson-main" data-act="lesson" data-arg="${l.id}"><b>${L.names(db, l)}</b><span>${l.topic || 'Тема не указана'}</span></button>
    <div class="lesson-side">${live && html`<span class="tag now">Идёт</span>`}${l.status !== 'planned' && html`<span class="tag ${l.status}">${L.STATUS[l.status]}</span>`}${mark && html`<span class="tag mark"><i>Оценка </i>${mark}</span>`}
      ${link && l.status === 'planned' && html`<a class="button" href="${link}" target="_blank" rel="noopener noreferrer">Подключиться</a>`}
      ${l.status === 'planned' && L.startOf(l) <= now && html`<button data-act="lesson-done" data-arg="${l.id}" aria-label="Отметить проведённым">Отметить</button>`}</div></article>`;
}
const recItem = r => html`<li class="rec l${r.level}"><div><b>${r.who && html`${r.who}: `}${r.who ? r.title[0].toLowerCase() + r.title.slice(1) : r.title}</b><p>${r.why}</p></div><button data-act="${r.act}" data-arg="${r.arg}">${r.label}</button></li>`;

// ---------- Линия дня ----------
const big = text => text.split(' ').map((x, i) => i % 2 ? html`<em>${x}</em> ` : html`${x} `);
function hero(now, next) {
  const live = db.lessons.find(l => isLive(l, now)), l = live || next;
  if (!l) return html`<section class="hero"><p>Впереди уроков нет</p><button class="primary" data-act="lesson-new">Добавить урок</button></section>`;
  const link = webLink(l.link), t = L.ymd(now), when = l.date === t ? '' : l.date === L.addDays(t, 1) ? 'завтра, ' : L.ruDate(l.date) + ', ';
  return html`<section class="hero" data-live><p>${live ? 'Идёт урок, осталось' : 'Следующий урок через'}</p><div class="count">${big(L.span(Math.ceil(((live ? L.endOf(l) : L.startOf(l)) - now) / 60000)))}</div>
    <div class="hero-row"><div><b>${L.names(db, l)}, ${when}${l.time}</b><p>${l.topic || 'Тема не указана'}</p></div>${link ? html`<a class="button primary" href="${link}" target="_blank" rel="noopener noreferrer">Подключиться</a>` : html`<button class="primary" data-act="lesson" data-arg="${l.id}">Открыть</button>`}</div></section>`;
}
// День по часам: высота блока равна длительности, окна видно сразу.
function timeline(ls, d) {
  const now = new Date(), at = d === L.ymd(now) ? now.getHours() * 60 + now.getMinutes() : -1, next = upcoming(now);
  const from = Math.floor(L.mins(ls[0].time) / 60), to = Math.ceil(Math.max(...ls.map(l => L.mins(l.time) + l.duration)) / 60);
  const hour = Math.max(72, Math.min(160, 50 * 60 / Math.min(...ls.map(l => l.duration)))), y = m => Math.round((m - from * 60) / 60 * hour);
  return html`<div class="line" data-live style="height:${y(to * 60)}px">${[...Array(to - from + 1)].map((_, i) => html`<u style="top:${i * hour}px">${L.hhmm((from + i) * 60)}</u>`)}
    ${at >= from * 60 && at <= to * 60 && html`<i class="now-at" style="top:${y(at)}px"></i>`}<div class="line-in">
    ${L.gaps(ls).filter(([a, b]) => y(b) - y(a) >= 46).map(([a, b]) => html`<button class="free" style="top:${Math.round((y(a) + y(b)) / 2) - 22}px" data-act="lesson-at" data-arg="${d}|${L.hhmm(a)}" aria-label="Свободно ${L.span(b - a)} с ${L.hhmm(a)}, добавить урок">Свободно ${L.span(b - a)} <b>+</b></button>`)}
    ${lanes(ls).map(({ l, i, n }) => html`<div class="slot ${l.status} ${(l === next || isLive(l, now)) && 'is-next'}" style="top:${y(L.mins(l.time))}px;height:${Math.round(l.duration / 60 * hour) - 2}px;left:${100 / n * i}%;width:calc(${100 / n}% - ${n > 1 ? 4 : 0}px)"><button data-act="lesson" data-arg="${l.id}"><b>${L.names(db, l)}</b><span>${l.time}–${L.endTime(l)} · ${l.status === 'planned' ? l.topic || 'Тема не указана' : L.STATUS[l.status] + (marks(l) && ', оценка ' + marks(l))}</span></button>${l.status === 'planned' && L.startOf(l) <= now && html`<button class="ok" data-act="lesson-done" data-arg="${l.id}" aria-label="Отметить проведённым">Отметить</button>`}</div>`)}</div></div>`;
}
const dayList = (ls, d, none) => !ls.length ? none : look() === 'line' ? timeline(ls, d) : html`<div class="notes">${ls.map(l => lessonRow(l, false, upcoming(new Date())))}</div>`;

export function today() {
  const now = new Date(), d = L.ymd(now), ls = db.lessons.filter(l => l.date === d).sort(L.byTime);
  const next = upcoming(now), kind = look(), debt = L.sum(db.students.map(s => Math.max(0, -L.balance(db, s.id))));
  const recs = L.recommendations(db, now);
  const name = db.settings.name.split(' ')[0];
  if (!db.students.length) return html`${head(name ? `Здравствуйте, ${name}` : 'Сегодня', longDay(d))}
    <section class="start"><h2>С чего начать</h2><ol>
      <li><b>Заполните профиль.</b> Предмет, ставка и рабочие часы. <a href="#/settings">Открыть настройки</a></li>
      <li><b>Добавьте учеников.</b> Контакты, цель и цена урока. <button class="primary" data-act="student-new">Добавить ученика</button></li>
      <li><b>Составьте расписание.</b> Урок можно повторить на несколько недель вперёд.</li></ol></section>`;
  const when = next && (next.date === d ? 'сегодня' : next.date === L.addDays(d, 1) ? 'завтра' : L.ruDate(next.date));
  return html`${kind === 'line' && hero(now, next)}${head('Сегодня', longDay(d), addLesson)}
    ${next && kind === 'tetrad' && html`<p class="next">Ближайший урок: <b>${L.names(db, next)}</b>, ${when} в ${next.time}</p>`}
    <div class="cols"><section><h2>Уроки</h2>${dayList(ls, d, empty('На сегодня уроков нет', 'Можно заняться проверкой заданий или составить план на неделю.'))}
      ${kind === 'penal' && html`<div class="tiles" data-live>${next && html`<button data-act="lesson" data-arg="${next.id}"><b>${L.span(Math.ceil((L.startOf(next) - now) / 60000))}</b><span>до урока: ${short(next)}, ${when} в ${next.time}</span></button>`}<a href="#/finance"><b>${money(debt)}</b><span>${debt ? 'общий долг' : 'долгов нет'}</span></a></div>`}</section>
    <section><h2>Советы</h2>${recs.length ? html`<ul class="recs">${recs.slice(0, 4).map(recItem)}</ul>${recs.length > 4 && html`<a href="#/recs">Все советы (${recs.length})</a>`}` : html`<p class="muted">Всё в порядке: долгов и пропущенных дел нет.</p>`}</section></div>`;
}

export function schedule(ui) {
  const days = [...Array(7)].map((_, i) => L.addDays(ui.week, i)), t = L.ymd(new Date());
  const ls = db.lessons.filter(l => l.date >= days[0] && l.date <= days[6]).sort(L.byTime);
  const from = Math.min(db.settings.dayStart, ...ls.map(l => Math.floor(L.mins(l.time) / 60)));
  const to = Math.max(db.settings.dayEnd, ...ls.map(l => Math.ceil((L.mins(l.time) + l.duration) / 60)));
  const wd = s => L.day(s).toLocaleDateString('ru-RU', { weekday: 'short' });
  const same = days[0].slice(0, 7) === days[6].slice(0, 7), real = ls.filter(l => l.status !== 'canceled'), kind = look(), week = ui.view === 'week';
  const title = `${L.day(days[0]).toLocaleDateString('ru-RU', same ? { day: 'numeric' } : { day: 'numeric', month: 'long' })}${same ? '–' : ' – '}${L.day(days[6]).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}${real.length ? `, ${plural(real.length, 'урок', 'урока', 'уроков')}, ${L.span(L.sum(real.map(l => l.duration))).replace(/\d+ дн/, () => Math.round(L.sum(real.map(l => l.duration)) / 60) + ' ч')}` : ''}`;
  const now = new Date(), next = upcoming(now), nowTop = now.getHours() + now.getMinutes() / 60 - from;
  const dayLs = ls.filter(l => l.date === ui.day);
  return html`${head('Расписание', title, html`<div class="seg"><button data-act="week" data-arg="-7" aria-label="Предыдущая неделя">‹</button><button data-act="week" data-arg="0">Сегодня</button><button data-act="week" data-arg="7" aria-label="Следующая неделя">›</button></div>${addLesson}`)}
    ${kind !== 'penal' && html`<div class="seg views">${[['week', 'Неделя'], ['day', 'День']].map(([k, t]) => html`<button data-act="view" data-arg="${k}" aria-pressed="${ui.view === k}">${t}</button>`)}</div>`}
    <div class="week ${kind === 'tetrad' && week && 'on-phone'}" data-swipe="7" data-live style="--rows:${to - from}"><div class="corner"></div>${days.map(d => html`<div class="day-head ${d === t && 'is-today'}" data-act="day-open" data-arg="${d}">${wd(d)} <b>${L.day(d).getDate()}</b></div>`)}
      <div class="hours">${[...Array(to - from)].map((_, i) => html`<span>${from + i}<i>:00</i></span>`)}</div>
      ${days.map(d => html`<div class="day-col ${d === t && 'is-today'}" data-date="${d}" data-from="${from}" data-to="${to}">
        ${d === t && nowTop > 0 && nowTop < to - from && html`<i class="nowline" style="--t:${nowTop}"></i>`}
        ${lanes(ls.filter(l => l.date === d)).map(({ l, i, n }) => html`<button class="ev ${l.status} ${l === next && 'is-next'}" draggable="${l.status === 'planned'}" data-id="${l.id}" data-act="lesson" data-arg="${l.id}" style="${tint(color(l))};--t:${L.mins(l.time) / 60 - from};--h:${l.duration / 60};--i:${i};--n:${n}"><b>${l.time}</b> <em>${L.names(db, l)}</em><i>${short(l)}</i><span>${l.status === 'planned' ? l.topic : L.STATUS[l.status]}</span></button>`)}</div>`)}</div>
    <p class="muted only-wide">Нажмите на пустую клетку, чтобы добавить урок. Запланированный урок можно перетащить на другое время.</p>
    ${kind === 'line' && week ? html`<div class="agenda bars" data-swipe="7" style="--step:${300 / (to - from)}%"><div class="axis" aria-hidden="true">${[...Array(Math.floor((to - from) / 3) + 1)].map((_, i) => html`<span style="left:${i * 300 / (to - from)}%">${from + i * 3}</span>`)}</div>
      ${days.map(d => { const own = ls.filter(l => l.date === d), m = L.sum(own.filter(l => l.status !== 'canceled').map(l => l.duration)), p = x => x / (to - from) * 100; return html`<button class="bar-row ${d === t && 'is-today'}" data-act="day-open" data-arg="${d}" aria-label="${longDay(d)}: ${plural(own.length, 'урок', 'урока', 'уроков')}"><span class="date">${wd(d)}<b>${L.day(d).getDate()}</b></span><span class="bar">${lanes(own).map(({ l, i, n }) => html`<i class="${l.status} ${l === next && 'is-next'}" style="left:${p(L.mins(l.time) / 60 - from)}%;width:${p(l.duration / 60)}%;top:${100 / n * i}%;height:${100 / n}%">${short(l).slice(0, 2)}</i>`)}</span><span class="sum">${m ? String(Math.round(m / 6) / 10).replace('.', ',') + ' ч' : '–'}</span></button>`; })}</div>` : html`<div class="agenda ${kind === 'tetrad' && week && 'off'}" data-swipe="1">${kind === 'penal' ? html`<div class="blocks">${days.map(d => { const own = ls.filter(l => l.date === d); return html`<div><button class="date ${d === t && 'is-today'}" data-act="day" data-arg="${d}" aria-pressed="${d === ui.day}">${wd(d)}<b>${L.day(d).getDate()}</b></button>${own.map(l => html`<button class="block ${l.status}" data-act="lesson" data-arg="${l.id}" style="${tint(color(l))};height:${Math.max(46, Math.min(150, l.duration * 1.1))}px">${l.time}<br>${short(l)}</button>`)}${!own.length && html`<i></i>`}</div>`; })}</div>` : html`<div class="strip">${days.map(d => html`<button data-act="day" data-arg="${d}" aria-pressed="${d === ui.day}" class="${d === t && 'is-today'}"><small>${wd(d)}</small><b>${L.day(d).getDate()}</b><i>${ls.some(l => l.date === d) && '•'}</i></button>`)}</div>`}
      <h2>${longDay(ui.day)}</h2>${dayList(dayLs, ui.day, empty('Уроков нет', 'Этот день свободен.'))}</div>`}`;
}
// Пересекающиеся уроки ставим рядом.
function lanes(ls) {
  const out = []; let group = [], ends = [], max = 0;
  const flush = () => { group.forEach(g => { g.n = ends.length; }); out.push(...group); group = []; ends = []; };
  for (const l of ls) {
    const a = L.mins(l.time), b = a + l.duration;
    if (group.length && a >= max) { flush(); max = 0; }
    let i = ends.findIndex(e => e <= a);
    if (i < 0) i = ends.length;
    ends[i] = b; max = Math.max(max, b); group.push({ l, i });
  }
  flush();
  return out;
}

// ---------- Ученики ----------
const balanceTag = b => html`<span class="bal ${b < 0 && 'neg'}">${b < 0 ? 'Долг ' + money(-b) : money(b)}</span>`;
export const studentList = ui => {
  const q = ui.q.trim().toLowerCase(), now = new Date();
  const list = db.students.filter(s => !!s.archived === ui.archived && [s.name, s.subject, s.grade, s.goal, s.phone].join(' ').toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (!list.length) return q ? empty('Никого не нашли', 'Попробуйте другое имя или предмет.') : ui.archived ? empty('Архив пуст', 'Сюда попадают ученики, с которыми занятия закончились.') : empty('Учеников пока нет', 'Добавьте первого, чтобы составить расписание.', 'student-new', 'Добавить ученика');
  return html`<ul class="people">${list.map(s => {
    const next = db.lessons.filter(l => l.status === 'planned' && l.studentIds.includes(s.id) && L.startOf(l) > now).sort(L.byTime)[0];
    return html`<li><button data-act="student" data-arg="${s.id}" style="${tint(s.color)}"><span class="dot">${s.name[0]}</span><span class="grow"><b>${s.name}</b><small>${[s.subject, s.grade, s.goal].filter(Boolean).join(' · ') || 'Без описания'}</small></span><span class="next-at">${next ? `${L.ruDate(next.date)}, ${next.time}` : 'Нет занятий'}</span>${balanceTag(L.balance(db, s.id))}</button></li>`;
  })}</ul>`;
};
export const students = ui => html`${head('Ученики', plural(db.students.filter(s => !s.archived).length, 'ученик', 'ученика', 'учеников'), html`<button class="primary" data-act="student-new">Добавить ученика</button>`)}
  <div class="tools"><input type="search" id="q" value="${ui.q}" placeholder="Имя, предмет, класс" aria-label="Поиск ученика"><button data-act="archive-tab" aria-pressed="${ui.archived}">Архив</button></div><div id="list">${studentList(ui)}</div>`;

export function student(id) {
  const s = st(id);
  if (!s) return empty('Ученик не найден', 'Возможно, запись удалили.');
  const mine = db.lessons.filter(l => l.studentIds.includes(id)).sort(L.byTime), now = new Date();
  const next = mine.filter(l => l.status === 'planned' && L.endOf(l) > now), past = mine.filter(l => !next.includes(l)).reverse();
  const scores = past.map(l => l.scores?.[id]).filter(Boolean), b = L.balance(db, id), recs = L.recommendations(db).filter(r => r.sid === id);
  const contact = (label, name, phone) => (name || phone) && html`<div><dt>${label}</dt><dd>${name} ${phone && html`<a href="tel:${phone.replace(/[^+\d]/g, '')}">${phone}</a>`}</dd></div>`;
  return html`<a href="#/students" class="back">‹ Ученики</a>${head(s.name, [s.subject, s.grade, s.archived && 'в архиве'].filter(Boolean).join(' · '), html`<button data-act="student-edit" data-arg="${id}">Изменить</button><button data-act="pay" data-arg="${id}">Внести оплату</button><button class="primary" data-act="lesson-for" data-arg="${id}">Назначить урок</button>`)}
    <div class="stats"><div><span>Баланс</span><b class="${b < 0 && 'neg'}">${money(b)}</b><small>${b > 0 && s.rate > 0 ? `хватит на ${plural(Math.floor(b / s.rate), 'урок', 'урока', 'уроков')}` : b < 0 ? 'долг' : 'оплат и долгов нет'}</small></div>
      <div><span>Проведено</span><b>${mine.filter(l => l.status === 'done').length}</b><small>${plural(mine.filter(l => ['canceled', 'noshow'].includes(l.status)).length, 'пропуск', 'пропуска', 'пропусков')}</small></div>
      <div><span>Средняя оценка</span><b>${scores.length ? (L.sum(scores) / scores.length).toFixed(1).replace('.', ',') : '–'}</b><small>${plural(scores.length, 'оценка', 'оценки', 'оценок')}</small></div></div>
    <div class="cols"><section>${recs.length > 0 && html`<h2>Советы</h2><ul class="recs">${recs.map(recItem)}</ul>`}<h2>Впереди</h2>${next.length ? next.slice(0, 8).map(l => lessonRow(l, true)) : html`<p class="muted">Уроки не назначены.</p>`}
      <h2>История</h2>${past.length ? past.slice(0, 30).map(l => lessonRow(l, true)) : html`<p class="muted">Проведённых уроков пока нет.</p>`}</section>
    <section><h2>О ученике</h2><dl>${contact('Ученик', '', s.phone)}${contact('Родитель', s.parent, s.parentPhone)}
      <div><dt>Цена урока</dt><dd>${money(s.rate)}</dd></div>${s.goal && html`<div><dt>Цель</dt><dd>${s.goal}</dd></div>`}${s.examDate && html`<div><dt>Дата экзамена</dt><dd>${L.ruDate(s.examDate)}</dd></div>`}${s.notes && html`<div><dt>Заметки</dt><dd class="pre">${s.notes}</dd></div>`}</dl></section></div>`;
}

// ---------- Оплаты, советы ----------
export function finance(ui) {
  const m = L.monthStats(db, ui.month), d = L.day(ui.month + '-01'), title = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  const pays = db.payments.filter(p => p.date.startsWith(ui.month)).sort((a, b) => b.date.localeCompare(a.date));
  const debtors = db.students.map(s => [s, L.balance(db, s.id)]).filter(x => x[1] < 0).sort((a, b) => a[1] - b[1]);
  return html`${head('Оплаты', title[0].toUpperCase() + title.slice(1), html`<div class="seg"><button data-act="month" data-arg="-1" aria-label="Предыдущий месяц">‹</button><button data-act="month" data-arg="1" aria-label="Следующий месяц">›</button></div><button class="primary" data-act="pay">Внести оплату</button>`)}
    <div class="stats"><div><span>Получено</span><b>${money(m.paid)}</b><small>оплаты за месяц</small></div><div><span>Заработано</span><b>${money(m.earned)}</b><small>${plural(m.count, 'проведённый урок', 'проведённых урока', 'проведённых уроков')}</small></div>
      <div><span>Запланировано</span><b>${money(m.ahead)}</b><small>будущие уроки месяца</small></div><div><span>Общий долг</span><b class="${m.debt > 0 && 'neg'}">${money(m.debt)}</b><small>за всё время</small></div></div>
    <div class="cols"><section><h2>Поступления</h2>${pays.length ? html`<ul class="rows">${pays.map(p => html`<li><span class="grow"><b>${st(p.studentId)?.name || 'Удалённый ученик'}</b><small>${[L.ruDate(p.date), p.note].filter(Boolean).join(' · ')}</small></span><b>${money(p.amount)}</b><button class="icon" data-act="pay-del" data-arg="${p.id}" aria-label="Удалить оплату">×</button></li>`)}</ul>` : empty('Оплат за этот месяц нет', 'Внесите оплату, чтобы пополнить баланс ученика.')}</section>
    <section><h2>Должники</h2>${debtors.length ? html`<ul class="rows">${debtors.map(([s, b]) => html`<li><span class="grow"><b>${s.name}</b></span>${balanceTag(b)}<button data-act="pay" data-arg="${s.id}">Оплата</button></li>`)}</ul>` : html`<p class="muted">Долгов нет.</p>`}</section></div>`;
}
export function recs() {
  const all = L.recommendations(db), group = (level, title) => { const r = all.filter(x => x.level === level); return r.length > 0 && html`<section><h2>${title}</h2><ul class="recs">${r.map(recItem)}</ul></section>`; };
  return html`${head('Советы', 'Что сделать по данным об учениках, уроках и оплатах')}${all.length ? [group(1, 'Сделать сейчас'), group(2, 'На этой неделе'), group(3, 'Когда будет время')] : empty('Советов пока нет', 'Отмечайте темы, оценки и оплаты: по ним появятся рекомендации.')}`;
}

// ---------- Настройки ----------
export function settings() {
  const s = db.settings, hours = (a, b, cur) => [...Array(b - a + 1)].map((_, i) => opt(a + i, L.hhmm((a + i) * 60), cur));
  const perm = 'Notification' in window ? Notification.permission : 'none';
  const custom = s.remindMinutes.filter(m => !REMIND.some(r => r[0] === m));
  return html`${head('Настройки', backend.email())}<form data-form="settings" class="settings">
    <fieldset><legend>Вид</legend><div class="looks" role="radiogroup" aria-label="Дизайн">${LOOKS.map(([k, t, about]) => html`<label class="look-${k}"><input type="radio" name="design" value="${k}" ${k === look() && html`checked`}><span><i aria-hidden="true"></i><b>${t}</b><small>${about}</small></span></label>`)}</div>${field('Тема', html`<select name="theme">${opt('auto', 'Как в системе', s.theme)}${opt('light', 'Светлая', s.theme)}${opt('dark', 'Тёмная', s.theme)}</select>`, 'Дизайн и тема меняются сразу и сохраняются в вашем аккаунте')}</fieldset>
    <fieldset><legend>Профиль</legend><div class="grid2">${field('Имя', html`<input name="name" value="${s.name}" maxlength="80" autocomplete="name">`)}${field('Предмет', html`<input name="subject" value="${s.subject}" maxlength="80" placeholder="Например, математика">`)}</div>
      ${field('О себе', html`<textarea name="bio" rows="2" maxlength="1000">${s.bio}</textarea>`)}</fieldset>
    <fieldset><legend>Уроки</legend><div class="grid2">${field('Цена урока, ₽', html`<input name="rate" type="number" inputmode="numeric" min="0" max="1000000" step="1" required value="${s.rate}">`, 'Подставится новым ученикам')}${field('Длительность, минут', html`<input name="duration" type="number" inputmode="numeric" min="10" max="480" step="5" required value="${s.duration}">`)}
      ${field('Начало дня', html`<select name="dayStart">${hours(0, 22, s.dayStart)}</select>`)}${field('Конец дня', html`<select name="dayEnd">${hours(1, 24, s.dayEnd)}</select>`)}</div>
      <label class="check"><input type="checkbox" name="chargeNoShow" ${s.chargeNoShow && html`checked`}>Списывать оплату за неявку</label></fieldset>
    <fieldset><legend>Напоминания</legend><label class="check"><input type="checkbox" name="remind" ${s.remind && html`checked`}>Напоминать об уроках</label>
      <p class="label">За сколько до урока</p><div class="chips">${[...REMIND, ...custom.map(m => [m, plural(m, 'минута', 'минуты', 'минут')])].map(([m, t]) => html`<label><input type="checkbox" name="remindMinutes" value="${m}" ${s.remindMinutes.includes(m) && html`checked`}><span>${t}</span></label>`)}</div>
      ${field('Своё время, минут', html`<input name="customMinutes" type="number" inputmode="numeric" min="1" max="10080" step="1">`)}
      <label class="check"><input type="checkbox" name="sound" ${s.sound && html`checked`}>Со звуком</label>
      <p class="muted">Сайт напоминает, пока он открыт. Чтобы напоминания приходили и при закрытом сайте, добавьте уроки в календарь телефона. После изменений в расписании файл нужно скачать заново.</p>
      <div class="actions">${perm === 'granted' ? html`<span class="tag done">Уведомления включены</span>` : perm === 'denied' ? html`<span class="muted">Уведомления запрещены в настройках браузера.</span>` : perm === 'default' && html`<button type="button" data-act="notify-on">Включить уведомления</button>`}<button type="button" data-act="notify-test">Проверить</button><button type="button" data-act="ics">Скачать календарь</button></div></fieldset>
    <div class="savebar"><button class="primary">Сохранить настройки</button></div></form>
    <section class="settings"><fieldset><legend>Данные</legend><p class="muted">${backend.mode === 'cloud' ? 'Данные хранятся в облачной базе и доступны с любого устройства после входа.' : 'Данные хранятся только в этом браузере. Если очистить его данные, база пропадёт, поэтому иногда скачивайте копию. Файл копии не зашифрован.'}</p><div class="actions"><button data-act="export">Скачать копию</button><button data-act="import">Загрузить копию</button><input type="file" id="import" accept="application/json,.json" hidden></div></fieldset>
      <fieldset><legend>Аккаунт</legend><div class="actions"><button data-act="password">Сменить пароль</button><button data-act="signout">Выйти</button></div></fieldset></section>`;
}

// ---------- Формы в окне ----------
const foot = (label, extra) => html`<p class="error" role="alert"></p><div class="dlg-foot">${extra}<button type="submit" class="primary">${label}</button></div>`;
export function studentForm(s) {
  return html`<form data-form="student" data-id="${s.id || ''}">${field('Имя и фамилия', html`<input name="name" value="${s.name}" required maxlength="100">`)}
    <div class="grid2">${field('Предмет', html`<input name="subject" value="${s.subject}" maxlength="80">`)}${field('Класс или уровень', html`<input name="grade" value="${s.grade}" maxlength="40">`)}${field('Цена урока, ₽', html`<input name="rate" type="number" inputmode="numeric" min="0" max="1000000" step="1" required value="${s.rate}">`)}${field('Телефон ученика', html`<input name="phone" type="tel" value="${s.phone}" maxlength="40">`)}${field('Имя родителя', html`<input name="parent" value="${s.parent}" maxlength="100">`)}${field('Телефон родителя', html`<input name="parentPhone" type="tel" value="${s.parentPhone}" maxlength="40">`)}${field('Цель', html`<input name="goal" value="${s.goal}" maxlength="200" placeholder="Например, ЕГЭ на 80+">`)}${field('Дата экзамена', html`<input name="examDate" type="date" value="${s.examDate}">`)}</div>
    ${field('Заметки', html`<textarea name="notes" rows="3" maxlength="5000">${s.notes}</textarea>`)}
    <fieldset class="swatches"><legend>Цвет в расписании</legend>${COLORS.map((c, i) => html`<label style="${tint(c)}"><input type="radio" name="color" value="${c}" aria-label="Цвет ${i + 1}" ${c === s.color && html`checked`}><span></span></label>`)}</fieldset>
    ${foot('Сохранить', s.id && html`<button type="button" class="danger" data-act="student-del" data-arg="${s.id}">Удалить</button><button type="button" data-act="student-archive" data-arg="${s.id}">${s.archived ? 'Вернуть из архива' : 'В архив'}</button>`)}</form>`;
}
export function lessonForm(l) {
  const people = db.students.filter(s => !s.archived || l.studentIds.includes(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru')), isNew = !l.id;
  return html`<form data-form="lesson" data-id="${l.id || ''}">
    <fieldset class="chips"><legend>Ученики</legend>${people.map(s => html`<label><input type="checkbox" name="studentIds" value="${s.id}" ${l.studentIds.includes(s.id) && html`checked`}><span>${s.name}</span></label>`)}</fieldset>
    <div class="grid3">${field('Дата', html`<input name="date" type="date" required value="${l.date}">`)}${field('Начало', html`<input name="time" type="time" required value="${l.time}">`)}${field('Минут', html`<input name="duration" type="number" inputmode="numeric" min="10" max="480" step="5" required value="${l.duration}">`)}</div>
    ${field('Тема', html`<input name="topic" value="${l.topic}" maxlength="200" list="topics"><datalist id="topics">${[...new Set(db.lessons.map(x => x.topic).filter(Boolean))].map(t => html`<option value="${t}">`)}</datalist>`)}
    ${!isNew && field('Статус', html`<select name="status">${Object.entries(L.STATUS).map(([k, v]) => opt(k, v, l.status))}</select>`)}
    ${!isNew && html`<div class="marks">${l.studentIds.map(id => st(id)).filter(Boolean).map(s => html`<div><b>${s.name}</b><label>Оценка <select name="score-${s.id}">${opt('', '–', l.scores?.[s.id] ?? '')}${[5, 4, 3, 2, 1].map(n => opt(n, n, l.scores?.[s.id]))}</select></label><label class="check"><input type="checkbox" name="hw-${s.id}" ${l.hwDone?.[s.id] && html`checked`}>ДЗ сдано</label></div>`)}</div>
      <div class="grid2">${field('Домашнее задание', html`<textarea name="homework" rows="2" maxlength="5000">${l.homework}</textarea>`)}${field('Сдать до', html`<input name="homeworkDue" type="date" value="${l.homeworkDue}">`)}</div>${field('Заметки об уроке', html`<textarea name="notes" rows="2" maxlength="5000">${l.notes}</textarea>`)}`}
    <details ${isNew && html`open`}><summary>Повтор, напоминание, ссылка и цена</summary><div class="grid2">
      ${isNew && field('Повторять каждую неделю', html`<select name="weeks">${opt(1, 'Не повторять', 1)}${[4, 8, 12, 16, 24, 36].map(n => opt(n, plural(n, 'неделя', 'недели', 'недель'), 1))}</select>`)}
      ${field('Напомнить', html`<select name="remind">${opt('', 'Как в настройках', l.remind ?? '')}${opt('off', 'Не напоминать', l.remind ?? '')}${REMIND.map(([m, t]) => opt(m, 'За ' + t.replace('минута', 'минуту'), l.remind ?? ''))}</select>`)}
      ${field('Ссылка на созвон', html`<input name="link" type="url" value="${l.link}" maxlength="500" placeholder="https://">`)}${field('Особая цена, ₽', html`<input name="price" type="number" inputmode="numeric" min="0" max="1000000" step="1" value="${l.price ?? ''}">`, 'Пусто – по ставке ученика')}</div></details>
    ${foot(isNew ? 'Добавить' : 'Сохранить', !isNew && html`<button type="button" class="danger" data-act="lesson-del" data-arg="${l.id}">Удалить</button>`)}</form>`;
}
export function payForm(sid) {
  const people = db.students.filter(s => !s.archived || s.id === sid).sort((a, b) => a.name.localeCompare(b.name, 'ru')), cur = sid || people[0].id, b = L.balance(db, cur);
  return html`<form data-form="pay">${field('Ученик', html`<select name="studentId">${people.map(s => opt(s.id, s.name, cur))}</select>`)}
    <div class="grid3">${field('Уроков', html`<input name="count" type="number" inputmode="numeric" min="1" max="200" step="1" placeholder="8">`, 'Посчитает сумму')}${field('Сумма, ₽', html`<input name="amount" type="number" inputmode="numeric" min="1" max="10000000" step="1" required value="${b < 0 ? -b : ''}">`)}${field('Дата', html`<input name="date" type="date" required value="${L.ymd(new Date())}">`)}</div>
    ${field('Комментарий', html`<input name="note" maxlength="200" placeholder="Например, перевод">`)}${foot('Внести')}</form>`;
}
export const passwordForm = recovery => html`<form data-form="password"><input type="email" autocomplete="username" value="${backend.email()}" hidden>${!recovery && field('Текущий пароль', html`<input name="old" type="password" autocomplete="current-password" required>`)}${field('Новый пароль', html`<input name="new" type="password" autocomplete="new-password" minlength="8" required>`, 'Не меньше 8 символов')}${foot('Сменить пароль')}</form>`;
export const confirmBox = (text, buttons) => html`<p>${text}</p><p class="error" role="alert"></p><div class="dlg-foot">${buttons.map(([label, act, arg, cls]) => html`<button class="${cls}" data-act="${act}" data-arg="${arg}">${label}</button>`)}</div>`;
