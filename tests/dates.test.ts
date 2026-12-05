import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roundCurrency,
  toLocalDateString,
  getCurrentMonthPrefix,
  getMonthPrefix,
  parseLocalDate,
  formatRelativeDateLabel,
} from '../utils/dates.ts';

test('roundCurrency avoids binary floating-point drift', () => {
  assert.equal(roundCurrency(0.1 + 0.2), 0.3);
  assert.equal(roundCurrency(19.995), 20);
  assert.equal(roundCurrency(-123.456), -123.46);
  assert.equal(roundCurrency(Number.NaN), 0);
});

test('toLocalDateString and parseLocalDate preserve local calendar day', () => {
  const localMidnight = new Date(2026, 8, 1, 0, 5, 0); // Sep 1, 2026 local
  const formatted = toLocalDateString(localMidnight);
  assert.equal(formatted, '2026-09-01');

  const parsed = parseLocalDate(formatted);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 8);
  assert.equal(parsed.getDate(), 1);
});

test('getMonthPrefix handles YYYY-MM-DD and ISO timestamps using local month', () => {
  assert.equal(getMonthPrefix('2026-09-01'), '2026-09');
  const sample = new Date(2026, 9, 1, 0, 10, 0); // Oct 1, 2026 00:10 local
  assert.equal(getMonthPrefix(sample.toISOString()), '2026-10');
  assert.equal(getCurrentMonthPrefix(sample), '2026-10');
});

test('formatRelativeDateLabel returns Today and Yesterday accurately', () => {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  assert.equal(formatRelativeDateLabel(toLocalDateString(now)), 'Today');
  assert.equal(formatRelativeDateLabel(toLocalDateString(yesterday)), 'Yesterday');
});
