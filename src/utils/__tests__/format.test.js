import { formatINR, monthKey, initials } from '../format';

test('formatINR uses Indian grouping', () => {
  expect(formatINR(119224)).toBe('₹1,19,224');
});
test('monthKey is local (Asia/Kolkata)', () => {
  expect(new Date().getTimezoneOffset()).toBe(-330);
  expect(monthKey(new Date(2026, 10, 1, 0, 30))).toBe('2026-11');
});
test('initials', () => { expect(initials('Mr. Jay Kiran')).toBe('JK'); });
