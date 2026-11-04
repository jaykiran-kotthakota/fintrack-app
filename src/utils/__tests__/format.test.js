import { formatINR, monthKey, initials, signedINR, setDisplayCurrency, exportCsv } from '../format';

test('formatINR uses Indian grouping', () => {
  expect(formatINR(119224)).toBe('₹1,19,224');
});
test('monthKey is local (Asia/Kolkata)', () => {
  expect(new Date().getTimezoneOffset()).toBe(-330);
  expect(monthKey(new Date(2026, 10, 1, 0, 30))).toBe('2026-11');
});
test('initials', () => { expect(initials('Mr. Jay Kiran')).toBe('JK'); });

describe('I13 honest currency', () => {
  afterEach(() => setDisplayCurrency('INR'));
  test('I13 with USD selected, existing amounts keep their ₹ symbol', () => {
    setDisplayCurrency('USD');
    expect(signedINR({ amount: 60, type: 'debit' })).toBe('−₹60');
    expect(formatINR(1500)).toBe('₹1,500');
  });
  test('I13 a transaction stored in USD shows $', () => {
    expect(signedINR({ amount: 60, type: 'credit', currency: 'USD' })).toBe('+$60');
  });
});

test('I14 exporting a transaction dated local midnight on 5 Nov gives 2026-11-05', () => {
  const csv = exportCsv([{ date: new Date(2026, 10, 5, 0, 0).getTime(), type: 'debit', amount: 10, merchant: 'A', category: 'Food & Dining' }]);
  expect(csv.split('\n')[1]).toMatch(/^"2026-11-05"/);
});
