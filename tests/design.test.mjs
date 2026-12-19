import test from 'node:test';
import assert from 'node:assert/strict';
import { gaps, span } from '../js/logic.js';

test('окна между уроками: наложения не создают ложных окон', () => {
  const l = (time, duration) => ({ date: '2026-12-19', time, duration });
  assert.deepEqual(gaps([l('16:00', 60), l('10:00', 120), l('10:30', 30), l('12:00', 60)]), [[780, 960]]);
  assert.deepEqual(gaps([l('10:00', 60)]), []);
});
test('длительность словами', () => {
  assert.deepEqual([24, 60, 150, 2880].map(span), ['24 мин', '1 ч', '2 ч 30 мин', '2 дн']);
});
