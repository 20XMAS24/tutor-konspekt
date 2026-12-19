// Запуск: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const now = new Date(2026, 11, 19, 12, 0);
const S = (o = {}) => ({ id: 'a', name: 'Анна', rate: 1000, ...o });
const Ls = (o = {}) => ({ id: 'l1', studentIds: ['a'], date: '2026-12-19', time: '13:00', duration: 60, status: 'planned', topic: '', price: null, ...o });
const DB = (o = {}) => ({ students: [S()], lessons: [], payments: [], settings: { ...L.DEFAULTS }, ...o });
const titles = db => L.recommendations(db, now).map(r => r.title);

test('даты: неделя начинается с понедельника, переход через год', () => {
  assert.equal(L.monday('2026-12-20'), '2026-12-14');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
});
test('накладки: стык не считается, отменённые тоже', () => {
  const db = DB({ lessons: [Ls()] });
  assert.equal(L.conflicts(db, Ls({ id: 'x', time: '14:00' })).length, 0);
  assert.equal(L.conflicts(db, Ls({ id: 'x', time: '13:30' })).length, 1);
  assert.equal(L.conflicts(DB({ lessons: [Ls({ status: 'canceled' })] }), Ls({ id: 'x' })).length, 0);
});
test('проведённый урок списывает ставку, новая ставка прошлое не меняет', () => {
  const db = DB({ payments: [{ studentId: 'a', amount: 3000, date: '2026-12-01' }] });
  const done = L.applyCharges(db, Ls({ status: 'done' }), Ls());
  db.lessons = [done];
  assert.equal(L.balance(db, 'a'), 2000);
  db.students[0].rate = 5000;
  assert.equal(L.applyCharges(db, { ...done, notes: 'x' }, done).charges.a, 1000);
  assert.deepEqual(L.applyCharges(db, { ...done, status: 'planned' }, done).charges, {});
});
test('неявка списывается только при включённой настройке', () => {
  const db = DB();
  assert.deepEqual(L.applyCharges(db, Ls({ status: 'noshow' })).charges, {});
  db.settings.chargeNoShow = true;
  assert.deepEqual(L.applyCharges(db, Ls({ status: 'noshow' })).charges, { a: 1000 });
});
test('советы: долг, слабая тема, давняя тема, неотмеченный урок', () => {
  const t = titles(DB({ lessons: [
    Ls({ id: '1', date: '2026-11-01', status: 'done', topic: 'Дроби', scores: { a: 5 }, charges: { a: 1000 } }),
    Ls({ id: '2', date: '2026-12-10', status: 'done', topic: 'Логарифмы', scores: { a: 2 }, charges: {} }),
    Ls({ id: '3', date: '2026-12-18' }),
  ] }));
  for (const x of ['Напомните об оплате', 'Вернитесь к слабым темам', 'Повторите тему «Дроби»', 'Отметьте прошедший урок', 'Назначьте следующий урок']) assert.ok(t.includes(x), x);
});
test('слабая тема исчезает после хорошей оценки', () => {
  const one = (id, date, score) => Ls({ id, date, status: 'done', topic: 'Логарифмы', scores: { a: score }, charges: {} });
  assert.ok(!titles(DB({ lessons: [one('1', '2026-12-01', 2), one('2', '2026-12-15', 5)] })).includes('Вернитесь к слабым темам'));
});
test('архивные ученики советов не дают', () => assert.deepEqual(titles(DB({ students: [S({ archived: true })] })), []));
test('напоминания: вовремя, один раз, со своим сроком урока', () => {
  const db = DB({ lessons: [Ls({ time: '12:30' })] });
  const due = L.dueReminders(db, now, new Set());
  assert.equal(due.length, 1); assert.equal(due[0].left, 30);
  assert.equal(L.dueReminders(db, now, new Set(due[0].keys)).length, 0);
  assert.equal(L.dueReminders(db, new Date(2026, 11, 19, 12, 21), new Set(due[0].keys)).length, 1);
  assert.equal(L.dueReminders(DB({ lessons: [Ls({ time: '12:30', remind: 'off' })] }), now, new Set()).length, 0);
  assert.equal(L.dueReminders(DB({ lessons: [Ls({ time: '15:00', remind: '180' })] }), now, new Set()).length, 1);
  assert.equal(L.dueReminders(DB({ lessons: [Ls({ time: '15:00' })] }), now, new Set()).length, 0);
});
test('календарь: будильники, экранирование, строки до 75 байт', () => {
  const out = L.ics(DB({ lessons: [Ls({ topic: 'Синусы; косинусы, и очень длинное название темы для проверки переноса' })] }), now);
  assert.match(out, /DTSTART:20261219T130000/);
  assert.match(out, /TRIGGER:-PT60M/);
  assert.match(out, /Синусы\\; косинусы\\,/);
  for (const line of out.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
});
test('чужой файл копии отклоняется', () => {
  assert.throws(() => L.checkBackup({ students: [] }));
  assert.throws(() => L.checkBackup({ students: [S({ id: '"><img>' })], lessons: [], payments: [] }));
  assert.ok(L.checkBackup({ students: [S()], lessons: [Ls()], payments: [] }));
});
